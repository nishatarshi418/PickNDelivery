const response = require("../../../utils/response");
const models = require("../../../models/z-index");
const mongoose = require("mongoose");
const {
  placeOrderValidator,
  cancelOrderValidator,
  getOrderByIdValidator,
  getCustomerOrdersValidator,
  fareEstimationValidator,
} = require("../validators/order.validator");
const { sendMessageToUser } = require("../../../core/socket");
const Joi = require("joi");

// Place Order API
exports.placeOrder = async (req, res) => {
  try {
    // Validate request body
    const { error, value } = placeOrderValidator.validate(req.body);
    if (error) {
      return response.validationErrorWithMessage(error.details[0].message, res);
    }

    const customerId = req.token.id; // Get customer ID from token
    const {
      vehicleType,
      pickupLocation,
      dropLocation,
      paymentMethod,
      extraDetails,
      couponCode,
    } = value;

    // Get customer data
    const customerData = await models.customers.findById(customerId);
    if (!customerData) {
      return response.NoFoundDetailsRequest("Customer not found", res);
    }

    // Get vehicle type data
    const vehicleTypeData = await models.vehicleTypes.findById(vehicleType);
    if (!vehicleTypeData) {
      return response.NoFoundDetailsRequest("Vehicle type not found", res);
    }

    // Calculate fare based on distance and vehicle type
    const customerCity = customerData.city || null;
    const fare = await calculateFare(
      pickupLocation,
      dropLocation,
      vehicleTypeData,
      customerCity
    );

    // Handle coupon application if provided
    let appliedCoupon = null;
    let finalFare = { ...fare };

    if (couponCode) {
      // Find the coupon
      const coupon = await models.coupons.findOne({
        code: couponCode.toUpperCase(),
        isActive: true,
        expiryDate: { $gt: new Date() }
      });

      if (!coupon) {
        return response.NoFoundDetailsRequest("Invalid or expired coupon code", res);
      }

      // Check if customer has already used this coupon
      const alreadyUsed = await models.usedCoupons.findOne({
        customer: customerId,
        coupon: coupon._id
      });

      if (alreadyUsed) {
        return response.NoFoundDetailsRequest("You have already used this coupon", res);
      }

      // Check minimum order amount
      if (fare.payableAmount < coupon.minOrderAmount) {
        return response.NoFoundDetailsRequest(
          `Minimum order amount required: ₹${coupon.minOrderAmount}`,
          res
        );
      }

      // Calculate discount
      let discountAmount = 0;
      if (coupon.type === 'percentage') {
        discountAmount = (fare.payableAmount * coupon.discount) / 100;
      } else if (coupon.type === 'fixed') {
        discountAmount = coupon.discount;
      }

      // Ensure discount doesn't exceed order amount
      if (discountAmount > fare.payableAmount) {
        discountAmount = fare.payableAmount;
      }

      const finalAmount = fare.payableAmount - discountAmount;

      appliedCoupon = coupon._id;
      finalFare = {
        ...fare,
        discountCoupons: Math.round(discountAmount * 100) / 100,
        payableAmount: Math.round(finalAmount * 100) / 100
      };
    }

    // Generate order number
    const orderNo = await generateOrderNumber();

    // Create order object
    const orderData = {
      orderNo,
      customer: customerId,
      vehicleType,
      pickupLocation,
      dropLocation,
      fare: finalFare,
      appliedCoupon,
      paymentMethod,
      extraDetails,
      details: {
        customerName: customerData.name,
        customerMobile: customerData.mobile,
      },
      status: "created",
    };

    // Create order
    const order = await models.orders.create(orderData);

    // Record used coupon if applied
    if (appliedCoupon) {
      await models.usedCoupons.create({
        customer: customerId,
        coupon: appliedCoupon,
        order: order._id,
        discountAmount: finalFare.discountCoupons,
        originalAmount: fare.payableAmount,
        finalAmount: finalFare.payableAmount
      });
    }

    // adding and record in ordertracking
    const orderTracking = await models.orderTrackings.create({
      orderId: order._id,
      status: "created",
      user: {
        id: customerData._id,
        name: customerData.name,
        type: "customer",
      },
      notes: "Order placed by customer",
    });

    // adding tracking in orders tracking array
    order.orderTracking.push(orderTracking._id);
    await order.save();

    // Send notification to customer for order creation
    try {
      await models.notifications.create({
        title: "Order Placed Successfully",
        description: `Your order #${orderNo} has been placed successfully and is being processed.`,
        userId: customerId,
        userType: "customer",
        notificationType: "order",
      });
    } catch (notificationError) {
      console.error("Failed to create order notification for customer:", notificationError);
      // Don't fail the order creation if notification fails
    }

    // Send notification to all admins about new order placement
    try {
      // Get all active admins
      const admins = await models.admins.find({ isActive: true }).select('_id');

      // Create notifications for all admins
      const adminNotificationPromises = admins.map(admin =>
        models.notifications.create({
          title: "New Order Placed",
          description: `New order #${orderNo} placed by ${customerData.name} (${customerData.mobile}) - Amount: ₹${finalFare.payableAmount}`,
          userId: admin._id,
          userType: "admin",
          notificationType: "order",
        })
      );

      await Promise.all(adminNotificationPromises);
    } catch (notificationError) {
      console.error("Failed to create order notification for admins:", notificationError);
      // Don't fail the order creation if notification fails
    }

    // Populate the order with customer and vehicle type details
    const populatedOrder = await models.orders
      .findById(order._id)
      .populate("customer", "name mobile emailId")
      .populate("vehicleType", "name")
      .populate("dropLocation.productDetails.category", "name");

    // Send socket notification to all admins about new order
    try {
      sendMessageToUser({
        userType: 'admin',
        message: {
          type: 'new_order',
          title: 'New Order Placed',
          content: `New order #${orderNo} placed by ${customerData.name} (${customerData.mobile}) - Amount: ₹${finalFare.payableAmount}`,
          data: {
            orderId: order._id,
            orderNo: orderNo,
            customerId: String(customerId),
            customerName: customerData.name,
            customerMobile: customerData.mobile,
            amount: finalFare.payableAmount,
            order: populatedOrder
          }
        }
      });
    } catch (socketError) {
      console.error("Failed to send socket notification to admins:", socketError);
      // Don't fail the order creation if socket notification fails
    }

    let riders = await models.riders.find({ isActive: true, isVerified: true, isDuty: true }).lean();

    for (let i = 0; i < riders.length; i++) {
      sendMessageToUser({
        userId: String(riders[i]._id),
        userType: 'rider',
        type: 'assign_order',
        message: {
          userId: String(riders[i]._id),
          type: 'assign_order',
          data: {
            "order": populatedOrder,
          },
          content: ``
        }
      });
    }


    return response.success("Order placed successfully", populatedOrder, res);
  } catch (err) {
    return response.error(err, res);
  }
};

// Cancel Order API
exports.cancelOrder = async (req, res) => {
  try {
    // Validate request body
    const { error, value } = cancelOrderValidator.validate(req.body);
    if (error) {
      return response.success(error.details[0].message, null, res);
    }

    const customerId = req.token.id;
    const { orderId } = value;

    // Find order and verify it belongs to the customer
    const order = await models.orders.findOne({
      _id: orderId,
    });

    if (!order) {
      return response.success("Order not found", null, res);
    }

    // Check if order can be cancelled (only created, pending, or assigned orders)
    const cancellableStatuses = ["created", "pending"];
    if (!cancellableStatuses.includes(order.status)) {
      return response.success(
        "Order cannot be cancelled at this stage",
        null,
        res
      );
    }

    // Update order status to cancelled
    await models.orders.findByIdAndUpdate(
      orderId,
      { status: "cancelled" },
      { new: true }
    );

    // adding and record in ordertracking
    const customerData = await models.customers.findById(customerId);
    const orderTracking = await models.orderTrackings.create({
      orderId: order._id,
      status: "cancelled",
      user: {
        id: customerData._id,
        name: customerData.name,
        type: "customer",
      },
      notes: "Order cancelled by customer",
    });

    // adding tracking in orders tracking array
    order.orderTracking.push(orderTracking._id);
    await order.save();

    // Send notification to customer for order cancellation
    try {
      await models.notifications.create({
        title: "Order Cancelled",
        description: `Your order #${order.orderNo} has been cancelled successfully.`,
        userId: customerId,
        userType: "customer",
        notificationType: "order",
      });
    } catch (notificationError) {
      console.error("Failed to create cancellation notification for customer:", notificationError);
      // Don't fail the cancellation if notification fails
    }

    // Send notification to all admins about order cancellation
    try {
      // Get all active admins
      const admins = await models.admins.find({ isActive: true }).select('_id');

      // Create notifications for all admins
      const adminNotificationPromises = admins.map(admin =>
        models.notifications.create({
          title: "Order Cancelled by Customer",
          description: `Order #${order.orderNo} cancelled by ${customerData.name} (${customerData.mobile}) - Amount: ₹${order.fare.payableAmount}`,
          userId: admin._id,
          userType: "admin",
          notificationType: "order",
        })
      );

      await Promise.all(adminNotificationPromises);
    } catch (notificationError) {
      console.error("Failed to create cancellation notification for admins:", notificationError);
      // Don't fail the cancellation if notification fails
    }

    return response.success("Order cancelled successfully", true, res);
  } catch (err) {
    return response.error(err, res);
  }
};

// Get Order by ID API
exports.getOrderById = async (req, res) => {
  try {
    // Validate request body
    const { error, value } = getOrderByIdValidator.validate(req.body);
    if (error) {
      return response.validationErrorWithMessage(error.details[0].message, res);
    }

    const customerId = req.token.id;
    const { orderId } = value;

    // Find order and verify it belongs to the customer
    const order = await models.orders
      .findOne({
        _id: orderId,
        customer: customerId,
        isDeleted: false,
      })
      .populate([
        {
          path: "customer",
          model: models.customers,
          select: "name mobile emailId image",
        },
        {
          path: "rider",
          model: models.riders,
          select: "name mobile image coordinates",
        },
        {
          path: "vehicleType",
          model: models.vehicleTypes,
          select: "name",
        },
        {
          path: "appliedCoupon",
          model: models.coupons,
          select: "code description type discount minOrderAmount",
        },
        {
          path: "dropLocation.productDetails.category",
          model: models.categories,
          select: "name",
        },
      ]);

    if (!order) {
      return response.NoFoundDetailsRequest("Order not found", res);
    }

    return response.success("Order fetched successfully", order, res);
  } catch (err) {
    return response.error(err, res);
  }
};

// Get All Orders for Customer API
exports.getCustomerOrders = async (req, res) => {
  try {
    // Validate request body
    const { error, value } = getCustomerOrdersValidator.validate(req.body || {});
    if (error) {
      return response.validationErrorWithMessage(error.details[0].message, res);
    }

    const customerId = req.token.id;
    const {
      page = 1,
      limit = 10,
      status,
      date, // Simple date parameter (YYYY-MM-DD format)
      filterType // 'today', 'past', 'specific-date', 'all'
    } = value;

    let query = {
      customer: customerId,
      isDeleted: false,
    };

    // Add status filter if provided
    if (status) {
      query.status = status;
    }

    // Add date filtering based on filterType or date parameter
    if (filterType) {
      const now = new Date();
      const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const endOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

      switch (filterType) {
        case 'today':
          query.createdAt = {
            $gte: startOfDay,
            $lte: endOfDay
          };
          break;

        case 'past':
          query.createdAt = {
            $lt: startOfDay
          };
          break;

        case 'specific-date':
          if (date) {
            const selectedDate = new Date(date);
            const startOfSpecificDay = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), selectedDate.getDate());
            const endOfSpecificDay = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), selectedDate.getDate(), 23, 59, 59, 999);

            query.createdAt = {
              $gte: startOfSpecificDay,
              $lte: endOfSpecificDay
            };
          }
          break;

        case 'all':
        default:
          // No additional date filtering - get all orders
          break;
      }
    } else if (date) {
      // If no filterType but date is provided, use simple date filtering
      const selectedDate = new Date(date);
      const startOfDay = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), selectedDate.getDate());
      const endOfDay = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), selectedDate.getDate(), 23, 59, 59, 999);

      query.createdAt = {
        $gte: startOfDay,
        $lte: endOfDay
      };
    }

    const orders = await models.orders.paginate(query, {
      page: parseInt(page),
      limit: parseInt(limit),
      sort: { createdAt: -1 },
      populate: [
        {
          path: "customer",
          model: models.customers,
          select: "name mobile emailId image",
        },
        {
          path: "rider",
          model: models.riders,
          select: "name mobile image coordinates",
        },
        {
          path: "vehicleType",
          model: models.vehicleTypes,
          select: "name",
        },
        {
          path: "appliedCoupon",
          model: models.coupons,
          select: "code description type discount minOrderAmount",
        },
        {
          path: "dropLocation.productDetails.category",
          model: models.categories,
          select: "name",
        },
      ],
    });

    return response.success("Orders fetched successfully", orders, res);
  } catch (err) {
    return response.error(err, res);
  }
};

exports.getOrderLocations = async (req, res) => {
  try {
    const { orderId } = req.body;

    if (!orderId) {
      return response.error('Missing order ID', res);
    }
    if (!mongoose.isValidObjectId(orderId)) {
      return response.error('Invalid order ID format', res);
    }

    const objectId = new mongoose.Types.ObjectId(orderId);

    const order = await models.orders
      .findOne({
        _id: objectId,
        status: { $in: ['pending', 'assigned', 'reassigned', 'running'] },
        isDeleted: false
      })
      .populate('rider', 'coordinates name mobile')
      .select('pickupLocation dropLocation rider status _id');

    if (!order) {
      return response.error('Order not found or does not have status pending, assigned, reassigned, or running', res);
    }

    const isPickupPending = !order.pickupLocation.isPickedUp;

    let riderCurrentLocation = [];
    if (order.rider?.coordinates && order.rider.coordinates.length >= 2) {
      try {
        // Coordinates are stored as [latitude, longitude] array of strings
        // Convert them to numbers for the frontend
        riderCurrentLocation = [
          parseFloat(order.rider.coordinates[0]),
          parseFloat(order.rider.coordinates[1])
        ];
      } catch (error) {
        console.error('Error parsing rider coordinates:', error);
        riderCurrentLocation = [];
      }
    }

    const responseData = {
      orderId: order._id,
      type: isPickupPending ? 'pickup' : 'drop',
      locations: {
        riderCurrentLocation: riderCurrentLocation,
        pickupLocation: order.pickupLocation,
        dropLocation: order.dropLocation
      }
    };

    return response.success('Order locations fetched successfully', responseData, res);
  } catch (err) {
    console.error('Error fetching order locations:', err);
    return response.error(`Failed to fetch order locations: ${err.message}`, res);
  }
};


// Fare Estimation API
exports.getFareEstimation = async (req, res) => {
  try {
    const { error, value } = fareEstimationValidator.validate(req.body);
    if (error) {
      return response.validationErrorWithMessage(error.details[0].message, res);
    }

    const {
      vehicleType,
      pickupLocation,
      dropLocation,
      couponCode,
    } = value;

    const vehicleTypeData = await models.vehicleTypes.findById(vehicleType);
    if (!vehicleTypeData) {
      return response.NoFoundDetailsRequest("Vehicle type not found", res);
    }

    // Get customer city - prefer req.city from middleware, otherwise fetch from token
    let customerCity = null;
    
    // First check if req.city is set by isCustomer middleware
    if (req.city) {
      customerCity = req.city;
    } else if (req.token && req.token.id) {
      // If not set by middleware, fetch from database
      const customerData = await models.customers.findById(req.token.id).select('city').lean();
      if (customerData && customerData.city) {
        customerCity = customerData.city;
      }
    }


    const baseFare = await calculateFare(
      pickupLocation,
      dropLocation,
      vehicleTypeData,
      customerCity
    );

    let appliedCoupon = null;
    let finalFare = { ...baseFare };
    let couponDetails = null;

    if (couponCode) {
      const coupon = await models.coupons.findOne({
        code: couponCode.toUpperCase(),
        isActive: true,
        expiryDate: { $gt: new Date() }
      });

      if (coupon) {
        if (baseFare.payableAmount >= coupon.minOrderAmount) {
          let discountAmount = 0;
          if (coupon.type === 'percentage') {
            discountAmount = (baseFare.payableAmount * coupon.discount) / 100;
          } else if (coupon.type === 'fixed') {
            discountAmount = coupon.discount;
          }

          if (discountAmount > baseFare.payableAmount) {
            discountAmount = baseFare.payableAmount;
          }

          const finalAmount = baseFare.payableAmount - discountAmount;

          appliedCoupon = coupon._id;
          finalFare = {
            ...baseFare,
            discountCoupons: Math.round(discountAmount * 100) / 100,
            payableAmount: Math.round(finalAmount * 100) / 100
          };

          couponDetails = {
            code: coupon.code,
            description: coupon.description,
            type: coupon.type,
            discount: coupon.discount,
            minOrderAmount: coupon.minOrderAmount,
            discountAmount: Math.round(discountAmount * 100) / 100,
            isValid: true
          };
        } else {
          couponDetails = {
            code: coupon.code,
            description: coupon.description,
            type: coupon.type,
            discount: coupon.discount,
            minOrderAmount: coupon.minOrderAmount,
            discountAmount: 0,
            isValid: false,
            message: `Minimum order amount required: ₹${coupon.minOrderAmount}`
          };
        }
      } else {
        couponDetails = {
          isValid: false,
          message: "Invalid or expired coupon code"
        };
      }
    }

    const estimationData = {
      vehicleType: {
        _id: vehicleTypeData._id,
        name: vehicleTypeData.name,
        maximumWeightCapacity: vehicleTypeData.maximumWeightCapacity,
        description: vehicleTypeData.description
      },
      fare: finalFare,
      coupon: couponDetails,
      estimation: {
        baseAmount: baseFare.baseAmount || (baseFare.distanceCharge + baseFare.vulnerabilityCharge), // Base = distanceCharge + vulnerabilityCharge (before category pricing)
        discountAmount: finalFare.discountCoupons,
        finalAmount: finalFare.payableAmount,
        savings: (baseFare.baseAmount || (baseFare.distanceCharge + baseFare.vulnerabilityCharge)) - finalFare.payableAmount
      },
      breakdown: {
        distance: finalFare.distance,
        distanceCharge: finalFare.distanceCharge,
        vehicleCharge: finalFare.vehicleCharge,
        vulnerabilityCharge: finalFare.vulnerabilityCharge,
        categoryPricing: finalFare.categoryPricing || 0,
        discountCoupons: finalFare.discountCoupons,
        totalAmount: finalFare.payableAmount
      }
    };

    return response.success("Fare estimation calculated successfully", estimationData, res);
  } catch (err) {
    console.error('Error in fare estimation:', err);
    return response.error(err.message || "Failed to calculate fare estimation", res);
  }
};

async function calculateFare(pickupLocation, dropLocation, vehicleTypeData, customerCity = null) {
  try {
    let maxDistance = 0;
    const pickupCoords = pickupLocation.coordinates;

    dropLocation.forEach((location) => {
      const dropCoords = location.coordinates;

      const lat1 = parseFloat(pickupCoords[0]);
      const lon1 = parseFloat(pickupCoords[1]);
      const lat2 = parseFloat(dropCoords[0]);
      const lon2 = parseFloat(dropCoords[1]);

      const distance = calculateDistance(lat1, lon1, lat2, lon2);

      if (distance > maxDistance) {
        maxDistance = distance;
      }
    });

    // Find fare config - prioritize city-specific, fallback to all-city (null)
    let fareConfig = null;
    if (customerCity) {
      // First try to find city-specific fare
      fareConfig = await models.fares.findOne({
      vehicleType: vehicleTypeData._id,
        city: customerCity,
      isDeleted: false,
    });
    }
    
    // If no city-specific fare found, try all-city fare (city: null)
    if (!fareConfig) {
      fareConfig = await models.fares.findOne({
        vehicleType: vehicleTypeData._id,
        city: null,
        isDeleted: false,
      });
    }

    if (!fareConfig) {
      throw new Error(`Fare configuration not found for vehicle type: ${vehicleTypeData.name} (ID: ${vehicleTypeData._id}). Please create fare configuration for this vehicle type first.`);
    }

    let distanceCharge = 0;
    for (const range of fareConfig.kmRanges) {
      if (maxDistance >= range.minKm && maxDistance <= range.maxKm) {
        distanceCharge = maxDistance * range.ratePerKm;
        break;
      }
    }


    let vulnerabilityCharge = 0;
    let hasVulnerableProduct = false;

    // Check pickup location products for vulnerable items
    if (pickupLocation && pickupLocation.productDetails && Array.isArray(pickupLocation.productDetails)) {
      for (const product of pickupLocation.productDetails) {
        // Handle both boolean true and string 'true', and also check for truthy values
        const isVulnerable = product.isVulnerable === true || 
                            product.isVulnerable === 'true' || 
                            product.isVulnerable === 1 ||
                            String(product.isVulnerable).toLowerCase() === 'true';
        if (isVulnerable) {
          hasVulnerableProduct = true;
          break;
        }
      }
    }

    // Check drop location products for vulnerable items (if not already found)
    if (!hasVulnerableProduct) {
      for (const location of dropLocation) {
        if (location && location.productDetails && Array.isArray(location.productDetails)) {
          for (const product of location.productDetails) {
            // Handle both boolean true and string 'true', and also check for truthy values
            const isVulnerable = product.isVulnerable === true || 
                                product.isVulnerable === 'true' || 
                                product.isVulnerable === 1 ||
                                String(product.isVulnerable).toLowerCase() === 'true';
            if (isVulnerable) {
              hasVulnerableProduct = true;
              break;
            }
          }
        }
        if (hasVulnerableProduct) break;
      }
    }

    // Add vulnerability charge if any vulnerable product is found
    // vulnerabilityCharge should be added to base amount, then category pricing calculated on top
    if (hasVulnerableProduct && fareConfig.vulnerabilityCharge) {
      vulnerabilityCharge = Number(fareConfig.vulnerabilityCharge) || 0;
    }


    // Calculate category pricing
    let categoryPricingAmount = 0;
    const categoryIds = new Set(); // Use Set to avoid duplicate categories
    const categoryNames = new Set(); // Collect category names that are not valid ObjectIds

    // Collect all unique category IDs from productDetails
    // Separate valid ObjectIds from category names
    for (const location of dropLocation) {
      for (const product of location.productDetails) {
        if (product.category) {
          // Check if category is a valid ObjectId
          if (mongoose.isValidObjectId(product.category)) {
            categoryIds.add(product.category.toString());
          } else {
            // If category is not a valid ObjectId, assume it's a name and collect it
            categoryNames.add(product.category);
          }
        }
      }
    }

    // If we have category names, look them up to get their IDs
    if (categoryNames.size > 0) {
      const categoryDocs = await models.categories.find({ 
        name: { $in: Array.from(categoryNames) },
        isDeleted: { $ne: true }
      }).select('_id').lean();
      
      categoryDocs.forEach(category => {
        categoryIds.add(category._id.toString());
      });
    }

    // Fetch category pricing for each category
    if (categoryIds.size > 0) {
      // Convert category IDs to ObjectIds for query
      const validCategoryObjectIds = Array.from(categoryIds).map(id => new mongoose.Types.ObjectId(id));
      
      const categoryPricingQuery = {
        category: { $in: validCategoryObjectIds },
        isActive: true
      };

      // Filter by city: customer's city or null (all cities)
      if (customerCity) {
        categoryPricingQuery.$or = [
          { city: customerCity },
          { city: null } // All-city pricing
        ];
      } else {
        categoryPricingQuery.city = null; // Only all-city pricing if no customer city
      }

      const categoryPricings = await models.categoryPricing.find(categoryPricingQuery).lean();

      // Apply category pricing - prioritize city-specific over all-city
      const appliedPricing = new Map(); // categoryId -> pricing

      for (const pricing of categoryPricings) {
        const categoryId = pricing.category.toString();
        
        // If no pricing for this category yet, or if this is city-specific and previous was all-city
        if (!appliedPricing.has(categoryId)) {
          appliedPricing.set(categoryId, pricing);
        } else {
          const existing = appliedPricing.get(categoryId);
          // Prefer city-specific pricing over all-city pricing
          if (pricing.city && !existing.city) {
            appliedPricing.set(categoryId, pricing);
          }
        }
      }

      // Calculate total category pricing amount
      for (const [categoryId, pricing] of appliedPricing) {
        if (pricing.pricingType === 'fixed') {
          // Fixed amount: add to total
          categoryPricingAmount += pricing.pricingValue;
        } else if (pricing.pricingType === 'percentage') {
          // Percentage: calculate percentage of base amount (distanceCharge + vulnerabilityCharge)
          const baseAmount = distanceCharge + vulnerabilityCharge;
          categoryPricingAmount += (baseAmount * pricing.pricingValue) / 100;
        }
      }
    }

    // Base amount = distance charge + vulnerability charge
    // Category pricing is calculated on this base amount (for percentage type)
    const baseAmount = distanceCharge + vulnerabilityCharge;
    const payableAmount = baseAmount + categoryPricingAmount;

    return {
      distance: Math.round(maxDistance * 100) / 100,
      distanceCharge: Math.round(distanceCharge * 100) / 100,
      vehicleType: vehicleTypeData._id,
      vehicleCharge: 0,
      vulnerabilityCharge: Math.round(vulnerabilityCharge * 100) / 100,
      categoryPricing: Math.round(categoryPricingAmount * 100) / 100,
      discountCoupons: 0,
      baseAmount: Math.round(baseAmount * 100) / 100, // Base amount = distanceCharge + vulnerabilityCharge
      payableAmount: Math.round(payableAmount * 100) / 100,
    };
  } catch (error) {
    throw new Error("Error calculating fare: " + error.message);
  }
}
function calculateDistance(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
    Math.cos((lat2 * Math.PI) / 180) *
    Math.sin(dLon / 2) *
    Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

async function generateOrderNumber() {
  // Get last order
  const lastOrder = await models.orders
    .findOne()
    .sort({ createdAt: -1 })
    .select("orderNo");

  let nextSequence = 1;
  if (lastOrder && lastOrder.orderNo) {
    const lastSequence = parseInt(lastOrder.orderNo.replace("ORD", ""), 10);
    nextSequence = lastSequence + 1;
  }

  const sequence = String(nextSequence).padStart(6, "0");

  return `ORD${sequence}`;
}



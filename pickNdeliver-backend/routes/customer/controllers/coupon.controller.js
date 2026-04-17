const response = require("../../../utils/response");
const models = require("../../../models/z-index");
const Joi = require("joi");

// Validation schemas
const applyCouponValidator = Joi.object({
  couponCode: Joi.string().required().trim(),
  orderAmount: Joi.number().required().min(0),
});

exports.getAvailableCoupons = async (req, res) => {
  try {
    const customerId = req.token.id;
    const customerCity = req.city; // Could be ObjectId, null, or undefined

    const currentDate = new Date();

    // Base query: active and not expired
    const couponQuery = {
      isActive: true,
      expiryDate: { $gt: currentDate }
    };

    if (customerCity) {
      // Customer has a specific city → match that city OR global
      couponQuery.$or = [
        { city: customerCity },  // Coupons for this exact city
        { city: null }           // Global coupons
      ];
    } else {
      // Customer has no city (req.city is null/undefined) → only global coupons
      couponQuery.city = null;
    }

    const availableCoupons = await models.coupons.find(couponQuery);

    // Get used coupons by this customer
    const usedCoupons = await models.usedCoupons.find({
      customer: customerId
    }).select('coupon');

    const usedCouponIds = usedCoupons.map(uc => uc.coupon.toString());

    // Filter out already used coupons
    const eligibleCoupons = availableCoupons.filter(coupon =>
      !usedCouponIds.includes(coupon._id.toString())
    );

    return response.success("Available coupons fetched successfully", eligibleCoupons, res);
  } catch (err) {
    return response.error(err, res);
  }
};

// Apply Coupon API
exports.applyCoupon = async (req, res) => {
  try {
    // Validate request body
    const { error, value } = applyCouponValidator.validate(req.body);
    if (error) {
      return response.validationErrorWithMessage(error.details[0].message, res);
    }

    const customerId = req.token.id;
    const { couponCode, orderAmount } = value;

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
    if (orderAmount < coupon.minOrderAmount) {
      return response.NoFoundDetailsRequest(
        `Minimum order amount required: ₹${coupon.minOrderAmount}`,
        res
      );
    }

    // Calculate discount
    let discountAmount = 0;
    if (coupon.type === 'percentage') {
      discountAmount = (orderAmount * coupon.discount) / 100;
    } else if (coupon.type === 'fixed') {
      discountAmount = coupon.discount;
    }

    // Ensure discount doesn't exceed order amount
    if (discountAmount > orderAmount) {
      discountAmount = orderAmount;
    }

    const finalAmount = orderAmount - discountAmount;

    return response.success("Coupon is applicable", {
      coupon: {
        _id: coupon._id,
        code: coupon.code,
        description: coupon.description,
        type: coupon.type,
        discount: coupon.discount,
        minOrderAmount: coupon.minOrderAmount
      },
      orderAmount,
      discountAmount: Math.round(discountAmount * 100) / 100,
      finalAmount: Math.round(finalAmount * 100) / 100
    }, res);

  } catch (err) {
    return response.error(err, res);
  }
};

// Get Customer's Used Coupons API
exports.getUsedCoupons = async (req, res) => {
  try {
    const customerId = req.token.id;
    const { page = 1, limit = 10 } = req.body;

    const usedCoupons = await models.usedCoupons.paginate(
      { customer: customerId },
      {
        page: parseInt(page),
        limit: parseInt(limit),
        sort: { createdAt: -1 },
        populate: [
          {
            path: "coupon",
            model: models.coupons,
            select: "code description type discount minOrderAmount expiryDate"
          },
          {
            path: "order",
            model: models.orders,
            select: "orderNo createdAt"
          }
        ]
      }
    );

    return response.success("Used coupons fetched successfully", usedCoupons, res);
  } catch (err) {
    return response.error(err, res);
  }
};

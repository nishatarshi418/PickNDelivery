const response = require("../../../utils/response");
const models = require("../../../models/z-index");
const { sendMessageToUser } = require("../../../core/socket");
const fcmNotification = require("../../../utils/fcmToken_notification");
const mongoose = require("mongoose");
const Joi = require("joi");

exports.createOrderNotification = async (req, res) => {
  try {
    const { orderTrackingId, status } = req.body;

    // Validate required fields
    if (!orderTrackingId || !status) {
      return response.badRequest(res, "Order tracking ID and status are required");
    }

    // Validate status
    const validStatuses = [
      "created",
      "pending",
      "assigned",
      "reassigned",
      "picked",
      "accepted",
      "rejected",
      "running",
      "delivered",
      "returned",
      "cancelled",
    ];
    if (!validStatuses.includes(status)) {
      return response.badRequest(res, "Invalid order status");
    }

    // Find the order tracking entry
    const orderTracking = await models.orderTrackings.findById(orderTrackingId).lean();
    if (!orderTracking) {
      return response.badRequest(res, "Order tracking entry not found");
    }

    // Determine userId and userType based on orderTracking.user.type
    let userId, userType;
    if (orderTracking.user.type === "admin") {
      userId = orderTracking.user.id;
      userType = "admin";
      // Validate admin exists
      const admin = await models.admins.findOne({ _id: userId });
      if (!admin) {
        return response.badRequest(res, "Admin not found");
      }
    } else {
      // Map 'customer' or 'rider' to 'customer' for userType
      userId = orderTracking.user.id;
      userType = "customer";
      // Validate customer exists and is not deleted
      const customer = await models.customers.findOne({ _id: userId, isDeleted: false });
      if (!customer) {
        return response.badRequest(res, "Customer not found or has been deleted");
      }
    }

    // Generate notification title and description based on status
    const statusMessages = {
      created: {
        title: "Order Created",
        description: `Your order with ID ${orderTracking.orderId} has been created.`,
      },
      pending: {
        title: "Order Pending",
        description: `Your order with ID ${orderTracking.orderId} is pending processing.`,
      },
      assigned: {
        title: "Order Assigned",
        description: `Your order with ID ${orderTracking.orderId} has been assigned to a rider.`,
      },
      reassigned: {
        title: "Order Reassigned",
        description: `Your order with ID ${orderTracking.orderId} has been reassigned to a new rider.`,
      },
      picked: {
        title: "Order Picked Up",
        description: `Your order with ID ${orderTracking.orderId} has been picked up by the rider.`,
      },
      accepted: {
        title: "Order Accepted",
        description: `Your order with ID ${orderTracking.orderId} has been accepted by the rider.`,
      },
      rejected: {
        title: "Order Rejected",
        description: `Your order with ID ${orderTracking.orderId} was rejected by the rider.`,
      },
      running: {
        title: "Order In Progress",
        description: `Your order with ID ${orderTracking.orderId} is currently in progress.`,
      },
      delivered: {
        title: "Order Delivered",
        description: `Your order with ID ${orderTracking.orderId} has been successfully delivered.`,
      },
      returned: {
        title: "Order Returned",
        description: `Your order with ID ${orderTracking.orderId} has been returned.`,
      },
      cancelled: {
        title: "Order Cancelled",
        description: `Your order with ID ${orderTracking.orderId} has been cancelled.`,
      },
    };

    // Create notification
    const notification = await models.notifications.create({
      title: statusMessages[status].title,
      description: statusMessages[status].description,
      userId,
      userType,
      notificationType: "order",
    });

    // Populate userId for response
    await notification.populate("userId");

    return response.success("Notification created successfully", notification, res);
  } catch (err) {
    return response.error(err, res);
  }
};

const updateNotificationStatusValidator = Joi.object({
  isNotification: Joi.boolean().required()
});

const getNotificationsValidator = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  startDate: Joi.date().iso().optional().allow('',null),
  endDate: Joi.date().iso().optional().allow('',null),
  limit: Joi.number().integer().min(1).max(100).default(10),
  notificationType: Joi.string().valid("offer", "order").optional(),
  sortBy: Joi.string().valid("createdAt", "title").default("createdAt"),
  sortOrder: Joi.string().valid("asc", "desc").default("desc"),
  search: Joi.string().trim().optional().allow('',null) // Search in title or description
});

// Get Customer Notifications
exports.getCustomerNotifications = async (req, res) => {
  try {
    // Validate request body parameters (for mobile app POST requests)
    const { error, value } = getNotificationsValidator.validate(req.body);
    if (error) {
      return response.validationErrorWithMessage(error.details[0].message, res);
    }

    const customerId = req.token.id; // Get customer ID from token
    const { page, limit, notificationType, sortBy, sortOrder, search, startDate, endDate } = value;

    // Verify customer exists and is not deleted
    const customerData = await models.customers.findOne({
      _id: customerId,
      isDeleted: false
    });
    
    if (!customerData) {
      return response.NoFoundDetailsRequest("Customer not found or has been deleted", res);
    }

    // Build query filter
    // CRITICAL: Convert string customerId to ObjectId - mongoose-paginate requires explicit ObjectId
    // Database stores userId as ObjectId("6943f2ebd79d0415ea53f2e3"), token provides string
    if (!mongoose.Types.ObjectId.isValid(customerId)) {
      return response.badRequest(res, "Invalid customer ID format");
    }
    
    // Create ObjectId explicitly - this is required for mongoose-paginate-v2
    const customerObjectId = new mongoose.Types.ObjectId(customerId);
    
    const filter = {
      userId: customerObjectId, // Explicit ObjectId instance
      userType: "customer"
    };
    

    // Add notification type filter if provided
    if (notificationType) {
      filter.notificationType = notificationType;
    }

    // Add date range filter if provided
    if (startDate || endDate) {
      filter.createdAt = {};
      if (startDate) {
        filter.createdAt.$gte = new Date(startDate);
      }
      if (endDate) {
        // Set endDate to end of day (23:59:59)
        const endDateTime = new Date(endDate);
        endDateTime.setHours(23, 59, 59, 999);
        filter.createdAt.$lte = endDateTime;
      }
    }

    // Add search functionality
    if (search && search.trim() !== '') {
      // Combine search with other filters using $and
      const baseFilter = { ...filter };
      filter.$and = [
        baseFilter,
        {
          $or: [
            { title: { $regex: search, $options: "i" } },
            { description: { $regex: search, $options: "i" } }
          ]
        }
      ];
      // Remove individual fields since they're now in $and
      delete filter.userId;
      delete filter.userType;
      delete filter.notificationType;
      delete filter.createdAt;
    }

    // Build sort object
    const sort = {};
    sort[sortBy] = sortOrder === "desc" ? -1 : 1;

    // Pagination options
    const options = {
      page: parseInt(page),
      limit: parseInt(limit),
      sort,
      lean: true, // Return plain JavaScript objects for better performance
      select: "title description notificationType createdAt updatedAt" // Select specific fields
    };

    // Get paginated notifications
    const notifications = await models.notifications.paginate(filter, options);

    // Format response data
    const responseData = {
      notifications: notifications.docs,
      pagination: {
        currentPage: notifications.page,
        totalPages: notifications.totalPages,
        totalNotifications: notifications.totalDocs,
        hasNextPage: notifications.hasNextPage,
        hasPrevPage: notifications.hasPrevPage,
        limit: notifications.limit
      }
    };

    return response.success(
      "Customer notifications retrieved successfully", 
      responseData, 
      res
    );

  } catch (err) {
    return response.error(err, res);
  }
};

// Get Admin Notifications
exports.getAdminNotifications = async (req, res) => {
  try {
    // Validate query parameters
    const { error, value } = getNotificationsValidator.validate(req.query);
    if (error) {
      return response.validationErrorWithMessage(error.details[0].message, res);
    }

    const adminId = req.token.id; // Get admin ID from token
    const { page, limit, notificationType, sortBy, sortOrder } = value;

    // Verify admin exists
    const adminData = await models.admins.findById(adminId).select('role');
    if (!adminData) {
      return response.NoFoundDetailsRequest("Admin not found", res);
    }

    // Build query filter
    let filter = {};
    
    // Filter by cities from middleware (for sub-admin always, for super-admin when city is selected)
    // req.adminCities is set by middleware: empty for superAdmin with "All" selected, or [selectedCityId] when city is selected
    if (req.adminCities && req.adminCities.length > 0) {
      // Get customer IDs in admin's cities
      const customersInCities = await models.customers.find({
        city: { $in: req.adminCities },
        isDeleted: { $ne: true }
      }).select('_id').lean();
      const customerIds = customersInCities.map(c => c._id);
      
      // Get rider IDs in admin's cities
      const ridersInCities = await models.riders.find({
        city: { $in: req.adminCities },
        isDeleted: { $ne: true }
      }).select('_id').lean();
      const riderIds = ridersInCities.map(r => r._id);
      
      // Combine all user IDs
      const allUserIds = [...customerIds, ...riderIds];
      
      if (allUserIds.length > 0) {
        filter.userId = { $in: allUserIds };
      } else {
        // No users in cities, show nothing
        filter.userId = null;
      }
    }
    // If adminCities is empty (superAdmin with "All" selected), no filter is applied - show all notifications

    // Add notification type filter if provided
    if (notificationType) {
      filter.notificationType = notificationType;
    }

    // Build sort object
    const sort = {};
    sort[sortBy] = sortOrder === "desc" ? -1 : 1;

    // Pagination options
    const options = {
      page: parseInt(page),
      limit: parseInt(limit),
      sort,
      lean: true,
      select: "title description notificationType userType userId createdAt updatedAt"
    };

    // Get paginated notifications
    const notifications = await models.notifications.paginate(filter, options);
    
    // Manually populate user details based on userType
    const populatedDocs = await Promise.all(notifications.docs.map(async (notification) => {
      let userDetails = null;
      if (notification.userId) {
        if (notification.userType === 'customer') {
          userDetails = await models.customers.findById(notification.userId).select('name mobile').lean();
        } else if (notification.userType === 'rider') {
          userDetails = await models.riders.findById(notification.userId).select('name mobile').lean();
        }
      }
      return {
        ...notification,
        user: userDetails
      };
    }));
    
    notifications.docs = populatedDocs;

    // Format response data
    const responseData = {
      notifications: notifications.docs,
      pagination: {
        currentPage: notifications.page,
        totalPages: notifications.totalPages,
        totalNotifications: notifications.totalDocs,
        hasNextPage: notifications.hasNextPage,
        hasPrevPage: notifications.hasPrevPage,
        limit: notifications.limit
      }
    };

    return response.success(
      "Admin notifications retrieved successfully", 
      responseData, 
      res
    );

  } catch (err) {
    return response.error(err, res);
  }
};

// Get All Notifications (Admin only - to see all system notifications)
exports.getAllNotifications = async (req, res) => {
  try {
    // Validation schema for admin get all notifications
    const getAllNotificationsValidator = Joi.object({
      notificationType: Joi.string().valid("offer", "order").optional(),
      userType: Joi.string().valid("admin", "customer").optional(),
      sortBy: Joi.string().valid("createdAt", "title", "userType").default("createdAt"),
      sortOrder: Joi.string().valid("asc", "desc").default("desc"),
      search: Joi.string().trim().optional() // Search in title or description
    });

    const { error, value } = getAllNotificationsValidator.validate(req.query);
    if (error) {
      return response.validationErrorWithMessage(error.details[0].message, res);
    }

    const customerId = req.token.id;
    const { notificationType, userType, sortBy, sortOrder, search } = value;

    // Verify admin exists
    const adminData = await models.admins.findById(customerId);
    if (!adminData) {
      return response.NoFoundDetailsRequest("Admin not found", res);
    }

    // Build query filter
    const filter = {};

    // Add filters if provided
    if (notificationType) {
      filter.notificationType = notificationType;
    }

    if (userType) {
      filter.userType = userType;
    }

    // Add search functionality
    if (search) {
      filter.$or = [
        { title: { $regex: search, $options: "i" } },
        { description: { $regex: search, $options: "i" } }
      ];
    }

    // Build sort object
    const sort = {};
    sort[sortBy] = sortOrder === "desc" ? -1 : 1;

    // Get all notifications with user details
    const notifications = await models.notifications
      .find(filter)
      .populate({
        path: "userId",
        select: "name email mobile" // Select only necessary fields
      })
      .select("title description notificationType userType createdAt updatedAt")
      .sort(sort)
      .lean();

    return response.success(
      "All notifications retrieved successfully", 
      notifications, 
      res
    );

  } catch (err) {
    return response.error(err, res);
  }
};

// Get Notification Counts (for dashboard)
exports.getNotificationCounts = async (req, res) => {
  try {
    const userId = req.token.id;
    const userType = req.token.userType || (req.path.includes('admin') ? 'admin' : 'customer');

    // Verify user exists
    if (userType === 'admin') {
      const adminData = await models.admins.findById(userId);
      if (!adminData) {
        return response.NoFoundDetailsRequest("Admin not found", res);
      }
    } else {
      const customerData = await models.customers.findOne({
        _id: userId,
        isDeleted: false
      });
      if (!customerData) {
        return response.NoFoundDetailsRequest("Customer not found or has been deleted", res);
      }
    }

    // Get notification counts
    const totalCount = await models.notifications.countDocuments({
      userId: userId,
      userType: userType
    });

    const orderNotifications = await models.notifications.countDocuments({
      userId: userId,
      userType: userType,
      notificationType: "order"
    });

    const offerNotifications = await models.notifications.countDocuments({
      userId: userId,
      userType: userType,
      notificationType: "offer"
    });

    // Get recent notifications (last 7 days)
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    const recentCount = await models.notifications.countDocuments({
      userId: userId,
      userType: userType,
      createdAt: { $gte: sevenDaysAgo }
    });

    const countsData = {
      total: totalCount,
      order: orderNotifications,
      offer: offerNotifications,
      recent: recentCount
    };

    return response.success(
      "Notification counts retrieved successfully", 
      countsData, 
      res
    );

  } catch (err) {
    return response.error(err, res);
  }
};


exports.updateNotificationStatus = async (req, res) => {
  try {
    // Validate request body
    const { error, value } = updateNotificationStatusValidator.validate(req.body);
    if (error) {
      return response.validationErrorWithMessage(error.details[0].message, res);
    }

    const adminId = req.token.id; // Get admin ID from token
    const { isNotification } = value;

    // Find and update admin notification status
    const updatedAdmin = await models.admins.findByIdAndUpdate(
      adminId,
      { 
        isNotification: isNotification
      },
      { 
        new: true,
        select: 'isNotification'
      }
    );

    if (!updatedAdmin) {
      return response.NoFoundDetailsRequest("Admin not found", res);
    }

    return response.success(
      "Notification status updated successfully", 
      {
        isNotification: updatedAdmin.isNotification
      }, 
      res
    );

  } catch (err) {
    return response.error(err, res);
  }
};

// Send Notification (Admin only)
const sendNotificationValidator = Joi.object({
  title: Joi.string().required().messages({
    'string.empty': 'Title is required',
    'any.required': 'Title is required'
  }),
  description: Joi.string().required().messages({
    'string.empty': 'Description is required',
    'any.required': 'Description is required'
  }),
  recipientType: Joi.string().valid('rider', 'customer', 'all').required().messages({
    'any.only': 'Recipient type must be rider, customer, or all',
    'any.required': 'Recipient type is required'
  }),
  recipientIds: Joi.array().items(Joi.string()).optional()
});

exports.sendNotification = async (req, res) => {
  try {
    // Validate request body
    const { error, value } = sendNotificationValidator.validate(req.body);
    if (error) {
      return response.validationErrorWithMessage(error.details[0].message, res);
    }

    const { title, description, recipientType, recipientIds } = value;
    const adminId = req.token.id;
    const adminRole = req.adminRole || 'admin';
    const adminCities = req.adminCities || [];

    // Determine which cities to filter by based on admin role
    let filterCities = null;
    
    if (adminRole === 'admin') {
      // Sub-admin: only send to users in their assigned cities
      if (adminCities.length === 0) {
        return response.badRequest(res, "Sub-admin must have cities assigned to send notifications");
      }
      filterCities = adminCities;
    } else if (adminRole === 'superAdmin') {
      // Super-admin: 
      // - If a specific city is selected in header (adminCities has values), use that city
      // - If "all" is selected (adminCities is empty), send to all cities (filterCities remains null)
      if (adminCities.length > 0) {
        // Specific city selected in header
        filterCities = adminCities;
      }
      // If adminCities is empty, filterCities remains null (send to all cities)
    }

    // Build query filters for customers and riders
    let customerQuery = {
      isDeleted: { $ne: true },
      isActive: true
    };
    
    let riderQuery = {
      isDeleted: { $ne: true },
      isActive: true,
      isVerified: true
    };

    // Apply city filter if needed
    // If filterCities is null (super admin with "all" selected), no city filter is applied (send to all cities)
    // If filterCities has values, filter by those cities
    if (filterCities && filterCities.length > 0) {
      customerQuery.city = { $in: filterCities };
      riderQuery.city = { $in: filterCities };
    }
    // If filterCities is null, queries will fetch from all cities (no city filter)

    // If specific recipient IDs provided, filter by them
    if (recipientIds && recipientIds.length > 0) {
      customerQuery._id = { $in: recipientIds };
      riderQuery._id = { $in: recipientIds };
    }

    // Get recipients based on recipientType (including FCM tokens)
    // recipientType can be: 'customer', 'rider', or 'all'
    // City filtering is already applied in customerQuery and riderQuery above
    let customers = [];
    let riders = [];
    
    if (recipientType === 'customer' || recipientType === 'all') {
      // Fetch customers based on city filter (if any) and recipientType
      customers = await models.customers.find(customerQuery).select('_id fcmToken').lean();
    }
    
    if (recipientType === 'rider' || recipientType === 'all') {
      // Fetch riders based on city filter (if any) and recipientType
      riders = await models.riders.find(riderQuery).select('_id fcmToken').lean();
    }

    // Prepare notification data
    const notificationData = {
      title,
      description,
      notificationType: 'offer'
    };

    // Send notifications via Socket.IO, FCM, and save to database
    let customerCount = 0;
    let riderCount = 0;
    let customerFcmCount = 0;
    let riderFcmCount = 0;

    // Send to customers
    for (const customer of customers) {
      try {
        // Save notification to database
        await models.notifications.create({
          ...notificationData,
          userId: customer._id,
          userType: 'customer'
        });

        // Send via Socket.IO
        sendMessageToUser({
          userId: String(customer._id),
          userType: 'customer',
          message: {
            type: 'admin_notification',
            title: title,
            content: description,
            data: notificationData
          }
        });

        // Send via Firebase Cloud Messaging if FCM token exists
        if (customer.fcmToken && customer.fcmToken.trim() !== '') {
          try {
            await fcmNotification.sendNotification(customer.fcmToken, [
              title,
              description,
              {
                type: 'admin_notification',
                notificationType: 'offer',
                ...notificationData
              }
            ]);
            customerFcmCount++;
          } catch (fcmErr) {
            console.error(`Failed to send FCM notification to customer ${customer._id}:`, fcmErr);
            // Continue even if FCM fails
          }
        }

        customerCount++;
      } catch (err) {
        console.error(`Failed to send notification to customer ${customer._id}:`, err);
        // Continue with other customers even if one fails
      }
    }

    // Send to riders
    for (const rider of riders) {
      try {
        // Save notification to database
        await models.notifications.create({
          ...notificationData,
          userId: rider._id,
          userType: 'rider'
        });

        // Send via Socket.IO
        sendMessageToUser({
          userId: String(rider._id),
          userType: 'rider',
          message: {
            type: 'admin_notification',
            title: title,
            content: description,
            data: notificationData
          }
        });

        // Send via Firebase Cloud Messaging if FCM token exists
        if (rider.fcmToken && rider.fcmToken.trim() !== '') {
          try {
            await fcmNotification.sendNotification(rider.fcmToken, [
              title,
              description,
              {
                type: 'admin_notification',
                notificationType: 'offer',
                ...notificationData
              }
            ]);
            riderFcmCount++;
          } catch (fcmErr) {
            console.error(`Failed to send FCM notification to rider ${rider._id}:`, fcmErr);
            // Continue even if FCM fails
          }
        }

        riderCount++;
      } catch (err) {
        console.error(`Failed to send notification to rider ${rider._id}:`, err);
        // Continue with other riders even if one fails
      }
    }

    const totalSent = customerCount + riderCount;
    const totalFcmSent = customerFcmCount + riderFcmCount;

    return response.success(
      `Notification sent successfully to ${totalSent} recipient(s)${totalFcmSent > 0 ? ` (${totalFcmSent} via FCM)` : ''}`,
      {
        customers: customerCount,
        riders: riderCount,
        total: totalSent,
        fcm: {
          customers: customerFcmCount,
          riders: riderFcmCount,
          total: totalFcmSent
        }
      },
      res
    );
  } catch (err) {
    console.error("Error in sendNotification:", err);
    return response.error(err.message || "Failed to send notification", res);
  }
};
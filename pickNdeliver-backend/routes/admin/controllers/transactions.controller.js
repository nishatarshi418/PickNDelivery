const response = require("../../../utils/response");
const models = require("../../../models/z-index");
const mongoose = require("mongoose");
const { sendMessageToUser } = require("../../../core/socket");

exports.getTransactions = async (req, res) => {
  try {
    const { page, limit, rider } = req.body;
    let query = {};
    
    // Filter by admin's cities (for sub-admin always, for super-admin when city is selected)
    if (req.adminCities && req.adminCities.length > 0) {
      // Get riders in admin's cities
      const ridersInCities = await models.riders.find({
        city: { $in: req.adminCities },
        isDeleted: { $ne: true }
      }).select('_id').lean();
      const riderIds = ridersInCities.map(r => r._id);
      query.fromUserId = { $in: riderIds };
    }
    
    if (rider) {
      query.fromUserId = rider;
    }
    
    let transactions = await models.transactions.paginate(query, {
      page,
      limit,
      populate: [
        {
          path: 'fromUserId',
          model: models.customers,
          select : 'name'
        },
        {
          path: 'fromUserId',
          model: models.riders,
          select : 'name city',
          populate: { path: 'city', select: 'name' }
        },
        {
          path: 'orderId',
          model: models.orders,
          select : 'orderNo'
        }
      ],
      sort: { createdAt: -1 },
    });
    return response.success(
      "Transactions fetched successfully",
      transactions,
      res
    );
  } catch (err) {
    return response.error(err, res);
  }
};

exports.getPendingBalanceRequests = async (req, res) => {
  try {
    let { page = 1, limit = 10, riderId, isSubbmitted, startDate, endDate } = req.body;

    // Build base query (non-approved balances only)
    let baseQuery = { isApproved: false };

    if (riderId) baseQuery.riderId = new mongoose.Types.ObjectId(riderId);
    if (typeof isSubbmitted === "boolean") baseQuery.isSubbmitted = isSubbmitted;
    if (startDate && endDate) {
      baseQuery.createdAt = {
        $gte: new Date(startDate),
        $lte: new Date(endDate),
      };
    }
    
    // Filter by admin's cities (for sub-admin always, for super-admin when city is selected)
    let riderCityFilter = {};
    if (req.adminCities && req.adminCities.length > 0) {
      riderCityFilter = { 'rider.city': { $in: req.adminCities.map(id => new mongoose.Types.ObjectId(id)) } };
    }

    // Group balances rider-wise
    const aggregatePipeline = [
      { $match: baseQuery },

      // Group balances by rider
      {
        $group: {
          _id: "$riderId",
          totalBalance: { $sum: "$amount" },
          balances: {
            $push: {
              _id: "$_id",
              amount: "$amount",
              isSubbmitted: "$isSubbmitted",
              isApproved: "$isApproved",
              extraDetails: "$extraDetails",
              createdAt: "$createdAt",
              updatedAt: "$updatedAt",
            },
          },
          latestSubmittedAt: {
            $max: {
              $cond: [{ $eq: ["$isSubbmitted", true] }, "$createdAt", null],
            },
          },
        },
      },

      // Only riders with balance > 0
      { $match: { totalBalance: { $gt: 0 } } },

      // Lookup rider details
      {
        $lookup: {
          from: "riders",
          localField: "_id",
          foreignField: "_id",
          as: "rider",
        },
      },
      { $unwind: "$rider" },
      
      // Filter by rider's city for sub-admins
      ...(Object.keys(riderCityFilter).length > 0 ? [{ $match: riderCityFilter }] : []),

      // Sort: latest submitted first, then by createdAt desc
      {
        $sort: {
          latestSubmittedAt: -1,
          "balances.createdAt": -1,
        },
      },
    ];

    // Apply pagination manually
    const pageNum = parseInt(page) || 1;
    const limitNum = parseInt(limit) || 10;
    const skip = (pageNum - 1) * limitNum;

    // Add pagination stages to the aggregation pipeline
    aggregatePipeline.push(
      { $skip: skip },
      { $limit: limitNum }
    );

    // Execute aggregation
    const docs = await models.riderBalance.aggregate(aggregatePipeline);

    // Get total count for pagination info (must match the main pipeline filters)
    const countPipeline = [
      { $match: baseQuery },
      {
        $group: {
          _id: "$riderId",
          totalBalance: { $sum: "$amount" },
        },
      },
      { $match: { totalBalance: { $gt: 0 } } },
      // Lookup rider details for city filtering
      {
        $lookup: {
          from: "riders",
          localField: "_id",
          foreignField: "_id",
          as: "rider",
        },
      },
      { $unwind: "$rider" },
      // Apply city filter if needed
      ...(Object.keys(riderCityFilter).length > 0 ? [{ $match: riderCityFilter }] : []),
      { $count: "total" }
    ];

    const countResult = await models.riderBalance.aggregate(countPipeline);
    const totalDocs = countResult.length > 0 ? countResult[0].total : 0;
    const totalPages = Math.ceil(totalDocs / limitNum);

    const paginatedResult = {
      docs,
      totalDocs,
      limit: limitNum,
      page: pageNum,
      totalPages,
      hasNextPage: pageNum < totalPages,
      hasPrevPage: pageNum > 1,
    };

    return response.success(
      "Pending balance requests fetched successfully",
      paginatedResult,
      res
    );
  } catch (err) {
    console.error("Error in getPendingBalanceRequests:", err);
    return response.error(err.message || "Failed to fetch pending balances", res);
  }
};


exports.approvePendingBalanceRequest = async (req, res) => {
  try {
    const { riderId } = req.body;

    const riderPendingBalance = await models.riderBalance
      .find({ riderId, isSubbmitted: true, isApproved: false })
      .sort({ createdAt: -1 });
    if (riderPendingBalance.length === 0) {
      return response.error("No pending balance found for approval", res);
    }

    const submitingAmount = riderPendingBalance.reduce(
      (sum, record) => sum + record.amount,
      0
    );

    const admin = await models.admins.findOne();
    if (!admin) {
      return response.error("Admin not found", res);
    }

    // Create transaction for rider-to-admin payment
    const transaction = await models.transactions.create({
      fromUserId: riderId,
      fromUserType: "rider",
      toUserId: admin._id,
      toUserType: "admin",
      amount: submitingAmount,
      extraDetails: {
        description: `Approval of submitted balances totaling ${submitingAmount}`,
      },
    });

    // Mark all pending balances as approved
    await models.riderBalance.updateMany(
      { riderId, isSubbmitted: true, isApproved: false },
      { $set: { isApproved: true } }
    );

    // Get rider details for notification
    const rider = await models.riders.findById(riderId).select("name mobile");
    
    // Send notification to rider
    try {
      // Create notification in database
      await models.notifications.create({
        title: "Balance Approved",
        description: `Your submitted balance of ₹${submitingAmount} has been approved by admin.`,
        userId: riderId,
        userType: "rider", // Riders have their own userType
        notificationType: "order",
      });

      // Send real-time socket notification
      sendMessageToUser({
        userId: String(riderId),
        userType: "rider",
        message: {
          userId: String(riderId),
          type: "balance_approved",
          data: {
            amount: submitingAmount,
            riderName: rider?.name || "Rider",
          },
          content: `Your submitted balance of ₹${submitingAmount} has been approved.`,
        },
      });
    } catch (notificationError) {
      console.error("Failed to send notification to rider:", notificationError);
      // Don't fail the approval if notification fails
    }

    return response.success(
      "Transaction approved successfully",
      { transaction },
      res
    );
  } catch (err) {
    console.error("Error in approveTransaction:", err);
    return response.error(err.message || "Failed to approve transaction", res);
  }
};

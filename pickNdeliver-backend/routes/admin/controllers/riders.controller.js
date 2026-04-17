const response = require('../../../utils/response');
const models = require('../../../models/z-index');
const { sendMessageToUser } = require('../../../core/socket');

exports.saveRider = async (req, res) => {
    try {
        let object = req.body;
        if (object._id == null || object._id == "") {
            // Create new rider
            let existingRider = await models.riders.findOne({ 
                $or: [{ mobile: object.mobile }, { emailId: object.emailId }] 
            });
            if (existingRider) {
                return response.success("Rider with this mobile number or email already exists", null, res);
            }
            
            if (req.files) {
                const fileFields = [
                    'image', 'rcBookImage', 'aadharCardFrontImage', 'aadharCardBackImage',
                    'licenceImage', 'panCardImage', 'rcBackImage', 'vehicleImage'
                ];

                fileFields.forEach(field => {
                    if (req.files[field] && req.files[field][0]) {
                        object[field] = req.files[field][0].path.split('\\').join('/');
                    }
                });
            }

            // If admin is not superAdmin and no city provided, assign admin's first city
            if (req.adminRole !== 'superAdmin' && !object.city && req.adminCities && req.adminCities.length > 0) {
                object.city = req.adminCities[0];
            }

            let newRider = new models.riders(object);
            await newRider.save();
            
            // Send welcome notification to new rider
            try {
              await models.notifications.create({
                title: "Welcome to PickNDeliver",
                description: `Your rider account has been created successfully. Welcome to PickNDeliver!`,
                userId: newRider._id,
                userType: "rider",
                notificationType: "order",
              });

              // Send real-time socket notification
              sendMessageToUser({
                userId: String(newRider._id),
                userType: "rider",
                message: {
                  userId: String(newRider._id),
                  type: "rider_created",
                  data: {
                    riderName: newRider.name || "Rider",
                  },
                  content: "Your rider account has been created successfully. Welcome to PickNDeliver!",
                },
              });
            } catch (notificationError) {
              console.error("Failed to send notification to new rider:", notificationError);
              // Don't fail rider creation if notification fails
            }
            
            return response.success("Rider saved successfully", true, res);
        } else {
            // Update existing rider
            let existingRider = await models.riders.findOne({ _id: object._id });
            if (!existingRider) {
                return response.success("Rider not found", null, res);
            }
            
            // Check if mobile or email is being used by another rider
            let duplicateRider = await models.riders.findOne({ 
                _id: { $ne: object._id },
                $or: [{ mobile: object.mobile }, { emailId: object.emailId }] 
            });
            if (duplicateRider) {
                return response.success("Mobile number or email already exists for another rider", null, res);
            }
            
            if (req.files) {
                const fileFields = [
                    'image', 'rcBookImage', 'aadharCardFrontImage', 'aadharCardBackImage',
                    'licenceImage', 'panCardImage', 'rcBackImage', 'vehicleImage'
                ];

                fileFields.forEach(field => {
                    if (req.files[field] && req.files[field][0]) {
                        object[field] = req.files[field][0].path.split('\\').join('/');
                    }
                });
            }
            
            await models.riders.findOneAndUpdate({ _id: object._id }, object, {new: true});
            return response.success("Rider updated successfully", true, res);
        }
    } catch (err) {
        return response.error(err, res);
    }
}

exports.getRiders = async (req, res) => {
    try {
        const { page, limit, search } = req.body;
        
        let query = { isDeleted: { $ne: true } };
        
        // Filter by admin's cities (for sub-admin always, for super-admin when city is selected)
        if (req.adminCities && req.adminCities.length > 0) {
            query.city = { $in: req.adminCities };
        }
        
        if (search) {
            query.$or = [
                { name: { $regex: search, $options: 'i' } },
                { mobile: { $regex: search, $options: 'i' } },
                { emailId: { $regex: search, $options: 'i' } }
            ];
        }
        
        let riders = await models.riders.paginate(query, { 
            page, 
            limit, 
            sort: { _id: -1 }, 
            populate: [
                { path: 'vehicleType', model: models.vehicleTypes, select: 'name' },
                { path: 'city', select: 'name state country' }
            ]
        });
        return response.success("Riders fetched successfully", riders, res);
    } catch (err) {
        return response.error(err, res);
    }
}

exports.getRidersList = async (req, res) => {
    try {
        let query = { isDeleted: { $ne: true } };
        
        // Filter by admin's cities (for sub-admin always, for super-admin when city is selected)
        if (req.adminCities && req.adminCities.length > 0) {
            query.city = { $in: req.adminCities };
        }
        
        let riders = await models.riders.find(query).sort({ name: 1 }).select('name mobile image isActive city').populate('city', 'name');
        return response.success("Riders list fetched successfully", riders, res);
    } catch (err) {
        return response.error(err, res);
    }   
}

exports.getAvailableRiders = async (req, res) => {
    try {
        const { page, limit, search } = req.body;
        
        let query = { isAvailable: true, isDeleted: { $ne: true } };
        
        // Filter by admin's cities (for sub-admin always, for super-admin when city is selected)
        if (req.adminCities && req.adminCities.length > 0) {
            query.city = { $in: req.adminCities };
        }
        
        if (search) {
            query.$or = [
                { name: { $regex: search, $options: 'i' } },
                { mobile: { $regex: search, $options: 'i' } },
                { emailId: { $regex: search, $options: 'i' } }
            ];
        }
        
        let riders = await models.riders.paginate(query, { 
            page, 
            limit, 
            sort: { _id: -1 }, 
            populate: [
                { path: 'vehicleType', model: models.vehicleTypes, select: 'name' },
                { path: 'city', select: 'name state country' }
            ]
        });
        return response.success("Riders fetched successfully", riders, res);
    } catch (err) {
        return response.error(err, res);
    }
}

exports.getRiderById = async (req, res) => {
    try {
        let query = { _id: req.body._id };
        
        // Filter by admin's cities (for sub-admin always, for super-admin when city is selected)
        if (req.adminCities && req.adminCities.length > 0) {
            query.city = { $in: req.adminCities };
        }
        
        let rider = await models.riders.findOne(query).populate('city', 'name state country');
        
        if (!rider) {
            return response.success("Rider not found or access denied", null, res);
        }
        return response.success("Rider fetched successfully", rider, res);
    } catch (err) {
        return response.error(err, res);
    }
}

exports.deleteRider = async (req, res) => {
    try {
        const { _id } = req.body;
        
        let query = { _id };
        // Filter by admin's cities (for sub-admin always, for super-admin when city is selected)
        if (req.adminCities && req.adminCities.length > 0) {
            query.city = { $in: req.adminCities };
        }
        
        // Check if admin has access to this rider
        const rider = await models.riders.findOne(query);
        if (!rider) {
            return response.success("Rider not found or access denied", null, res);
        }
        
        let hasOrders = await models.orders.countDocuments({ rider: _id });
        if (hasOrders > 0) {
            return response.success("Cannot delete! Rider has orders!", null, res);
        } else {
            await models.riders.findOneAndDelete({ _id: _id });
            return response.success("Rider deleted successfully!", true, res);
        }
    } catch (err) {
        return response.error(err, res);
    }
}

exports.getRiderCODStats = async (req, res) => {
    try {
        let stats = await models.transactions();
        return response.success("Rider COD stats fetched successfully", stats, res);
    } catch (err) {
        return response.error(err, res);
    }
}

exports.updateRiderStatus = async (req, res) => {
    try {
        const { _id, isActive, isVerified, isDuty } = req.body;
        
        if (!_id) {
            return response.success("Rider ID is required", null, res);
        }

        const updateData = {};
        if (isActive !== undefined) updateData.isActive = isActive;
        if (isVerified !== undefined) updateData.isVerified = isVerified;
        if (isDuty !== undefined) updateData.isDuty = isDuty;

        if (Object.keys(updateData).length === 0) {
            return response.success("No status fields provided to update", null, res);
        }

        const updatedRider = await models.riders.findByIdAndUpdate(
            _id,
            { $set: updateData },
            { new: true }
        );

        if (!updatedRider) {
            return response.success("Rider not found", null, res);
        }

        return response.success("Rider status updated successfully", updatedRider, res);
    } catch (err) {
        return response.error(err, res);
    }
}

exports.getRiderEarnings = async (req, res) => {
    try {
        const { page = 1, limit = 10, search = "", riderId } = req.body;
        const mongoose = require('mongoose');

        // Build base query for riders
        let riderMatchQuery = { isDeleted: false };
        
        // Filter by admin's cities (for sub-admin always, for super-admin when city is selected)
        if (req.adminCities && req.adminCities.length > 0) {
            riderMatchQuery.city = { $in: req.adminCities.map(id => new mongoose.Types.ObjectId(id)) };
        }
        
        if (riderId) {
            riderMatchQuery._id = new mongoose.Types.ObjectId(riderId);
        }

        if (search) {
            riderMatchQuery.$or = [
                { name: { $regex: search, $options: 'i' } },
                { mobile: { $regex: search, $options: 'i' } },
                { emailId: { $regex: search, $options: 'i' } }
            ];
        }

        // Start with all riders, then lookup their riderBalance records
        const aggregatePipeline = [
            // Start from riders collection
            { $match: riderMatchQuery },
            
            // Lookup riderBalance records for this rider
            {
                $lookup: {
                    from: 'riderbalances',
                    let: { riderId: '$_id' },
                    pipeline: [
                        {
                            $match: {
                                $expr: {
                                    $eq: ['$riderId', '$$riderId']
                                }
                            }
                        }
                    ],
                    as: 'balanceRecords'
                }
            },
            
            // Calculate earnings from riderBalance
            {
                $addFields: {
                    totalEarnings: {
                        $ifNull: [
                            { $sum: '$balanceRecords.amount' },
                            0
                        ]
                    },
                    transactionCount: {
                        $size: '$balanceRecords'
                    },
                    latestTransactionDate: {
                        $ifNull: [
                            { $max: '$balanceRecords.createdAt' },
                            null
                        ]
                    },
                    submittedBalance: {
                        $ifNull: [
                            {
                                $sum: {
                                    $map: {
                                        input: {
                                            $filter: {
                                                input: '$balanceRecords',
                                                as: 'record',
                                                cond: {
                                                    $and: [
                                                        { $eq: ['$$record.isSubbmitted', true] },
                                                        { $eq: ['$$record.isApproved', false] }
                                                    ]
                                                }
                                            }
                                        },
                                        as: 'submitted',
                                        in: '$$submitted.amount'
                                    }
                                }
                            },
                            0
                        ]
                    },
                    approvedBalance: {
                        $ifNull: [
                            {
                                $sum: {
                                    $map: {
                                        input: {
                                            $filter: {
                                                input: '$balanceRecords',
                                                as: 'record',
                                                cond: { $eq: ['$$record.isApproved', true] }
                                            }
                                        },
                                        as: 'approved',
                                        in: '$$approved.amount'
                                    }
                                }
                            },
                            0
                        ]
                    },
                    pendingBalance: {
                        $ifNull: [
                            {
                                $sum: {
                                    $map: {
                                        input: {
                                            $filter: {
                                                input: '$balanceRecords',
                                                as: 'record',
                                                cond: {
                                                    $and: [
                                                        { $eq: ['$$record.isSubbmitted', false] },
                                                        { $eq: ['$$record.isApproved', false] }
                                                    ]
                                                }
                                            }
                                        },
                                        as: 'pending',
                                        in: '$$pending.amount'
                                    }
                                }
                            },
                            0
                        ]
                    }
                }
            },
            
            // Project final structure
            {
                $project: {
                    riderId: '$_id',
                    riderName: '$name',
                    riderMobile: '$mobile',
                    riderEmail: '$emailId',
                    riderImage: '$image',
                    totalEarnings: 1,
                    transactionCount: 1,
                    latestTransactionDate: 1,
                    submittedBalance: 1,
                    approvedBalance: 1,
                    pendingBalance: 1
                }
            },
            
            // Sort by total earnings descending
            { $sort: { totalEarnings: -1 } }
        ];

        // Get total count (before pagination)
        const countPipeline = [
            { $match: riderMatchQuery },
            { $count: 'total' }
        ];
        const countResult = await models.riders.aggregate(countPipeline);
        const totalDocs = countResult.length > 0 ? countResult[0].total : 0;
        const totalPages = Math.ceil(totalDocs / limit);
        const skip = (page - 1) * limit;

        // Add pagination
        aggregatePipeline.push(
            { $skip: skip },
            { $limit: parseInt(limit) }
        );

        const docs = await models.riders.aggregate(aggregatePipeline);

        const result = {
            docs,
            totalDocs,
            limit: parseInt(limit),
            page: parseInt(page),
            totalPages,
            hasNextPage: page < totalPages,
            hasPrevPage: page > 1
        };

        return response.success("Rider earnings fetched successfully", result, res);
    } catch (err) {
        console.error("Error in getRiderEarnings:", err);
        return response.error(err.message || "Failed to fetch rider earnings", res);
    }
}

exports.getRiderBalanceTransactions = async (req, res) => {
    try {
        const { riderId, page = 1, limit = 20 } = req.body;
        const mongoose = require('mongoose');

        if (!riderId) {
            return response.success("Rider ID is required", null, res);
        }

        if (!mongoose.Types.ObjectId.isValid(riderId)) {
            return response.success("Invalid rider ID", null, res);
        }

        const riderObjectId = new mongoose.Types.ObjectId(riderId);

        // Get rider balance records with pagination
        const pageNum = parseInt(page) || 1;
        const limitNum = parseInt(limit) || 20;
        const skip = (pageNum - 1) * limitNum;

        // Fetch rider balance records
        const balanceRecords = await models.riderBalance
            .find({ riderId: riderObjectId })
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limitNum)
            .lean();

        // Get total count
        const totalDocs = await models.riderBalance.countDocuments({ riderId: riderObjectId });
        const totalPages = Math.ceil(totalDocs / limitNum);

        const result = {
            docs: balanceRecords,
            totalDocs,
            limit: limitNum,
            page: pageNum,
            totalPages,
            hasNextPage: pageNum < totalPages,
            hasPrevPage: pageNum > 1
        };

        return response.success("Rider balance transactions fetched successfully", result, res);
    } catch (err) {
        console.error("Error in getRiderBalanceTransactions:", err);
        return response.error(err.message || "Failed to fetch rider balance transactions", res);
    }
}
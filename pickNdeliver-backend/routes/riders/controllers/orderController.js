const response = require("../../../utils/response");
const { encrypt, decrypt } = require("../../../utils/encryptor");
const helpers = require("../../../utils/helpers");
const models = require("../../../models/z-index");
const moment = require('moment');
const { sendMessageToUser } = require("../../../core/socket");
const mongoose = require('mongoose');

exports.getPendingOrders = async (req, res) => {
    try {
        const { page, limit } = req.body;

        // Validate riderId
        if (!req.user?.id || !mongoose.Types.ObjectId.isValid(req.user.id)) {
            console.error('Invalid rider ID:', req.user?.id);
            return response.error("Invalid rider ID", res);
        }
        const riderId = new mongoose.Types.ObjectId(req.user.id);

        // Query for orders
        const query = {
            rider: riderId,
            status: "pending",
            isDeleted: false
        };
        // Calculate pagination
        const pageNum = parseInt(page) || 1;
        const limitNum = parseInt(limit) || 10;
        const skip = (pageNum - 1) * limitNum;

        // Fetch orders with pagination and populate customer
        const orders = await models.orders
            .find(query)
            .populate('customer', 'name mobile')
            .select('orderNo pickupLocation dropLocation paymentMethod fare isPaid status createdAt rider')
            .skip(skip)
            .limit(limitNum)
            .lean();

        const totalDocs = await models.orders.countDocuments(query);

        const result = {
            docs: orders.map(order => ({
                _id: order._id,
                orderNo: order.orderNo,
                customerName: order.customer?.name || '',
                customerMobileNo: order.customer?.mobile || '',
                pickupLocation: order.pickupLocation,
                dropLocation: order.dropLocation,
                fare: order?.fare || {},
                paymentMethod: order.paymentMethod,
                isPaid: order.isPaid,
                status: order.status,
                createdAt: order.createdAt,
                rider: order.rider
            })),
            totalDocs,
            limit: limitNum,
            page: pageNum,
            totalPages: Math.ceil(totalDocs / limitNum),
            hasPrevPage: pageNum > 1,
            hasNextPage: pageNum < Math.ceil(totalDocs / limitNum),
            prevPage: pageNum > 1 ? pageNum - 1 : null,
            nextPage: pageNum < Math.ceil(totalDocs / limitNum) ? pageNum + 1 : null
        };

        if (result.docs.length === 0) {
            return response.success("No pending orders found", [], res);
        }
        return response.success("Pending orders found", result, res);
    } catch (err) {
        console.error('Error in getPendingOrders:', err);
        return response.error(err.message || "Failed to retrieve pending orders", res);
    }
};

exports.acceptOrRejectOrders = async (req, res) => {
    try {
        const { orderId, status } = req.body;
        const riderId = new mongoose.Types.ObjectId(req.user.id);
        const riderName = req.user.name;
        const orderDetails = await models.orders.findOne({
            _id: new mongoose.Types.ObjectId(orderId),
        }).lean();

        if (!orderDetails) {
            return response.success("Order not found or already accepted by another rider", 0, res);
        }
        if (status === 'accepted') {
            let order = await models.orders.findByIdAndUpdate(
                { _id: new mongoose.Types.ObjectId(orderId) },
                { $set: { 'status': "assigned", "rider": new mongoose.Types.ObjectId(riderId) } },
                { new: true }
            ).populate('assignedBy', 'name emailId');
            
            if (!order) {
                return response.success("Something went wrong", 0, res);
            }
            
            let ordertrackingDetails = await models.orderTrackings.create({
                orderId: new mongoose.Types.ObjectId(orderId),
                user: {
                    id: riderId,
                    name: riderName,
                    type: "rider"
                },
                status: status,
                notes: `orderNo ${order.orderNo} has been ${status} by ${riderName}`
            });
            
            // Add tracking to order
            order.orderTracking.push(ordertrackingDetails._id);
            await order.save();
            
            await models.riders.findByIdAndUpdate(riderId, { $set: { isAvailable: false } }, { new: true });
            
            // Send notification to the specific admin who assigned the order
            if (order.assignedBy && order.assignedBy._id) {
                sendMessageToUser({
                    userId: String(order.assignedBy._id),
                    userType: 'admin',
                    message: {
                        type: 'accept_order',
                        title: 'Order Accepted',
                        content: `Order No. ${order.orderNo} has been accepted by ${riderName}`,
                        data: {
                            orderId: order._id,
                            orderNo: order.orderNo,
                            riderId: String(riderId),
                            riderName: riderName
                        }
                    }
                });

                // Also create a database notification for the admin
                try {
                    await models.notifications.create({
                        title: "Order Accepted by Rider",
                        description: `Order #${order.orderNo} has been accepted by ${riderName}`,
                        userId: order.assignedBy._id,
                        userType: "admin",
                        notificationType: "order",
                    });
                } catch (notificationError) {
                    console.error("Failed to create notification for admin:", notificationError);
                }
            } else {
                // Fallback: if no assignedBy, send to all admins (for backward compatibility)
                sendMessageToUser({
                    userType: 'admin',
                    message: {
                        type: 'accept_order',
                        content: `Order No. ${order.orderNo} has been accepted by ${riderName}`
                    }
                });
            }

            // Send notification to customer
            sendMessageToUser({
                userId: String(orderDetails.customer),
                userType: 'customer',
                message: {
                    type: 'accept_order',
                    content: `Order No. ${order.orderNo} has been accepted by ${riderName}`
                }
            });

            return response.success(`Order No. ${order?.orderNo} has been ${status}`, 1, res);
        } else {
            let order = await models.orders.findOne({ _id: new mongoose.Types.ObjectId(orderId) });
            if (!order) {
                return response.success("Something went wrong", 0, res);
            }
            await models.orders.findByIdAndUpdate(
                { _id: new mongoose.Types.ObjectId(orderId) },
                { $set: { "rider": null } },
                { new: true }
            );

            let ordertrackingDetails = await models.orderTracking.create({
                orderId: new mongoose.Types.ObjectId(orderId),
                user: {
                    id: riderId,
                    name: riderName,
                    type: "rider"
                },
                status: status,
                notes: `orderNo ${order.orderNo} has been ${status} by ${riderName}`
            });
            sendMessageToUser({
                userType: 'admin',
                message: {
                    type: 'reject_order',
                    content: `Order No. ${order.orderNo} has been rejected by ${riderName}`
                }
            });
            return response.success(`Order No. ${order?.orderNo} has been ${status}`, 1, res);
        }
    } catch (err) {
        return response.error(err, res);
    }
};

exports.getOrders = async (req, res) => {
    try {
        const { status, page, limit, dateFrom, dateTo } = req.body;

        // Validate status
        if (!status || !['assigned', 'picked', 'running', 'delivered', 'returned'].includes(status)) {
            return response.success("Please provide valid status", [], res);
        }

        // Validate riderId
        if (!req.user?.id || !mongoose.Types.ObjectId.isValid(req.user.id)) {
            console.error('Invalid rider ID:', req.user?.id);
            return response.error("Invalid rider ID", res);
        }
        const riderId = new mongoose.Types.ObjectId(req.user.id);

        // Build query
        let query = {
            rider: riderId,
            status: status === 'assigned' ? { $in: ['assigned', 'reassigned'] } : status
        };

        // Add date range filter if provided
        if (dateFrom || dateTo) {
            query.createdAt = {};
            if (dateFrom) {
                query.createdAt.$gte = moment(dateFrom).startOf('day').toDate();
            }
            if (dateTo) {
                query.createdAt.$lte = moment(dateTo).endOf('day').toDate();
            }
        }

        // Calculate pagination
        const pageNum = parseInt(page) || 1;
        const limitNum = parseInt(limit) || 10;
        const skip = (pageNum - 1) * limitNum;

        // Fetch orders with pagination and populate customer
        const orders = await models.orders
            .find(query)
            .populate({
                path: 'customer',
                select: 'name mobile'
            })
            .select('pickupLocation dropLocation paymentMethod fare isPaid status  orderNo createdAt')
            .skip(skip)
            .limit(limitNum)
            .lean();

        // Count total documents
        const totalDocs = await models.orders.countDocuments(query);

        // Format orders to match original output
        const formattedOrders = orders.map(order => ({
            _id: order._id,
            orderNo: order?.orderNo || "",
            customerName: order.customer?.name || '',
            customerMobileNo: order.customer?.mobile || '',
            pickupLocation: order.pickupLocation,
            dropLocation: order.dropLocation,
            fare: order?.fare || {},
            paymentMethod: order.paymentMethod,
            isPaid: order.isPaid,
            status: order.status,
            createdAt: order.createdAt
        }));

        // Build pagination result
        const result = {
            docs: formattedOrders,
            totalDocs,
            limit: limitNum,
            page: pageNum,
            totalPages: Math.ceil(totalDocs / limitNum),
            hasPrevPage: pageNum > 1,
            hasNextPage: pageNum < Math.ceil(totalDocs / limitNum),
            prevPage: pageNum > 1 ? pageNum - 1 : null,
            nextPage: pageNum < Math.ceil(totalDocs / limitNum) ? pageNum + 1 : null
        };

        if (result.docs.length === 0) {
            return response.success("No orders found", [], res);
        }

        return response.success("Orders found", result, res);
    } catch (err) {
        console.error('Error in getOrders:', err);
        return response.error(err.message || "Failed to retrieve orders", res);
    }
};

exports.pickedOrders = async (req, res) => {
    try {
        const { orderId } = req.body;
        const riderId = new mongoose.Types.ObjectId(req.user.id);
        const riderName = req.user.name;

        let order = await models.orders.findOne({
            _id: new mongoose.Types.ObjectId(orderId),
            status: { $in: ["assigned", "reassigned"] }
        });
        if (!order) {
            return response.success("order not found!", 0, res);
        }
        await models.orders.findByIdAndUpdate(
            { _id: new mongoose.Types.ObjectId(orderId) },
            { $set: { 'status': "running" } },
            { new: true }
        );
        let ordertrackingDetails = await models.orderTracking.create({
            orderId: new mongoose.Types.ObjectId(orderId),
            user: {
                id: riderId,
                name: riderName,
                type: "rider"
            },
            status: "picked",
            notes: `Order ${order.orderNo} has been picked and start to deliver by ${riderName}`
        });


        sendMessageToUser({
            userId: String(order.customer),
            userType: 'customer',
            message: {
                type: 'picked_order',
                content: `Order ${order.orderNo} has been picked and start to deliver by ${riderName}`
            }
        });



        return response.success(`Order No. ${order?.orderNo} has been picked`, 1, res);
    } catch (err) {
        return response.error(err, res);
    }
};

exports.deliverOrders = async (req, res) => {
    try {
        const { orderId, dropLocationId } = req.body;
        const riderId = new mongoose.Types.ObjectId(req.user.id);
        const riderName = req.user.name;

        // Validate inputs
        if (!orderId || !dropLocationId) {
            return response.error("orderId and dropLocationId are required", res);
        }

        // Find the order
        const order = await models.orders.findOne({
            _id: new mongoose.Types.ObjectId(orderId),
            rider: riderId,
            status: "running"
        });

        if (!order) {
            return response.success("Order not found or not in running status", 0, res);
        }

        // Check if dropLocationId exists in the order's dropLocation array
        const dropLocation = order.dropLocation.find(loc => loc?._id?.toString() === dropLocationId?.toString());
        if (!dropLocation) {
            return response.success("Drop location not found in order", 0, res);
        }

        // Update the specific dropLocation
        dropLocation.isDelivered = true;
        dropLocation.deliveryTime = new Date();

        // Check if all drop locations are delivered
        const allDelivered = order.dropLocation.every(loc => loc.isDelivered);

        // Update order status if all drop locations are delivered
        const updateData = {
            dropLocation: order.dropLocation
        };
        if (allDelivered) {
            updateData.status = "delivered";
            await models.riders.findByIdAndUpdate(riderId, { $set: { isAvailable: true } }, { new: true });
        }

        // Save the updated order
        const updatedOrder = await models.orders.findByIdAndUpdate(
            orderId,
            { $set: updateData },
            { new: true, runValidators: true }
        );

        if (!updatedOrder) {
            return response.success("Failed to update order", 0, res);
        }

        // Create order tracking entry
        const orderTrackingDetails = await models.orderTracking.create({
            orderId: new mongoose.Types.ObjectId(orderId),
            user: {
                id: riderId,
                name: riderName,
                type: "rider"
            },
            status: "delivered",
            notes: `Drop location ${dropLocation?.productDetails[0]?.name} for orderNo ${order.orderNo} has been delivered by ${riderName}`
        });

        // Notify admin via Socket.IO
        sendMessageToUser({
            userType: 'admin',
            message: {
                type: 'delivered_order',
                content: `Drop location  ${dropLocation?.productDetails[0]?.name} for orderNo ${order.orderNo} has been delivered by ${riderName}${allDelivered ? ' (Order fully delivered)' : ''}`
            }
        });

        // Optionally notify customer
        if (order.customer) {
            sendMessageToUser({
                userId: order.customer.toString(),
                userType: 'customer',
                message: {
                    type: 'delivered_order',
                    content: `Your orderNo ${order.orderNo} has been delivered to drop location ${dropLocation?.productDetails[0]?.name}`
                }
            });
        }
        // await fcmNotification.sendNotification(req.body.fcmToken, ['notification', 'hello everyone!!!', { noti: 'hello' }]);
        return response.success(
            `Drop location ${dropLocationId} for orderNo ${order.orderNo} has been delivered${allDelivered ? ' (Order fully delivered)' : ''}`,
            updatedOrder,
            res
        );
    } catch (err) {
        console.error('Error in deliverOrders:', err);
        return response.error(err.message || "Failed to deliver order", res);
    }
};


exports.getTodaysOrders = async (req, res) => {
    try {
        // Validate riderId
        if (!req.user?.id || !mongoose.Types.ObjectId.isValid(req.user.id)) {
            console.error('Invalid rider ID:', req.user?.id);
            return response.success("Invalid rider ID", 0, res);
        }
        const riderId = new mongoose.Types.ObjectId(req.user.id);

        // Get today's date range
        const today = moment().startOf('day').toDate();
        const endOfDay = moment().endOf('day').toDate();

        // Build query for orders
        const query = {
            rider: riderId,
            createdAt: { $gte: today, $lte: endOfDay },
            status: { $in: ['assigned', 'delivered', 'running'] }
        };

        // Aggregate counts for each status
        const orderCounts = await models.orders.aggregate([
            { $match: query },
            {
                $group: {
                    _id: '$status',
                    count: { $sum: 1 }
                }
            }
        ]);

        // Format result
        const result = {
            assigned: 0,
            delivered: 0,
            running: 0
        };

        // Populate counts from aggregation
        orderCounts.forEach(item => {
            if (item._id === 'assigned') result.assigned = item.count;
            else if (item._id === 'delivered') result.delivered = item.count;
            else if (item._id === 'running') result.running = item.count;
        });

        // Check if all counts are zero
        if (result.assigned === 0 && result.delivered === 0 && result.running === 0) {
            return response.success("No orders found for today", 0, res);
        }

        return response.success("Today's order counts found", result, res);
    } catch (err) {
        console.error('Error in getTodaysOrders:', err);
        return response.error(err.message || "Failed to retrieve today's orders", res);
    }
};


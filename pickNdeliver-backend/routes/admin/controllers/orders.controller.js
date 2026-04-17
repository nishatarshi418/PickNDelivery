const response = require('../../../utils/response');
const models = require('../../../models/z-index');
const { sendMessageToUser } = require('../../../core/socket');
const mongoose = require('mongoose');

// Helper to get customer IDs for city-based filtering (needed because orders link to customers, not cities)
const getCustomerIdsForCityFilter = async (adminCities) => {
    if (!adminCities || adminCities.length === 0) return null; // No filter needed (show all)
    const customers = await models.customers.find({ 
        city: { $in: adminCities },
        isDeleted: { $ne: true }
    }).select('_id').lean();
    return customers.map(c => c._id);
};

exports.createOrder = async (req, res) => {
    try {
        const { customer, rider, vehicleType, category, pickupLocation, dropLocation, fare, paymentMethod, extraDetails } = req.body;
        let customerData = await models.customers.findById(customer);
        let riderData = await models.riders.findById(rider);
        let object = { customer, rider, vehicleType, category, pickupLocation, dropLocation, fare, paymentMethod, extraDetails, customerName: customerData?.name, riderName: riderData?.name };
        object.details = {};
        if (customerData != null) {
            object.details.customerName = customerData.name;
            object.details.customerMobile = customerData.mobile;
        }

        if (riderData != null) {
            object.details.riderName = riderData.name;
            object.details.riderMobile = riderData.mobile;
        }

        let orders = await models.orders.create(object);

        // Send notification to customer about order creation
        try {
            await models.notifications.create({
                title: "New Order Created",
                description: `A new order #${orders.orderNo || orders._id} has been created for you by admin.`,
                userId: customer,
                userType: "customer",
                notificationType: "order",
            });
        } catch (notificationError) {
            console.error("Failed to create order notification for customer:", notificationError);
        }

        // Send notification to rider if assigned
        if (rider && riderData) {
            try {
                await models.notifications.create({
                    title: "Order Assigned",
                    description: `A new order #${orders.orderNo || orders._id} has been assigned to you by admin.`,
                    userId: rider,
                    userType: "rider",
                    notificationType: "order",
                });
            } catch (notificationError) {
                console.error("Failed to create order notification for rider:", notificationError);
            }
        }

        return response.success("Order created successfully", orders, res);
    } catch (err) {
        return response.error(err, res);
    }
}

exports.deleteOrder = async (req, res) => {
    try {
        const { _id } = req.body;
        
        // Check if admin has access to this order (based on customer's city)
        if (req.adminCities && req.adminCities.length > 0) {
            const allowedCustomerIds = await getCustomerIdsForCityFilter(req.adminCities);
            const order = await models.orders.findById(_id);
            if (!order || !allowedCustomerIds || !allowedCustomerIds.some(id => id.toString() === order.customer?.toString())) {
                return response.success("Order not found or access denied", null, res);
            }
        }
        
        await models.orders.findByIdAndUpdate(_id, { isDeleted: true }, { new: true });
        return response.success("Order deleted successfully", true, res);
    } catch (err) {
        return response.error(err, res);
    }
}

exports.getOrders = async (req, res) => {
    try {
        const { page, limit, search, customer, rider, status } = req.body;
        
        let query = { isDeleted: false };

        // Filter by admin's cities (via customer's city)
        // For sub-admin: always filter by assigned cities
        // For super-admin: filter only if a city is selected
        if (req.adminCities && req.adminCities.length > 0) {
            const allowedCustomerIds = await getCustomerIdsForCityFilter(req.adminCities);
            if (!allowedCustomerIds || allowedCustomerIds.length === 0) {
                return response.success("Orders fetched successfully", {
                    docs: [],
                    totalDocs: 0,
                    limit: parseInt(limit) || 10,
                    page: parseInt(page) || 1,
                    totalPages: 0,
                    hasNextPage: false,
                    hasPrevPage: false
                }, res);
            }
            query.customer = { $in: allowedCustomerIds };
        }

        if (customer) { query.customer = customer; }
        if (rider) { query.rider = rider; }
        if (status) { query.status = status; }
        if (search) {
            let searchRegex = new RegExp(search, 'i');
            query.$or = [
                { 'details.customerName': searchRegex },
                { 'details.riderName': searchRegex },
                { 'details.customerMobile': searchRegex },
                { 'details.riderMobile': searchRegex },
                { 'orderNo': searchRegex },
            ];
        }

        let orders = await models.orders.paginate(query, {
            page, limit, sort: { createdAt: -1 }, populate: [{
                path: 'customer',
                model: models.customers,
                select: 'name mobile image city',
                populate: { path: 'city', select: 'name' }
            }, {
                path: 'rider',
                model: models.riders,
                select: 'name mobile image city',
                populate: { path: 'city', select: 'name' }
            }, {
                path: 'vehicleType',
                model: models.vehicleTypes,
                select: 'name'
            }, {
                path: 'pickupLocation.productDetails.category',
                model: models.categories,
                select: 'name'
            }, {
                path: 'dropLocation.productDetails.category',
                model: models.categories,
                select: 'name'
            }]
        });
        return response.success("Orders fetched successfully", orders, res);
    } catch (err) {
        return response.error(err, res);
    }
}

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

exports.assignOrder = async (req, res) => {
    try {
        const { orderId, riderId } = req.body;
        const adminId = req.token.id; // Get admin ID who is assigning the order
        
        let order = await models.orders.findById(orderId).populate("customer", "name mobile emailId")
            .populate("vehicleType", "name")
            .populate("dropLocation.productDetails.category", "name");
        if (!order) { return response.success("Order not found", null, res); }

        // Update order to store which admin assigned it
        await models.orders.findByIdAndUpdate(
            orderId,
            { 
                assignedBy: adminId,
                status: 'pending' // Set status to pending when assigned
            },
            { new: true }
        );

        sendMessageToUser({
            userId: riderId,
            userType: 'rider',
            type: 'assign_order',
            message: {
                userId: riderId,
                type: 'assign_order',
                data: {
                    order: order,
                },
                content: `Order ${order.orderNo} has been assigned to you.`
            }
        });

        return response.success("Order assigned successfully!", true, res);
    } catch (err) {
        return response.error(err, res);
    }
}

exports.cancelOrder = async (req, res) => {
    try {
        const { orderId } = req.body;
        
        let order = await models.orders.findById(orderId);
        if (!order) { return response.success("Order not found!", null, res); }
        
        // Check if admin has access to this order
        if (req.adminCities && req.adminCities.length > 0) {
            const allowedCustomerIds = await getCustomerIdsForCityFilter(req.adminCities);
            if (!allowedCustomerIds || !allowedCustomerIds.some(id => id.toString() === order.customer?.toString())) {
                return response.success("Access denied to this order", null, res);
            }
        }
        
        await models.orders.findByIdAndUpdate(orderId, { status: "cancelled" }, { new: true });

        // Send notification to customer about order cancellation
        try {
            await models.notifications.create({
                title: "Order Cancelled by Admin",
                description: `Your order #${order.orderNo || order._id} has been cancelled by admin.`,
                userId: order.customer,
                userType: "customer",
                notificationType: "order",
            });

            sendMessageToUser({
                userId: String(order.customer),
                userType: 'customer',
                message: {
                    type: 'cancel_order',
                    content: `Your order #${order.orderNo || order._id} has been cancelled by admin.`
                }
            });

        } catch (notificationError) {
            console.error("Failed to create cancellation notification for customer:", notificationError);
        }

        // Send notification to rider if assigned
        if (order.rider) {
            try {
                await models.notifications.create({
                    title: "Order Cancelled",
                    description: `Order #${order.orderNo || order._id} has been cancelled by admin.`,
                    userId: order.rider,
                    userType: "rider",
                    notificationType: "order",
                });
            } catch (notificationError) {
                console.error("Failed to create cancellation notification for rider:", notificationError);
            }
        }

        return response.success("Order cancelled successfully!", true, res);
    }
    catch (err) {
        return response.error(err, res);
    }
}

exports.completeOrder = async (req, res) => {
    try {
        const { orderId } = req.body;
        let order = await models.orders.findById(orderId);
        if (!order) { return response.success("Order not found!", null, res); }
        await models.orders.findByIdAndUpdate(orderId, { status: "completed" }, { new: true });
        await models.transactions.create({
            userId: order.rider,
            userType: "rider",
            orderId: orderId,
            amount: order.fare.payableAmount,
            transactionType: "credit",
            extraFields: {
                orderStatus: order.status,
                paymentMethod: order.paymentMethod,
                paymentStatus: order.isPaid,
                customerId: order.customer,
                isSettlement: false
            }
        });

        // Send notification to customer about order completion
        try {
            await models.notifications.create({
                title: "Order Completed",
                description: `Your order #${order.orderNo || order._id} has been completed successfully.`,
                userId: order.customer,
                userType: "customer",
                notificationType: "order",
            });
        } catch (notificationError) {
            console.error("Failed to create completion notification for customer:", notificationError);
        }

        // Send notification to rider about order completion
        if (order.rider) {
            try {
                await models.notifications.create({
                    title: "Order Completed",
                    description: `Order #${order.orderNo || order._id} has been marked as completed.`,
                    userId: order.rider,
                    userType: "rider",
                    notificationType: "order",
                });
            } catch (notificationError) {
                console.error("Failed to create completion notification for rider:", notificationError);
            }
        }

        return response.success("Order completed successfully!", true, res);
    } catch (err) {
        return response.error(err, res);
    }
}

exports.updateOrderStatus = async (req, res) => {
    try {
        const { orderId, status } = req.body;
        
        let order = await models.orders.findById(orderId);
        if (!order) { return response.success("Order not found!", null, res); }
        
        // Check if admin has access to this order
        if (req.adminCities && req.adminCities.length > 0) {
            const allowedCustomerIds = await getCustomerIdsForCityFilter(req.adminCities);
            if (!allowedCustomerIds || !allowedCustomerIds.some(id => id.toString() === order.customer?.toString())) {
                return response.success("Access denied to this order", null, res);
            }
        }
        
        await models.orders.findByIdAndUpdate(orderId, { status: status }, { new: true });

        // Generate appropriate notification messages based on status
        const statusMessages = {
            created: "Order has been created",
            pending: "Order is now pending",
            assigned: "Order has been assigned to a rider",
            accepted: "Order has been accepted by rider",
            rejected: "Order has been rejected by rider",
            picked: "Order has been picked up",
            running: "Order is in progress",
            delivered: "Order has been delivered",
            completed: "Order has been completed",
            cancelled: "Order has been cancelled",
            returned: "Order has been returned"
        };

        const notificationTitle = `Order Status Updated`;
        const notificationDescription = `Your order #${order.orderNo || order._id} status: ${statusMessages[status] || status}.`;

        // Send notification to customer about status update
        try {
            await models.notifications.create({
                title: notificationTitle,
                description: notificationDescription,
                userId: order.customer,
                userType: "customer",
                notificationType: "order",
            });
        } catch (notificationError) {
            console.error("Failed to create status update notification for customer:", notificationError);
        }

        // Send notification to rider if assigned and status is relevant to rider
        if (order.rider && ['assigned', 'accepted', 'rejected', 'picked', 'running', 'delivered', 'completed', 'cancelled'].includes(status)) {
            try {
                await models.notifications.create({
                    title: notificationTitle,
                    description: `Order #${order.orderNo || order._id} status: ${statusMessages[status] || status}.`,
                    userId: order.rider,
                    userType: "rider",
                    notificationType: "order",
                });
            } catch (notificationError) {
                console.error("Failed to create status update notification for rider:", notificationError);
            }
        }

        return response.success("Order status updated successfully!", true, res);
    } catch (err) {
        return response.error(err, res);
    }
}
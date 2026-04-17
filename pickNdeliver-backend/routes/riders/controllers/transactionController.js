const mongoose = require('mongoose');
const helpers = require("../../../utils/helpers");
const models = require("../../../models/z-index");
const moment = require('moment');
const response = require("../../../utils/response");

exports.handleOrderDelivery = async (req, res) => {
    try {
        const { orderId ,amount} = req.body;

        // Validate orderId
        if (!orderId || !mongoose.Types.ObjectId.isValid(orderId)) {
            return response.success("Invalid order ID", 0,res);
        }

        // Validate riderId
        if (!req.user?.id || !mongoose.Types.ObjectId.isValid(req.user.id)) {
            console.error('Invalid rider ID:', req.user?.id);
            return response.success("Invalid rider ID", 0,res);
        }
        const riderId = new mongoose.Types.ObjectId(req.user.id);

        // Find order
        const order = await models.orders
            .findOne({ _id: orderId, rider: riderId, status: 'delivered' })
            .populate('customer', 'name mobile');
        
        if (!order) {
            return response.success("Order not found or not delivered", 0,res);
        }

        // Check if payment method is cash and order is not paid
        if (order.paymentMethod !== 'cash' || order.isPaid) {
            return response.success("Order is not a cash payment or already paid", 0,res);
        }

        // Create transaction for customer-to-rider payment
        const transaction = await models.transactions.create({
            fromUserId: order.customer._id,
            fromUserType: 'customer',
            toUserId: riderId,
            toUserType: 'rider',
            amount: amount || 0,
            orderId: order._id,
            extraDetails: { description: `Cash payment for order ${order.orderNo}` }
        });

        // Get today's date for rider balance
        const today = moment().startOf('day').toDate();
        const endOfDay = moment().endOf('day').toDate();

        // Check if rider balance exists for today
        let riderBalance = await models.riderBalance.findOne({
            riderId,
            createdAt: { $gte: today, $lte: endOfDay }
        });

        if (riderBalance) {
            // Update existing balance
            riderBalance.amount += amount || 0;
            await riderBalance.save();
        } else {
            // Create new balance for today
            riderBalance = await models.riderBalance.create({
                riderId,
                amount: amount || 0,
                isSubbmitted: false,
                extraDetails: { description: `Daily balance for ${moment().format('YYYY-MM-DD')}` }
            });
        }

        // Mark order as paid
        order.isPaid = true;
        await order.save();

        return response.success("Payment processed successfully", { transaction, riderBalance }, res);
    } catch (err) {
        console.error('Error in handleOrderDelivery:', err);
        return response.error(err.message || "Failed to process payment", res);
    }
};

exports.getRiderBalance = async (req, res) => {
    try {
        // Validate riderId
        if (!req.user?.id || !mongoose.Types.ObjectId.isValid(req.user.id)) {
            console.error('Invalid rider ID:', req.user?.id);
            return response.success("Invalid rider ID", 0, res);
        }
        const riderId = new mongoose.Types.ObjectId(req.user.id);

        // Get total pending balance (not submitted and not approved) for the rider
        // This includes all balance records regardless of creation date
        const balanceRecords = await models.riderBalance
            .find({ 
                riderId,
                isSubbmitted: false,
                isApproved: false
            })
            .select('amount')
            .lean();

        // Sum all pending balances
        const totalBalance = balanceRecords.reduce((sum, record) => {
            return sum + (parseFloat(record.amount) || 0);
        }, 0);


        return response.success("Rider balance retrieved successfully", totalBalance, res);
    } catch (err) {
        console.error('Error in getRiderBalance:', err);
        return response.error(err.message || "Failed to retrieve rider balance", res);
    }
};

exports.getTransactions = async (req, res) => {
    try {
        const { page, limit, fromDate, toDate } = req.body;

        // Validate riderId
        if (!req.user?.id || !mongoose.Types.ObjectId.isValid(req.user.id)) {
            console.error('Invalid rider ID:', req.user?.id);
            return response.success("Invalid rider ID", 0, res);
        }
        const riderId = new mongoose.Types.ObjectId(req.user.id);

        // Build query
        let query = {
            $or: [
                { fromUserId: riderId, fromUserType: 'rider' },
                { toUserId: riderId, toUserType: 'rider' }
            ]
        };

        // Add date range filter if provided
        if (fromDate || toDate) {
            query.createdAt = {};
            if (fromDate) {
                query.createdAt.$gte = moment(fromDate).startOf('day').toDate();
            }
            if (toDate) {
                query.createdAt.$lte = moment(toDate).endOf('day').toDate();
            }
        }

        // Calculate pagination
        const pageNum = parseInt(page) || 1;
        const limitNum = parseInt(limit) || 10;
        const skip = (pageNum - 1) * limitNum;

        // Fetch transactions
        const transactions = await models.transactions
            .find(query)
            .skip(skip)
            .limit(limitNum)
            .lean();

        // Dynamically populate fromUserId and toUserId based on user type
        for (let tx of transactions) {
            if (tx.fromUserType === 'customer') {
                tx.fromUserId = await models.customers.findOne({ _id: tx.fromUserId }).select('name').lean();
            } else if (tx.fromUserType === 'rider') {
                tx.fromUserId = await models.riders.findOne({ _id: tx.fromUserId }).select('name').lean();
            } else if (tx.fromUserType === 'admin') {
                tx.fromUserId = await models.admins.findOne({ _id: tx.fromUserId }).select('name').lean();
            }

            if (tx.toUserType === 'customer') {
                tx.toUserId = await models.customers.findOne({ _id: tx.toUserId }).select('name').lean();
            } else if (tx.toUserType === 'rider') {
                tx.toUserId = await models.riders.findOne({ _id: tx.toUserId }).select('name').lean();
            } else if (tx.toUserType === 'admin') {
                tx.toUserId = await models.admins.findOne({ _id: tx.toUserId }).select('name').lean();
            }
        }

        const formattedTransactions = transactions.map(tx => ({
            _id: tx._id,
            fromUserName: tx.fromUserId?.name || '',
            fromUserType: tx.fromUserType,
            toUserName: tx.toUserId?.name || '',
            toUserType: tx.toUserType,
            amount: tx.amount,
            orderId: tx.orderId,
            extraDetails: tx.extraDetails,
            createdAt: tx.createdAt
        }));

        const totalDocs = await models.transactions.countDocuments(query);

        const result = {
            docs: formattedTransactions,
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
            return response.success("No transactions found", 0, res);
        }

        return response.success("Transactions found", result, res);
    } catch (err) {
        console.error('Error in getTransactions:', err);
        return response.error(err.message || "Failed to retrieve transactions", res);
    }
};

exports.submitDailyBalance = async (req, res) => {
    try {
        const { date } = req.body;

        // Validate riderId
        if (!req.user?.id || !mongoose.Types.ObjectId.isValid(req.user.id)) {
            console.error('Invalid rider ID:', req.user?.id);
            return response.success("Invalid rider ID", 0,res);
        }
        const riderId = new mongoose.Types.ObjectId(req.user.id);

        // Validate date
        const balanceDate = date ? moment(date).startOf('day').toDate() : moment().startOf('day').toDate();
        const endOfDay = moment(balanceDate).endOf('day').toDate();

        // Find rider balance for the date
        const riderBalance = await models.riderBalance.findOne({
            riderId,
            createdAt: { $gte: balanceDate, $lte: endOfDay },
            isSubbmitted: false
        });

        if (!riderBalance) {
            return response.success("No unsubmitted balance found for the specified date", 0,res);
        }

        // Find an admin to assign the transaction
        const admin = await models.admins.findOne({});
        if (!admin) {
            return response.success("No admin found to submit balance to", 0,res);
        }

        // Create transaction for rider-to-admin payment
        // const transaction = await models.transactions.create({
        //     fromUserId: riderId,
        //     fromUserType: 'rider',
        //     toUserId: admin._id,
        //     toUserType: 'admin',
        //     amount: riderBalance.amount,
        //     extraDetails: { description: `Daily balance submission for ${moment(balanceDate).format('YYYY-MM-DD')}` }
        // });

        // Mark balance as submitted
        riderBalance.isSubbmitted = true;
        await riderBalance.save();

        return response.success("Balance submitted successfully", { riderBalance }, res);
    } catch (err) {
        console.error('Error in submitDailyBalance:', err);
        return response.error(err.message || "Failed to submit balance", res);
    }
};

exports.getAdminList = async (req, res) => {
    try {
        // Fetch all admins
        const admins = await models.admins
            .find({})
            .select('name email')
            .lean();

        if (admins.length === 0) {
            return response.success("No admins found", 0, res);
        }

        return response.success("Admins found", admins, res);
    } catch (err) {
        console.error('Error in getAdminList:', err);
        return response.error(err.message || "Failed to retrieve admin list", res);
    }
};
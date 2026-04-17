const response = require('../../../utils/response');
const models = require('../../../models/z-index');
const moment = require('moment');

// Helper to get customer IDs for city-based filtering (needed because orders link to customers, not cities)
const getCustomerIdsForCityFilter = async (adminCities) => {
    const customers = await models.customers.find({ 
        city: { $in: adminCities },
        isDeleted: { $ne: true }
    }).select('_id').lean();
    return customers.map(c => c._id);
};

exports.getDashboardData = async (req, res) => {
    try {
        const { selectedDate } = req.body;
        
        // Build city filter for riders/customers
        // For sub-admin: always filter by assigned cities
        // For super-admin: filter only if a city is selected (adminCities will have selected city)
        let cityFilter = {};
        if (req.adminCities && req.adminCities.length > 0) {
            cityFilter = { city: { $in: req.adminCities } };
        }
        
        // Build order filter based on customer's city
        let orderCityFilter = {};
        if (req.adminCities && req.adminCities.length > 0) {
            const allowedCustomerIds = await getCustomerIdsForCityFilter(req.adminCities);
            if (allowedCustomerIds.length === 0) {
                orderCityFilter = { customer: null };
            } else {
                orderCityFilter = { customer: { $in: allowedCustomerIds } };
            }
        }
        
        const liveRiders = await models.riders.find({ 
            isActive: true,
            isDeleted: { $ne: true },
            ...cityFilter
        }).sort({ _id: -1 }).select('name image coordinates city');
        let startOf;
        let endOf;
        if (selectedDate != null && selectedDate != "") {
            startOf = moment(selectedDate).startOf('day').toDate();
            endOf = moment(selectedDate).endOf('day').toDate();
        }
        else {
            startOf = moment().startOf('day').toDate();
            endOf = moment().endOf('day').toDate();
        }

        // Total earnings from riderBalance model - Sum of all amounts
        // Need to filter by rider's city if city filter is applied
        let earningsResult;
        if (req.adminCities && req.adminCities.length > 0) {
            // Get rider IDs in selected cities
            const ridersInCities = await models.riders.find({
                city: { $in: req.adminCities },
                isDeleted: { $ne: true }
            }).select('_id').lean();
            const riderIds = ridersInCities.map(r => r._id);
            
            earningsResult = await models.riderBalance.aggregate([
                { $match: { riderId: { $in: riderIds } } },
                {
                    $group: {
                        _id: null,
                        totalEarnings: {
                            $sum: {
                                $cond: [
                                    { $and: [
                                        { $ne: ['$amount', null] },
                                        { $gt: ['$amount', 0] }
                                    ]},
                                    { 
                                        $convert: {
                                            input: '$amount',
                                            to: 'double',
                                            onError: 0,
                                            onNull: 0
                                        }
                                    },
                                    0
                                ]
                            }
                        },
                        recordCount: { $sum: 1 }
                    }
                }
            ]);
        } else {
            // No city filter - get all earnings
            earningsResult = await models.riderBalance.aggregate([
                {
                    $group: {
                        _id: null,
                        totalEarnings: {
                            $sum: {
                                $cond: [
                                    { $and: [
                                        { $ne: ['$amount', null] },
                                        { $gt: ['$amount', 0] }
                                    ]},
                                    { 
                                        $convert: {
                                            input: '$amount',
                                            to: 'double',
                                            onError: 0,
                                            onNull: 0
                                        }
                                    },
                                    0
                                ]
                            }
                        },
                        recordCount: { $sum: 1 }
                    }
                }
            ]);
        }
        
        let earnings = 0;
        let orders = [];
        
        if (earningsResult.length > 0 && earningsResult[0].totalEarnings != null) {
            earnings = parseFloat(earningsResult[0].totalEarnings) || 0;
        }
        
        // Get today's orders count (for today's orders metric) - All orders regardless of status
        orders = await models.orders.find({ 
            createdAt: { $gte: startOf, $lte: endOf },
            isDeleted: false,
            ...orderCityFilter
        }).select('_id').lean();

        const unassignedOrdersCount = await models.orders.countDocuments({
            isDeleted: false,
            status: { $in: ['created', 'pending'] },
            rider: null,
            ...orderCityFilter
        });

        const topUnassignedOrders = await models.orders.find({
            isDeleted: false,
            status: { $in: ['created', 'pending'] },
            rider: null,
            ...orderCityFilter
        }).sort({ createdAt: -1 }).limit(4)
            .select('orderNo status createdAt pickupLocation.address dropLocation.address fare.payableAmount details.customerName details.customerMobile');

        // Additional State Cards - Overall counts (not date filtered)
        // Count all riders where isDeleted is not true (includes false, null, undefined, or missing)
        const totalCustomers = await models.customers.countDocuments({ isDeleted: { $ne: true }, ...cityFilter });
        const totalRiders = await models.riders.countDocuments({ isDeleted: { $ne: true }, ...cityFilter });
        const activeRiders = await models.riders.countDocuments({ 
            isActive: true, 
            isDeleted: { $ne: true },
            ...cityFilter
        });
        const verifiedRiders = await models.riders.countDocuments({ 
            isVerified: true, 
            isDeleted: { $ne: true },
            ...cityFilter
        });
        const totalOrders = await models.orders.countDocuments({ isDeleted: { $ne: true }, ...orderCityFilter });

        // Order status counts (overall)
        const orderStatusCounts = {
            created: await models.orders.countDocuments({ status: 'created', isDeleted: false, ...orderCityFilter }),
            pending: await models.orders.countDocuments({ status: 'pending', isDeleted: false, ...orderCityFilter }),
            assigned: await models.orders.countDocuments({ status: 'assigned', isDeleted: false, ...orderCityFilter }),
            running: await models.orders.countDocuments({ status: 'running', isDeleted: false, ...orderCityFilter }),
            delivered: await models.orders.countDocuments({ status: 'delivered', isDeleted: false, ...orderCityFilter }),
            cancelled: await models.orders.countDocuments({ status: 'cancelled', isDeleted: false, ...orderCityFilter }),
            returned: await models.orders.countDocuments({ status: 'returned', isDeleted: false, ...orderCityFilter }),
        };

        // Today's order status counts
        const todayOrderStatusCounts = {
            created: await models.orders.countDocuments({ createdAt: { $gte: startOf, $lte: endOf }, status: 'created', isDeleted: false, ...orderCityFilter }),
            pending: await models.orders.countDocuments({ createdAt: { $gte: startOf, $lte: endOf }, status: 'pending', isDeleted: false, ...orderCityFilter }),
            assigned: await models.orders.countDocuments({ createdAt: { $gte: startOf, $lte: endOf }, status: 'assigned', isDeleted: false, ...orderCityFilter }),
            running: await models.orders.countDocuments({ createdAt: { $gte: startOf, $lte: endOf }, status: 'running', isDeleted: false, ...orderCityFilter }),
            delivered: await models.orders.countDocuments({ createdAt: { $gte: startOf, $lte: endOf }, status: 'delivered', isDeleted: false, ...orderCityFilter }),
            cancelled: await models.orders.countDocuments({ createdAt: { $gte: startOf, $lte: endOf }, status: 'cancelled', isDeleted: false, ...orderCityFilter }),
            returned: await models.orders.countDocuments({ createdAt: { $gte: startOf, $lte: endOf }, status: 'returned', isDeleted: false, ...orderCityFilter }),
        };

        // Recent Activity - Last 4 orders
        const recentOrders = await models.orders.find({ isDeleted: false, ...orderCityFilter })
            .sort({ createdAt: -1 })
            .limit(4)
            .select('orderNo status createdAt fare.payableAmount details.customerName details.customerMobile details.riderName pickupLocation.address dropLocation')
            .populate('customer', 'name image')
            .populate('rider', 'name image');

        // Recent Activity - Last 4 order tracking updates
        const recentActivity = await models.orderTrackings.find({})
            .sort({ createdAt: -1 })
            .limit(4)
            .select('status orderId user notes createdAt')
            .populate({
                path: 'orderId',
                select: 'orderNo status fare.payableAmount details.customerName'
            });

        // Chart Data - Based on date filter (week, month, year) for Orders & Earnings Chart
        const { dateFilter = 'week', pieFilter = 'week' } = req.body;
        const chartData = {
            labels: [],
            orders: [],
            earnings: []
        };

        if (dateFilter === 'month') {
            // For month filter, show all 12 months of the current year (Jan-Dec)
            const currentYear = moment().year();
            for (let month = 0; month < 12; month++) {
                const date = moment().year(currentYear).month(month);
                const periodStart = date.startOf('month').toDate();
                const periodEnd = date.endOf('month').toDate();
                
                const periodOrders = await models.orders.find({ 
                    createdAt: { $gte: periodStart, $lte: periodEnd },
                    isDeleted: false,
                    ...orderCityFilter 
                }).select('fare');
                
                let periodEarnings = 0;
                for (let order of periodOrders) {
                    periodEarnings += order.fare.payableAmount;
                }

                chartData.labels.push(date.format('MMM'));
                chartData.orders.push(periodOrders.length);
                chartData.earnings.push(periodEarnings);
            }
        } else if (dateFilter === 'year') {
            // For year filter, show multiple years (e.g., last 5 years including current year)
            const currentYear = moment().year();
            const yearsToShow = 5; // Show last 5 years
            
            for (let i = yearsToShow - 1; i >= 0; i--) {
                const year = currentYear - i;
                const date = moment().year(year);
                const periodStart = date.startOf('year').toDate();
                const periodEnd = date.endOf('year').toDate();
                
                const periodOrders = await models.orders.find({ 
                    createdAt: { $gte: periodStart, $lte: periodEnd },
                    isDeleted: false,
                    ...orderCityFilter 
                }).select('fare');
                
                let periodEarnings = 0;
                for (let order of periodOrders) {
                    periodEarnings += order.fare.payableAmount;
                }

                chartData.labels.push(year.toString());
                chartData.orders.push(periodOrders.length);
                chartData.earnings.push(periodEarnings);
            }
        } else {
            // For week filter, show last 7 days
            for (let i = 6; i >= 0; i--) {
                const date = moment().subtract(i, 'days');
                const periodStart = date.startOf('day').toDate();
                const periodEnd = date.endOf('day').toDate();
                
                const periodOrders = await models.orders.find({ 
                    createdAt: { $gte: periodStart, $lte: periodEnd },
                    isDeleted: false,
                    ...orderCityFilter 
                }).select('fare');
                
                let periodEarnings = 0;
                for (let order of periodOrders) {
                    periodEarnings += order.fare.payableAmount;
                }

                chartData.labels.push(date.format('MMM DD'));
                chartData.orders.push(periodOrders.length);
                chartData.earnings.push(periodEarnings);
            }
        }

        // Order Status Distribution for Pie Chart - Filtered by pieFilter
        let statusDistributionStartDate;
        let statusDistributionEndDate = moment().endOf('day').toDate();

        if (pieFilter === 'week') {
            statusDistributionStartDate = moment().subtract(7, 'days').startOf('day').toDate();
        } else if (pieFilter === 'month') {
            statusDistributionStartDate = moment().subtract(30, 'days').startOf('day').toDate();
        } else if (pieFilter === 'year') {
            statusDistributionStartDate = moment().subtract(1, 'year').startOf('day').toDate();
        } else {
            statusDistributionStartDate = moment().subtract(7, 'days').startOf('day').toDate();
        }

        const filteredOrderStatusCounts = {
            created: await models.orders.countDocuments({ createdAt: { $gte: statusDistributionStartDate, $lte: statusDistributionEndDate }, status: 'created', isDeleted: false, ...orderCityFilter }),
            pending: await models.orders.countDocuments({ createdAt: { $gte: statusDistributionStartDate, $lte: statusDistributionEndDate }, status: 'pending', isDeleted: false, ...orderCityFilter }),
            assigned: await models.orders.countDocuments({ createdAt: { $gte: statusDistributionStartDate, $lte: statusDistributionEndDate }, status: 'assigned', isDeleted: false, ...orderCityFilter }),
            running: await models.orders.countDocuments({ createdAt: { $gte: statusDistributionStartDate, $lte: statusDistributionEndDate }, status: 'running', isDeleted: false, ...orderCityFilter }),
            delivered: await models.orders.countDocuments({ createdAt: { $gte: statusDistributionStartDate, $lte: statusDistributionEndDate }, status: 'delivered', isDeleted: false, ...orderCityFilter }),
            cancelled: await models.orders.countDocuments({ createdAt: { $gte: statusDistributionStartDate, $lte: statusDistributionEndDate }, status: 'cancelled', isDeleted: false, ...orderCityFilter }),
            returned: await models.orders.countDocuments({ createdAt: { $gte: statusDistributionStartDate, $lte: statusDistributionEndDate }, status: 'returned', isDeleted: false, ...orderCityFilter }),
        };

        const statusDistribution = {
            labels: ['Created', 'Pending', 'Assigned', 'Running', 'Delivered', 'Cancelled', 'Returned'],
            series: [
                filteredOrderStatusCounts.created,
                filteredOrderStatusCounts.pending,
                filteredOrderStatusCounts.assigned,
                filteredOrderStatusCounts.running,
                filteredOrderStatusCounts.delivered,
                filteredOrderStatusCounts.cancelled,
                filteredOrderStatusCounts.returned
            ]
        };

        return response.success("Dashboard data fetched successfully", {
            liveRiders,
            earnings: parseFloat(earnings) || 0,
            orders: orders.length || 0,
            unassignedOrders: unassignedOrdersCount,
            topUnassignedOrders,
            // State Cards
            totalCustomers,
            totalRiders,
            activeRiders,
            verifiedRiders,
            totalOrders,
            orderStatusCounts,
            todayOrderStatusCounts,
            // Recent Activity
            recentOrders,
            recentActivity,
            // Chart Data
            chartData,
            statusDistribution
        }, res);
    } catch (err) {
        return response.error(err, res);
    }
}
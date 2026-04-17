const express = require('express');
const router = express.Router();

let { uploader } = require('./../../utils/files');
const { sendMessageToUser } = require('./../../core/socket');
const { isAdmin, isCustomer } = require('../../middleware/authentication');

const authController = require('./controllers/auth.controller');
const vehicleController = require('./controllers/vehicle.controller');
const orderController = require('./controllers/order.controller');
const couponController = require('./controllers/coupon.controller');
const paymentController = require('./controllers/payment.controller');
const reviewController = require('./controllers/review.controller');

const catagoriesController = require('./controllers/categories.controller');
const addressesController = require('./controllers/addresses.controller');
const notificationController = require('./controllers/notification.controller');
const bannerController = require('./controllers/banner.controller');
const cityController = require('./controllers/city.controller');
// const riderController = require('./controllers/riders.controller');
// const customerController = require('./controllers/customer.controller');
// const ordersController = require('./controllers/orders.controller');
// const dashboardController = require('./controllers/dashboard.controller');
// const messageTemplateController = require('./controllers/message-template.controller');
// const couponsController = require('./controllers/coupons.controller');
// const transactionsController = require('./controllers/transactions.controller');

const { CUSTOMER_PATH, DRIVER_PATH } = require('../../core/constants');
const riderDocumentUploader = uploader(DRIVER_PATH).fields([
    { name: 'image' },
    { name: 'rcBookImage' },
    { name: 'aadharCardFrontImage' },
    { name: 'aadharCardBackImage' },
    { name: 'licenceImage' },
    { name: 'panCardImage' },
    { name: 'rcBackImage' },
    { name: 'vehicleImage' },
]);

//Authentication
router.post('/login', authController.login);
router.post('/sendotp', authController.sendOtp);
router.post('/verifyotp', authController.verifyOtp);
router.post('/register', authController.register);
router.post('/profile', isCustomer, authController.getProfile);
router.post('/getConfig', authController.getConfig);

// Vehicle Types
router.post('/get-vehicle-types',isCustomer, vehicleController.getVehicleTypes);
router.post('/get-distance-between-two-coordinates', vehicleController.getDistanceBetweenTwoCoordinates);

// Customer Order APIs
router.post('/place-order', isCustomer, orderController.placeOrder);
router.post('/cancel-order', isCustomer, orderController.cancelOrder);
router.post('/get-order', isCustomer, orderController.getOrderById);
router.post('/get-order-locations', isCustomer, orderController.getOrderLocations);
router.post('/get-orders-history', isCustomer, orderController.getCustomerOrders);
router.post('/get-fare-estimation',isCustomer, orderController.getFareEstimation);

// Customer Coupon APIs
router.post('/get-available-coupons', isCustomer, couponController.getAvailableCoupons);
router.post('/apply-coupon', isCustomer, couponController.applyCoupon);
router.post('/get-used-coupons', isCustomer, couponController.getUsedCoupons);

// Customer Payment APIs
router.post('/process-payment', isCustomer, paymentController.processPayment);
router.post('/get-payment-details', isCustomer, paymentController.getPaymentDetails);
router.post('/get-payment-history', isCustomer, paymentController.getPaymentHistory);
// router.post('/refund-payment', isCustomer, paymentController.refundPayment);

//review
router.post('/review-to-rider', isCustomer, reviewController.setRiderReview);
router.post('/fetch-rider-reviews', isCustomer, reviewController.getRiderReview);

//customer profile update
const customerProfileUploader = uploader(CUSTOMER_PATH).single('image');

router.post('/update-profile', isCustomer, customerProfileUploader, authController.updateCustomerProfile);

//customer categories
router.post('/categories', isCustomer, catagoriesController.getCategories);

//customer Banners
router.post('/get-banners', bannerController.getBanners); // Can be accessed without authentication for public banners

//customer Cities
router.post('/get-cities', cityController.getCities); // Can be accessed without authentication to see available cities

//customer Addresses
router.post('/save-address', isCustomer, addressesController.createOrUpdateAddress);
router.post('/get-addresses', isCustomer, addressesController.getAddresses);
router.post('/get-address', isCustomer, addressesController.getAddressById);
router.post('/delete-address', isCustomer, addressesController.deleteAddress);
router.post('/get-nearby-addresses', isCustomer, addressesController.getNearbyAddresses);
router.post('/set-default-address', isCustomer, addressesController.setDefaultAddress);

//customer notifications
router.post('/get-customer-notifications', isCustomer, notificationController.getCustomerNotifications);
router.post('/get-admin-notifications', isAdmin, notificationController.getAdminNotifications);
router.post('/get-notification-count', isCustomer, notificationController.getNotificationCounts);
router.post('/get-all-notification', isAdmin, notificationController.getAllNotifications);

router.post('/send-socket-notification', (req, res) => {

    sendMessageToUser({
        userId: req.body.userId,
        userType: 'customer',
        message: {
            type: 'accept_order',
            content: `Order No. #1234 has been accepted by Nikhil Barvadiya`
        }
    });

    return res.status(200).json({ message: "Notification Sent Successfully", data: true });
});

module.exports = router;
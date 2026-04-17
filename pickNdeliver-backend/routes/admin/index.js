const express = require('express');
const router = express.Router();

let { uploader } = require('./../../utils/files');
const { isAdmin, isSuperAdmin } = require('../../middleware/authentication');

const authController = require('./controllers/auth.controller');
const vehicleController = require('./controllers/vehicle.controller');
const riderController = require('./controllers/riders.controller');
const customerController = require('./controllers/customer.controller');
const ordersController = require('./controllers/orders.controller');
const dashboardController = require('./controllers/dashboard.controller');
const messageTemplateController = require('./controllers/message-template.controller');
const couponsController = require('./controllers/coupons.controller');
const transactionsController = require('./controllers/transactions.controller');
const categoriesController = require('./controllers/categories.controller');
const faqController = require('./controllers/faq.controller');
const reviewController = require('./controllers/review.controller');
const notificationController = require('./../customer/controllers/notification.controller');
const adminController = require('./controllers/admin.controller');
const cityController = require('./controllers/city.controller');
const bannerController = require('./controllers/banner.controller');
const categoryPricingController = require('./controllers/categoryPricing.controller');

const { CUSTOMER_PATH, DRIVER_PATH, ADMIN_PATH } = require('../../core/constants');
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

const adminProfileUploader = uploader(ADMIN_PATH).single('image');
const bannerUploader = uploader(ADMIN_PATH).single('image');

//Authentication
router.post('/login', authController.login);
router.post('/register', authController.register);
router.post('/profile', isAdmin, authController.getProfile);
router.put('/update-profile', isAdmin, adminProfileUploader, authController.updateProfile);
router.post('/get-dashboard-data', isAdmin, dashboardController.getDashboardData);
router.post('/change-password', isAdmin, authController.changePassword);

//Manage Configurations
router.post('/getCountryConfig', isAdmin, authController.getCountryConfig);
router.post('/saveCountryConfig', isAdmin, authController.saveCountryConfig);
router.post('/deleteCountryConfig', isAdmin, authController.deleteCountryConfig);


//Customers
const customerProfileUploader = uploader(CUSTOMER_PATH).single('image');
router.post('/save-customer', isAdmin, customerProfileUploader, customerController.saveCustomer);
router.post('/get-customers', isAdmin, customerController.getCustomers);
router.post('/get-customers-list', isAdmin, customerController.getCustomersList);
router.post('/delete-customer', isAdmin, customerController.deleteCustomer);
router.post('/update-customer-status', isAdmin, customerController.updateCustomerStatus);

// Riders
router.post('/create-rider', isAdmin, riderDocumentUploader, riderController.saveRider);
router.post('/get-riders', isAdmin, riderController.getRiders);
router.post('/get-riders-list', isAdmin, riderController.getRidersList);
router.post('/get-available-riders', isAdmin, riderController.getAvailableRiders);
router.post('/get-rider', isAdmin, riderController.getRiderById);
router.post('/delete-rider', isAdmin, riderController.deleteRider);
router.post('/update-rider-status', isAdmin, riderController.updateRiderStatus);
router.post('/get-rider-earnings', isAdmin, riderController.getRiderEarnings);
router.post('/get-rider-balance-transactions', isAdmin, riderController.getRiderBalanceTransactions);

// Vehicle Types
router.post('/create-vehicle-type', isAdmin, vehicleController.createVehicleType);
router.post('/get-vehicle-types', isAdmin, vehicleController.getVehicleTypes);
router.post('/get-vehicle-type', isAdmin, vehicleController.getVehicleType);
router.post('/update-vehicle-type', isAdmin, vehicleController.updateVehicleType);
router.post('/delete-vehicle-type', isAdmin, vehicleController.deleteVehicleType);

// Fares
router.post('/create-fare', isAdmin, vehicleController.createFare);
router.post('/get-fares', isAdmin, vehicleController.getFares);
router.post('/get-fare', isAdmin, vehicleController.getFare);
router.post('/update-fare', isAdmin, vehicleController.updateFare);
router.post('/delete-fare', isAdmin, vehicleController.deleteFare);

//Transactions
router.post('/get-transactions', isAdmin, transactionsController.getTransactions);
router.post('/pending-balance-requests', isAdmin, transactionsController.getPendingBalanceRequests);
router.post('/approve-pending-balance-request', isAdmin, transactionsController.approvePendingBalanceRequest);

//Assign Order
router.post('/assign-order', isAdmin, ordersController.assignOrder);

//Orders
router.post('/create-order', isAdmin, ordersController.createOrder);
router.post('/complete-order', isAdmin, ordersController.completeOrder);
router.post('/get-orders', isAdmin, ordersController.getOrders);
router.post('/get-order-locations', isAdmin, ordersController.getOrderLocations);
router.post('/cancel-order', isAdmin, ordersController.cancelOrder);
router.post('/delete-orders', isAdmin, ordersController.deleteOrder);
router.post('/update-order-status', isAdmin, ordersController.updateOrderStatus);

//Message Templates
router.post('/save-message-template', isAdmin, messageTemplateController.saveMessageTemplate);
router.post('/get-message-templates', isAdmin, messageTemplateController.getMessageTemplates);
router.post('/delete-message-template', isAdmin, messageTemplateController.deleteMessageTemplate);

//Coupons
router.post('/save-coupon', isAdmin, couponsController.saveCoupon);
router.post('/get-coupons', isAdmin, couponsController.getCoupons);
router.post('/delete-coupon', isAdmin, couponsController.deleteCoupon);

//categories
router.post('/create-category', isAdmin, categoriesController.createCategory);
router.post('/get-categories', isAdmin, categoriesController.getCategories);
router.post('/get-category', isAdmin, categoriesController.getCategory);
router.post('/update-category', isAdmin, categoriesController.updateCategory);
router.post('/delete-category', isAdmin, categoriesController.deleteCategory);

// faqs
router.post('/create-faq', isAdmin, faqController.createFaq);
router.post('/get-faqs', isAdmin, faqController.getFaqs);
router.post('/get-faq', isAdmin, faqController.getFaq);
router.post('/update-faq', isAdmin, faqController.updateFaq);
router.post('/delete-faq', isAdmin, faqController.deleteFaq);

//review
router.post('/fetch-rider-reviews', isAdmin, reviewController.getRiderReview);

//notifications
router.post('/get-admin-notifications', isAdmin,notificationController.getAdminNotifications);
router.post('/notification-on-off', isAdmin,notificationController.updateNotificationStatus);
router.post('/send-notification', isAdmin, notificationController.sendNotification);

// Admin Management (Super Admin only)
router.post('/get-admins', isSuperAdmin, adminController.getAdmins);
router.post('/get-admin', isSuperAdmin, adminController.getAdminById);
router.post('/create-admin', isSuperAdmin, adminProfileUploader, adminController.createAdmin);
router.post('/update-admin', isSuperAdmin, adminProfileUploader, adminController.updateAdmin);
router.post('/delete-admin', isSuperAdmin, adminController.deleteAdmin);
router.post('/update-admin-status', isSuperAdmin, adminController.updateAdminStatus);

// City Management (Super Admin only)
router.post('/get-cities', isSuperAdmin, cityController.getCities);
router.post('/get-all-active-cities', isAdmin, cityController.getAllActiveCities);
router.post('/get-city', isSuperAdmin, cityController.getCityById);
router.post('/create-city', isSuperAdmin, cityController.createCity);
router.post('/update-city', isSuperAdmin, cityController.updateCity);
router.post('/delete-city', isSuperAdmin, cityController.deleteCity);
router.post('/update-city-status', isSuperAdmin, cityController.updateCityStatus);

// Banner Management
router.post('/save-banner', isAdmin, bannerUploader, bannerController.saveBanner);
router.post('/get-banners', isAdmin, bannerController.getBanners);
router.post('/delete-banner', isAdmin, bannerController.deleteBanner);

// Category Pricing Management
router.post('/save-category-pricing', isAdmin, categoryPricingController.saveCategoryPricing);
router.post('/get-category-pricing', isAdmin, categoryPricingController.getCategoryPricing);
router.post('/delete-category-pricing', isAdmin, categoryPricingController.deleteCategoryPricing);

module.exports = router;
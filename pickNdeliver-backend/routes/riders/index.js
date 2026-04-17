const express = require('express');
const router = express.Router();

let { uploader } = require('./../../utils/files');
const { isRider } = require('../../middleware/authentication');


const authController = require('./controllers/authController');
const orderController = require('./controllers/orderController');
const transactionController = require('./controllers/transactionController');
const bannerController = require('./controllers/banner.controller');
const cityController = require('./controllers/city.controller');
//auth
const {  DRIVER_PATH } = require('../../core/constants');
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
router.post('/register', riderDocumentUploader, authController.register);
router.post('/login', authController.loginApp);
router.post('/sendotp', authController.sendOtp);
router.post('/verifyotp', authController.verifyOtp);
router.post('/getVehicleDetails', authController.getVehicleDetails);
router.post('/getConfig', authController.getConfig);

router.post('/updateProfile',isRider, riderDocumentUploader,authController.updateProfile);
router.post('/getProfile',isRider, authController.getProfile);
router.post('/toogleDuty',isRider, authController.toogleDuty);
router.post('/location/updateLocation',isRider, authController.updateLocation);

router.post('/newOrderAlert',isRider, authController.newOrderAlert);



//orders
router.post('/order/getPendingOrders',isRider,orderController.getPendingOrders);
router.post('/order/acceptOrRejectOrder',isRider,orderController.acceptOrRejectOrders);
router.post('/order/getOrders',isRider,orderController.getOrders);
router.post('/order/pickedOrders', isRider, orderController.pickedOrders);
router.post('/order/deliverOrders', isRider, orderController.deliverOrders);
router.post('/order/getTodaysOrders', isRider, orderController.getTodaysOrders);


//transactions
router.post('/transaction/cashTransaction', isRider, transactionController.handleOrderDelivery);
router.post('/transaction/getRiderBalance', isRider, transactionController.getRiderBalance);
router.post('/transaction/getTransactions', isRider, transactionController.getTransactions);
router.post('/transaction/submitDailyBalance', isRider, transactionController.submitDailyBalance);
router.post('/transaction/getAdminList', isRider, transactionController.getAdminList);

//banners
router.post('/get-banners', bannerController.getBanners); // Can be accessed without authentication for public banners

//cities
router.post('/get-cities', cityController.getCities); // Can be accessed without authentication to see available cities

module.exports = router;

const response = require("../../../utils/response");
const helpers = require("../../../utils/helpers");
const models = require("../../../models/z-index");
const otpService = require('../../../utils/otpServices');
const moment = require('moment');

exports.setRiderReview = async(req,res)=>{
    try{
        const {orderId ,riderId ,review} = req.body;
        const customerId = req.token.id;
        
        if(!orderId || !riderId || !review){
            return response.success("provide all the details!",null,res);
        }

        await models.Review.create({
            orderId,customerId,riderId,review
        });

        return response.success("review set successfully!",1,res);
    }catch (err) {
        return response.error(err, res);
    }
}

exports.getRiderReview = async(req,res)=>{
    try{
        const customerId = req.token.id;
        if(!customerId){
            return response.success("provide valid details!",null,res);
        }

        let reviews = await models.Review.find({
            customerId
        }).populate("riderId", "name")
        .populate("orderId", "orderNo vehicleType pickupLocation dropLocation");

        return response.success("Reviews fetched successfully!",reviews,res);
    }catch (err) {
        return response.error(err, res);
    }
}

const response = require("../../../utils/response");
const { encrypt, decrypt } = require("../../../utils/encryptor");
const helpers = require("../../../utils/helpers");
const Admin = require("../../../models/admin.model");

const models = require("../../../models/z-index");

exports.getRiderReview = async(req,res)=>{
    try{
        const {customerId ,riderId , review} =req.body;
        let query = {};
        if(customerId){
            query.customerId = customerId;
        }
        if(riderId){
            query.riderId = riderId;
        }
        if(review){
            query.review = review;
        }
        let reviews = await models.Review.find(query)
        .populate("customerId", "name mobile emailId")
      .populate("riderId", "name")
      .populate("", "name").lean();

      if(reviews.length == 0){
        return response.success("reviews not found!",0,res);
      }
        return response.success("review set successfully!",reviews,res);
    }catch (err) {
        return response.error(err, res);
    }
}
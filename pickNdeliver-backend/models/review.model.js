const mongoose = require('mongoose');

const reviewSchema = new mongoose.Schema({
    customerId: { type: mongoose.Schema.Types.ObjectId, ef:'customers', default: null },
    orderId: { type: mongoose.Schema.Types.ObjectId,ref:'orders', default: null },
    riderId:{type:mongoose.Schema.Types.ObjectId,ref:'riders', default:null},
    review:{type:Number ,default : 0},
    extraDetails:{type:mongoose.Schema.Types.Mixed,default:{}}
}, { timestamps: true });

reviewSchema.plugin(require('mongoose-paginate-v2'));
reviewSchema.plugin(require('mongoose-aggregate-paginate-v2'));
module.exports = mongoose.model('reviews', reviewSchema);

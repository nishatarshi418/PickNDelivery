let mongoose = require('mongoose');
let mongoosePaginate = require('mongoose-paginate-v2');

let couponSchema = new mongoose.Schema({
    code: { type: String, required: true },
    description: { type: String, required: true },
    type: { type: String, enum: ['percentage', 'fixed'], required: true },
    discount: { type: Number, required: true },
    minOrderAmount: { type: Number, required: true },
    expiryDate: { type: Date, required: true },
    isActive: { type: Boolean, default: false },
    city: { type: mongoose.Schema.Types.ObjectId, ref: 'cities', default: null } // City-wise coupon
}, { timestamps: true });

couponSchema.plugin(mongoosePaginate);
module.exports = mongoose.model('coupons', couponSchema);
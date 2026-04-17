const mongoose = require('mongoose');
const mongoosePaginate = require('mongoose-paginate-v2');

const usedCouponSchema = new mongoose.Schema({
    customer: { 
        type: mongoose.Schema.Types.ObjectId, 
        ref: 'customers', 
        required: true 
    },
    coupon: { 
        type: mongoose.Schema.Types.ObjectId, 
        ref: 'coupons', 
        required: true 
    },
    order: { 
        type: mongoose.Schema.Types.ObjectId, 
        ref: 'orders', 
        required: true 
    },
    usedAt: { 
        type: Date, 
        default: Date.now 
    },
    discountAmount: { 
        type: Number, 
        required: true 
    },
    originalAmount: { 
        type: Number, 
        required: true 
    },
    finalAmount: { 
        type: Number, 
        required: true 
    }
}, { timestamps: true });

// Compound index to ensure a customer can only use a coupon once
usedCouponSchema.index({ customer: 1, coupon: 1 }, { unique: true });

usedCouponSchema.plugin(mongoosePaginate);
module.exports = mongoose.model('usedCoupons', usedCouponSchema);

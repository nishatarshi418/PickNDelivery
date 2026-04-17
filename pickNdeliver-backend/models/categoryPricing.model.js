let mongoose = require('mongoose');
let mongoosePaginate = require('mongoose-paginate-v2');

let categoryPricingSchema = new mongoose.Schema({
    category: { 
        type: mongoose.Schema.Types.ObjectId, 
        ref: 'categories', 
        required: true 
    },
    city: { 
        type: mongoose.Schema.Types.ObjectId, 
        ref: 'cities', 
        default: null // null means all cities
    },
    pricingType: { 
        type: String, 
        enum: ['percentage', 'fixed'], 
        required: true 
    },
    pricingValue: { 
        type: Number, 
        required: true 
    },
    isActive: { 
        type: Boolean, 
        default: true 
    }
}, { timestamps: true });

// Ensure unique combination of category and city
categoryPricingSchema.index({ category: 1, city: 1 }, { unique: true });

categoryPricingSchema.plugin(mongoosePaginate);
module.exports = mongoose.model('categoryPricing', categoryPricingSchema);


let mongoose = require('mongoose');
let mongoosePaginate = require('mongoose-paginate-v2');

let categoriesSchema = new mongoose.Schema({
    name: { type: String, required: true },
    city: { type: mongoose.Schema.Types.ObjectId, ref: 'cities', default: null }, // City-specific category
    isDeleted: { type: Boolean, default: false },
}, { timestamps: true });

categoriesSchema.plugin(mongoosePaginate);
module.exports = mongoose.model('categories', categoriesSchema);
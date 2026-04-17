let mongoose = require('mongoose');
let mongoosePaginate = require('mongoose-paginate-v2');

let bannerSchema = new mongoose.Schema({
    title: { type: String, required: true },
    description: { type: String, default: "" },
    image: { type: String, required: true },
    isActive: { type: Boolean, default: true },
    city: { type: mongoose.Schema.Types.ObjectId, ref: 'cities', default: null },
}, { timestamps: true });

bannerSchema.plugin(mongoosePaginate);
module.exports = mongoose.model('banners', bannerSchema);


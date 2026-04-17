let mongoose = require('mongoose');
let mongoosePaginate = require('mongoose-paginate-v2');

let faqSchema = new mongoose.Schema({
    question: { type: String, required: true },
    answer: { type: String, required: true },
}, { timestamps: true });

faqSchema.plugin(mongoosePaginate);
module.exports = mongoose.model('faqs', faqSchema);
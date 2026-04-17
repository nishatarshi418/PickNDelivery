let mongoose = require('mongoose');
let mongoosePaginate = require('mongoose-paginate-v2');

let messageTemplatesSchema = new mongoose.Schema({
    name: { type: String, required: true },
    message: { type: String, required: true },
    isActive: { type: Boolean, default: true },
}, { timestamps: true });

messageTemplatesSchema.plugin(mongoosePaginate);
module.exports = mongoose.model('message-templates', messageTemplatesSchema);
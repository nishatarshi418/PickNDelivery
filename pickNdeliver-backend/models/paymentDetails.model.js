const mongoose = require('mongoose');

const paymentSchema = new mongoose.Schema({
    orderId: { type: mongoose.Schema.Types.ObjectId, ref: 'orders', required: true },
    customer: { type: mongoose.Schema.Types.ObjectId, ref: 'customers', required: true },
    paymentMethod: { type: String, enum: ['cash', 'online'], default: 'cash', required: true },
    rider: { type: mongoose.Schema.Types.ObjectId, ref: 'riders', required: false },
    paymentDetails: { type: mongoose.Schema.Types.Mixed, default: {}, required: true },
    extraDetails: { type: mongoose.Schema.Types.Mixed, default: {} }
}, { timestamps: true });

paymentSchema.plugin(require('mongoose-paginate-v2'));
paymentSchema.plugin(require('mongoose-aggregate-paginate-v2'));
module.exports = mongoose.model('paymentdetails', paymentSchema);

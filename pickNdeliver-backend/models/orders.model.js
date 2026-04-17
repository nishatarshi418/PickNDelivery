const mongoose = require('mongoose');

const orderSchema = new mongoose.Schema({
    orderNo: { type: String, unique: true },
    customer: { type: mongoose.Schema.Types.ObjectId,ref:'customers', default: null },
    rider: { type: mongoose.Schema.Types.ObjectId,ref:'riders', default: null },
    assignedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'admins', default: null }, // Admin who assigned the order to rider
    vehicleType: { type: mongoose.Schema.Types.ObjectId,ref:'vehicle-types', default: null },
    details: {
        customerName: { type: String, default: "" },
        customerMobile: { type: String, default: "" },
        riderName: { type: String, default: "" },
        riderMobile: { type: String, default: "" },
    },
    pickupLocation: {
        block: { type: String, default: "" },
        address: { type: String, default: "" },
        coordinates: { type: [String], default: [] },
        person: {
            name: { type: String, default: "" },
            mobile: { type: String, default: "" }
        },
        isPickedUp: { type: Boolean, default: false },
        productDetails: [{
            name: { type: String, required: true },
            weight: { type: Number, default: 0 },
            isVulnerable: { type: Boolean, default: false },
            category: { type: mongoose.Schema.Types.ObjectId, ref: 'categories', default: null },
        }],
    },
    dropLocation: [{
        block: { type: String, default: "" },
        address: { type: String, default: "" },
        coordinates: { type: [String], default: [] },
        person: {
            name: { type: String, required: true },
            mobile: { type: String, required: true }
        },
        productDetails: [{
            name: { type: String, required: true },
            weight: { type: Number, default: 0 },
            isVulnerable: { type: Boolean, default: false },
            category: { type: mongoose.Schema.Types.ObjectId, ref: 'categories', default: null },
        }],
        isDelivered: { type: Boolean, default: false },
        deliveryTime: { type: Date, default: null },
    }],
    fare: {
        distance: { type: Number, default: 0 },
        distanceCharge: { type: Number, default: 0 },
        vehicleType: { type: mongoose.Schema.Types.ObjectId, required: true, ref: 'vehicle-types' },
        vehicleCharge: { type: Number, default: 0 },
        vulnerabilityCharge: { type: Number, default: 0 },
        discountCoupons: { type: Number, default: 0 },
        payableAmount: { type: Number, default: 0 },
    },
    appliedCoupon: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'coupons',
        default: null
    },
    status: {
        type: String,
        enum: ['created', 'pending', 'assigned', 'reassigned', 'running', 'delivered', 'returned', 'cancelled'],
        default: 'created'
    },
    orderTracking: { type: [mongoose.Schema.Types.ObjectId], default: [] },
    paymentMethod: { type: String, enum: ['cash', 'online'], default: 'cash' },
    paymentId: { type: mongoose.Schema.Types.ObjectId,ref: 'paymentdetails', default: null },
    extraDetails: { type: mongoose.Schema.Types.Mixed, default: null },
    isPaid: { type: Boolean, default: false },
    isDeleted: { type: Boolean, default: false },
}, { timestamps: true });

orderSchema.plugin(require('mongoose-paginate-v2'));
orderSchema.plugin(require('mongoose-aggregate-paginate-v2'));
module.exports = mongoose.model('orders', orderSchema);



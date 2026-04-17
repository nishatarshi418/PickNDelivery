let mongoose = require('mongoose');
let mongoosePaginate = require('mongoose-paginate-v2');
let mongooseAggregatePaginate = require('mongoose-aggregate-paginate-v2');

let adminSchema = new mongoose.Schema({
    name: {
        type: String,
        default: ""
    },
    emailId: {
        type: String,
        default: ""
    },
    password: {
        type: String,
        default: ""
    },
    image: {
        type: String,
        default: ""
    },
    role: {
        type: String,
        enum: ['superAdmin', 'admin'],
        default: 'admin'
    },
    cities: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: 'cities'
    }],
    createdBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'admins',
        default: null
    },
    isActive: {
        type: Boolean,
        default: true
    },
    isDeleted: {
        type: Boolean,
        default: false
    },
    extraDetails: {
        type: mongoose.Schema.Types.Mixed,
        default: null
    },
    isNotification: {
    type: Boolean,
    default: true
  }
}, { timestamps: true });

adminSchema.plugin(mongoosePaginate);
adminSchema.plugin(mongooseAggregatePaginate);
module.exports = mongoose.model('admins', adminSchema);
let mongoose = require('mongoose');
const mongoosePaginate = require('mongoose-paginate-v2');
const aggregatePaginate = require('mongoose-aggregate-paginate-v2');

const Schema = mongoose.Schema;
const schema = new Schema(
  {
    name: { type: String, default: '' },
    mobile: { type: String, default: '' },
    countryCode: { type: String, default: '+91' },
    emailId: { type: String, default: '' },
    image: { type: String, default: '' },
    profileId: { type: String, default: '' },
    isActive: { type: Boolean, default: true },
    isVerified: { type: Boolean, default: false },
    isDeleted: { type: Boolean, default: false },
    otp: { type: String, default: '' },
    otpExpires:{ type: String, default: '' },
    machineId: { type: String, default: '' },
    fcmToken: { type: String, default: '' },
    extraDetails: {
      type: mongoose.Schema.Types.Mixed,
      default: null
    },
    // Social login fields
    googleId: { type: String, default: '' },
    appleId: { type: String, default: '' },
    loginType: { 
      type: String, 
      enum: ['mobile', 'google', 'apple'], 
      default: 'mobile' 
    },
    city: { type: mongoose.Schema.Types.ObjectId, ref: 'cities', default: null },
  },
  {
    timestamps: true
  }
);

schema.plugin(mongoosePaginate);
schema.plugin(aggregatePaginate);
module.exports = mongoose.model('customers', schema);
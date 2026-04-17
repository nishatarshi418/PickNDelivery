let mongoose = require('mongoose');
const mongoosePaginate = require('mongoose-paginate-v2');

const Schema = mongoose.Schema;
const schema = new Schema(
  {
    name: { type: String },
    mobile: { type: String },
    emailId: { type: String },
    dateOfBirth: { type: String },
    address: { type: String },
    
    //Document Details
    aadharCard: { type: String, default: '' },
    panCard: { type: String, default: '' },
    licenceNumber: { type: String, default: '' },
    rcBookNumber: { type: String, default: '' },

    //Profile Images
    image: { type: String, default: '' },

    //Documents Images
    rcBookImage: { type: String, default: '' },
    aadharCardFrontImage: { type: String, default: '' },
    aadharCardBackImage: { type: String, default: '' },
    licenceImage: { type: String, default: '' },
    panCardImage: { type: String, default: '' },
    vehicleImage: { type: String, default: '' },
    
    //Vehicle Details
    vehicleName: { type: String, default: '' },
    vehicleNumber: { type: String, default: '' },
    vehicleType: { type: mongoose.Types.ObjectId, default: null },


    //Bank Details
    upiId: { type: String, default: '' },
    bankName: { type: String, default: '' },
    bankAccountNumber: { type: String, default: '' },
    ifscCode: { type: String, default: '' },

    otp: { type: String, default: '' },
    isDuty: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
    isVerified: { type: Boolean, default: false },
    isAvailable: { type: Boolean, default: true },
    isDeleted: { type: Boolean, default: false },
    coordinates: { type: [String], default: [] },
    machineId: { type: String, default: '' },
    fcmToken: { type: String, default: '' },
    extraDetails: { type: mongoose.Schema.Types.Mixed, default: null },
    review:{type:Number ,default:0},
    city: { type: mongoose.Schema.Types.ObjectId, ref: 'cities', default: null },
  }, { timestamps: true }
);

schema.plugin(mongoosePaginate);
module.exports = mongoose.model('riders', schema);
let mongoose = require('mongoose');
let mongoosePaginate = require('mongoose-paginate-v2');

let riderBalanceSchema = new mongoose.Schema({
   riderId:{type:mongoose.Schema.Types.ObjectId,required:true},
   amount:{type:Number,default:0},
   isSubbmitted:{type:Boolean,default:false},
   isApproved:{type:Boolean,default:false},
    extraDetails: { type: mongoose.Schema.Types.Mixed, default: null }
}, { timestamps: true });

riderBalanceSchema.plugin(mongoosePaginate);
module.exports = mongoose.model('riderBalance', riderBalanceSchema);

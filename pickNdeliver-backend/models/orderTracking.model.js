const mongoose = require('mongoose');

const Schema = mongoose.Schema;
const schema = new Schema(
  {
    status: {
        type: String,
        enum: ['created', 'pending','assigned','reassigned','picked', 'accepted','rejected','running','delivered','returned','cancelled'],
        default: 'created'
    },
    orderId: { type: Schema.Types.ObjectId, ref:'orders' ,required:true},
    user: {
      id: { type: Schema.Types.ObjectId, required: true },
      name: { type: String, default: "" },
      type: { type: String, required: true ,enum:['customer','rider','admin']}
    },  
    notes: { type: String, default: '' },
    riderNote: { type: String, default: null },
    extraDetails: {},
},
  {
    timestamps: {
      createdAt: 'createdAt',
      updatedAt: 'updatedAt'
    },
    strict: false
  }
);

schema.plugin(require('mongoose-paginate-v2'));
schema.plugin(require('mongoose-aggregate-paginate-v2'));
module.exports = mongoose.model('ordertracking', schema);

// notes

//status accepted or rejected is specific to rider
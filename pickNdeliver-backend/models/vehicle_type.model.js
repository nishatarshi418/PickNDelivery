const mongoose = require('mongoose');

const vehicleTypeSchema = new mongoose.Schema({
  name: { type: String, required: true },
  maximumWeightCapacity: { type: Number, default: 0 },
  description: { type: String, default: "" },
  city: { type: mongoose.Schema.Types.ObjectId, ref: 'cities', default: null }, // City-specific vehicle type
  extraDetails: {
    type: mongoose.Schema.Types.Mixed,
    default: null
  },
  isDeleted: { type: Boolean, default: false },
}, { timestamps: true });

vehicleTypeSchema.plugin(require('mongoose-paginate-v2'));
vehicleTypeSchema.plugin(require('mongoose-aggregate-paginate-v2'));
module.exports = mongoose.model('vehicle-types', vehicleTypeSchema);
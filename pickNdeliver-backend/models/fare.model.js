const mongoose = require('mongoose');

const fareConfigSchema = new mongoose.Schema({
  vehicleType: { type: mongoose.Schema.Types.ObjectId, ref: 'vehicle-types', required: true },
  city: { type: mongoose.Schema.Types.ObjectId, ref: 'cities', default: null }, // City-wise fare
  kmRanges: [{
    minKm: { type: Number, required: true },
    maxKm: { type: Number, required: true },
    ratePerKm: { type: Number, required: true }
  }],
  vulnerabilityCharge: { type: Number, default: 0 }, // Extra charge if item is vulnerable
  extraDetails: {
    type: mongoose.Schema.Types.Mixed,
    default: null
  },
  isDeleted: { type: Boolean, default: false },
}, { timestamps: true });

fareConfigSchema.plugin(require('mongoose-paginate-v2'));
fareConfigSchema.plugin(require('mongoose-aggregate-paginate-v2'));

module.exports = mongoose.model('fares', fareConfigSchema);
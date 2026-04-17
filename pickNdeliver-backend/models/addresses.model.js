let mongoose = require("mongoose");
const mongoosePaginate = require("mongoose-paginate-v2");
const aggregatePaginate = require("mongoose-aggregate-paginate-v2");

const Schema = mongoose.Schema;
const schema = new Schema(
  {
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "customers",
      required: true,
    },
    label: { 
      type: String, 
      default: "Home",
      enum: ["Home", "Work", "Other"],
      required: true
    },
    block: { type: String, default: "" },
    address: { type: String, default: "" },
    landmark: { type: String, default: "" },
    coordinates: { type: [String], default: [] },
    isDefault: { type: Boolean, default: false },
    isDeleted: { type: Boolean, default: false },
  },
  {
    timestamps: true,
  }
);

schema.plugin(mongoosePaginate);
schema.plugin(aggregatePaginate);
module.exports = mongoose.model("addresses", schema);

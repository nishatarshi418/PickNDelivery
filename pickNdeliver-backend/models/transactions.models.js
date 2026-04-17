let mongoose = require("mongoose");
let mongoosePaginate = require("mongoose-paginate-v2");

let transactionsSchema = new mongoose.Schema(
  {
    fromUserId: { type: mongoose.Schema.Types.ObjectId, required: true },
    fromUserType: { type: String, required: true },
    toUserId: { type: mongoose.Schema.Types.ObjectId, required: true },
    toUserType: { type: String, required: true },
    amount: { type: Number, required: true },
    paymentMethod: { type: String, enum: ["cash", "online"], default: "cash" },
    paymentScreenshot: { type: String, default: null },
    orderId: { type: mongoose.Schema.Types.ObjectId, default: null },
    extraDetails: { type: mongoose.Schema.Types.Mixed, default: null },
  },
  { timestamps: true }
);

transactionsSchema.plugin(mongoosePaginate);
module.exports = mongoose.model("transactions", transactionsSchema);

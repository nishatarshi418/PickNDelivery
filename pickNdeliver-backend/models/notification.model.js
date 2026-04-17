// models/notification.model.js
let mongoose = require("mongoose");
const mongoosePaginate = require("mongoose-paginate-v2");
const aggregatePaginate = require("mongoose-aggregate-paginate-v2");

const Schema = mongoose.Schema;
const schema = new Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      default: "",
      trim: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      default: null,
      refPath: "userType",
    },
    userType: {
      type: String,
      enum: ["admin", "customer", "rider"],
      default: "admin",
    },
    notificationType: {
      type: String,
      required: true,
      enum: ["offer", "order"],
    },
  },
  {
    timestamps: true,
  }
);

schema.pre("validate", async function (next) {
  try {
    if (this.userType === "admin") {
      const admin = await mongoose.model("admins").findOne({ _id: this.userId });
      if (!admin) {
        return next(new Error("Invalid admin ID"));
      }
    } else if (this.userType === "rider") {
      const rider = await mongoose.model("riders").findOne({ _id: this.userId, isDeleted: false });
      if (!rider) {
        return next(new Error("Invalid or deleted rider ID"));
      }
    } else {
      const customer = await mongoose.model("customers").findOne({ _id: this.userId, isDeleted: false });
      if (!customer) {
        return next(new Error("Invalid or deleted customer ID"));
      }
    }
    next();
  } catch (err) {
    next(err);
  }
});

schema.plugin(mongoosePaginate);
schema.plugin(aggregatePaginate);
module.exports = mongoose.model("notifications", schema);
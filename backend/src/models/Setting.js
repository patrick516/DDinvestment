const mongoose = require("mongoose");

// One row for the whole shop: numbers the owner can change in the app
const settingSchema = new mongoose.Schema(
  {
    lowStockThreshold: { type: Number, default: 10, min: 0 },
  },
  { timestamps: true },
);

module.exports = mongoose.model("Setting", settingSchema);

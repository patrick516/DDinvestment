const mongoose = require("mongoose");

// One row for the whole shop: numbers the owner can change in the app
const settingSchema = new mongoose.Schema(
  {
    lowStockThreshold: { type: Number, default: 10, min: 0 },
    // Shop contact details printed at the bottom of every buyer document
    whatsappNumber: { type: String, trim: true, default: "" },
    address: { type: String, trim: true, default: "" },
    contactPhone: { type: String, trim: true, default: "" },
  },
  { timestamps: true },
);

module.exports = mongoose.model("Setting", settingSchema);

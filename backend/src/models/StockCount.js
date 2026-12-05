const mongoose = require("mongoose");

// The shape of one count of one drink
const stockCountSchema = new mongoose.Schema(
  {
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      required: true,
    },

    crates: { type: Number, default: 0, min: 0 },
    bottles: { type: Number, default: 0, min: 0 },
    counted: { type: Number, required: true, min: 0 },
    expected: { type: Number, required: true },
    difference: { type: Number, required: true },
    sold: { type: Number, required: true, min: 0 },
    costPrice: { type: Number, required: true },
    sellingPrice: { type: Number, required: true },
    revenue: { type: Number, required: true },
    profit: { type: Number, required: true },
    note: { type: String, trim: true },
    date: { type: Date, default: Date.now },
  },
  { timestamps: true },
);

module.exports = mongoose.model("StockCount", stockCountSchema);

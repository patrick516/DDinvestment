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
    // Pieces the shelf was short by. Never a sale: it is a loss at cost price
    shortage: { type: Number, default: 0, min: 0 },
    shortageCost: { type: Number, default: 0, min: 0 },
    // Why it was short: Broken, Stolen, Sold without record, Counted wrong, or her own words
    note: { type: String, trim: true },
    // Old counts stored the missing pieces as if they had been sold. Kept only so
    // reports can still read records saved before the loss was separated out.
    sold: { type: Number, default: 0 },
    revenue: { type: Number, default: 0 },
    profit: { type: Number, default: 0 },
    costPrice: { type: Number, required: true },
    sellingPrice: { type: Number, required: true },
    date: { type: Date, default: Date.now },
  },
  { timestamps: true },
);

module.exports = mongoose.model("StockCount", stockCountSchema);

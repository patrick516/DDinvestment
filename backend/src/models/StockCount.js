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
    // What the missing pieces really cost: taken from the oldest batches,
    // each at its own cost
    shortageCost: { type: Number, default: 0, min: 0 },
    allocations: [
      {
        batch: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "StockBatch",
          required: true,
        },
        quantity: { type: Number, required: true, min: 1 },
        unitCost: { type: Number, required: true, min: 0 },
        _id: false,
      },
    ],
    // Why it was short: Broken, Stolen, Sold without record, Counted wrong, or her own words
    note: { type: String, trim: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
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

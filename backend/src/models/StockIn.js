// mongoose lets us describe what a delivery record looks like
const mongoose = require("mongoose");

// The shape of one delivery
const stockInSchema = new mongoose.Schema(
  {
    // Which drink was received (links to the Product collection)
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      required: true,
    },
    // Full crates received, e.g. 3
    crates: { type: Number, default: 0, min: 0 },
    // Loose bottles received, e.g. 5
    bottles: { type: Number, default: 0, min: 0 },
    // Total in single bottles, worked out by the server (3 crates x 24 + 5 = 77)
    quantity: { type: Number, required: true, min: 1 },
    // What one bottle of this delivery cost. Each delivery keeps its own
    // cost in a StockBatch, so old sales and old stock keep their real cost.
    costPerBottle: { type: Number, min: 0 },
    // Optional note, e.g. the supplier name
    note: { type: String, trim: true },
    // Who recorded the delivery
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    // When the delivery arrived. Defaults to now, used by the day/week/month filters
    date: { type: Date, default: Date.now },
  },
  // timestamps adds createdAt and updatedAt automatically
  { timestamps: true },
);

// Make the model available to other files
module.exports = mongoose.model("StockIn", stockInSchema);

// mongoose lets us describe what a sale record looks like
const mongoose = require("mongoose");

// One line of a sale: one item and how many were sold
const saleSchema = new mongoose.Schema(
  {
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      required: true,
    },
    quantity: { type: Number, required: true, min: 1 },
    // Prices at the moment of the sale, so later price changes never change old sales
    unitPrice: { type: Number, required: true },
    costPrice: { type: Number, required: true },
    // Money received for this line, and the profit on it
    total: { type: Number, required: true },
    profit: { type: Number, required: true },
    // All lines sold together in one checkout share the same batch id
    batch: { type: mongoose.Schema.Types.ObjectId, required: true },
    // Who made the sale
    soldBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    date: { type: Date, default: Date.now },
  },
  // timestamps adds createdAt and updatedAt automatically
  { timestamps: true },
);

module.exports = mongoose.model("Sale", saleSchema);

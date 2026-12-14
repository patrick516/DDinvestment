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
    // What was sold: a whole bottle, or a shot poured from one
    unit: { type: String, enum: ["bottle", "shot"], default: "bottle" },
    // Shot sales only: how many whole bottles the pool had to open to pour
    // these shots. Needed to rebuild what the shelf held on a past day.
    // 0 for bottle sales and for shots covered by the open pool.
    bottlesOpened: { type: Number, default: 0, min: 0 },
    // Prices at the moment of the sale, so later price changes never change old sales
    unitPrice: { type: Number, required: true },
    costPrice: { type: Number, required: true },
    // Money received for this line, and the profit on it
    total: { type: Number, required: true },
    profit: { type: Number, required: true },
    // Which stock batches these pieces came from, and what each batch's
    // real cost was. One sale across two batches records both exactly.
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

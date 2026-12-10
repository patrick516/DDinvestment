const mongoose = require("mongoose");

// One delivery (or the opening stock) of one drink. Every delivery keeps its
// own quantity and its own cost, so topping up never rewrites the cost of the
// bottles already on the shelf. Selling takes from the oldest batch first.
// The name, brand and size stay on the Product: only the batch differs.
const stockBatchSchema = new mongoose.Schema(
  {
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      required: true,
    },
    // opening = stock that existed before the app. purchase = a delivery.
    // adjustment = extra pieces found at stock take.
    type: {
      type: String,
      enum: ["opening", "purchase", "adjustment"],
      default: "purchase",
    },
    // When the delivery arrived. Used to sell the oldest stock first
    date: { type: Date, default: Date.now },
    // How many bottles this batch brought in
    quantity: { type: Number, required: true, min: 0 },
    // What one bottle of this batch really cost
    costPerBottle: { type: Number, required: true, min: 0 },
    // How many of them are still on the shelf. Starts equal to quantity.
    remaining: { type: Number, min: 0 },
    // What has already sold from this batch, for the Purchases report
    soldBottles: { type: Number, default: 0, min: 0 },
    soldShots: { type: Number, default: 0, min: 0 },
    // Money received and cost of goods sold from this batch, so the profit
    // this batch has made so far is revenue - cogs
    revenue: { type: Number, default: 0 },
    cogs: { type: Number, default: 0 },
    // The delivery record this batch came from, when there is one
    stockIn: { type: mongoose.Schema.Types.ObjectId, ref: "StockIn" },
    note: { type: String, trim: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true },
);

stockBatchSchema.index({ product: 1, date: 1 });

// A new batch starts with everything it bought still on the shelf
stockBatchSchema.pre("validate", function () {
  if (this.remaining == null) this.remaining = this.quantity;
});

// The money tied up in the bottles left in this batch
stockBatchSchema.virtual("stockCost").get(function () {
  return this.remaining * this.costPerBottle;
});

module.exports = mongoose.model("StockBatch", stockBatchSchema);

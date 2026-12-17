// Goods taken on loan (credit): the buyer pays later, in one or more payments
const mongoose = require("mongoose");

const creditSaleSchema = new mongoose.Schema(
  {
    // Who took the goods. The phone is the identity: required, stored
    // normalized (digits only, Malawi's country code in front, 265...),
    // so wa.me links always work. The name is optional decoration —
    // never ask for it on every walk-in.
    buyer: {
      firstName: { type: String, trim: true, default: "" },
      lastName: { type: String, trim: true, default: "" },
      phone: { type: String, required: true, trim: true },
    },
    // Snapshot of what was taken, with the prices at that moment
    items: [
      {
        product: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "Product",
          required: true,
        },
        name: { type: String, required: true },
        quantity: { type: Number, required: true, min: 1 },
        unit: { type: String, enum: ["bottle", "shot"], default: "bottle" },
        unitPrice: { type: Number, required: true },
        total: { type: Number, required: true },
        _id: false,
      },
    ],
    total: { type: Number, required: true, min: 0 },
    paid: { type: Number, default: 0, min: 0 },
    balance: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: ["unpaid", "partial", "paid", "waived"],
      default: "unpaid",
    },
    // Set when the owner crosses the remainder out instead of collecting:
    // never counted as money received, only the balance is cleared
    waivedReason: { type: String, default: "" },
    waivedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
    waivedAt: { type: Date },
    // Every payment received against this loan, oldest first. Subdocs keep
    // their _id so a failed multi-loan payment can be rolled back exactly.
    payments: [
      {
        amount: { type: Number, required: true, min: 0.01 },
        date: { type: Date, default: Date.now },
        receivedBy: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "User",
          required: true,
        },
      },
    ],
    // Shared checkout id of the Sale lines this loan created
    batch: { type: mongoose.Schema.Types.ObjectId, required: true },
    // Cloudinary URL of the quotation sent to the buyer (may be null if
    // the upload failed: the loan itself must never fail because of it)
    quotationUrl: { type: String, default: "" },
    soldBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    date: { type: Date, default: Date.now },
  },
  { timestamps: true },
);

// The debtors screen groups open balances by phone, oldest first
creditSaleSchema.index({ status: 1, date: 1 });
creditSaleSchema.index({ "buyer.phone": 1 });

module.exports = mongoose.model("CreditSale", creditSaleSchema);

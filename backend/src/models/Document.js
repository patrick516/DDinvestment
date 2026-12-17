// Every PDF the shop generates for a buyer (quotation, receipt, invoice),
// stored on Cloudinary and viewable by the owner in Documents.
const mongoose = require("mongoose");

const documentSchema = new mongoose.Schema(
  {
    kind: {
      type: String,
      enum: ["quotation", "receipt", "invoice"],
      required: true,
    },
    sale: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "CreditSale",
      required: true,
    },
    // Snapshot of the buyer at generation time, so old documents stay
    // readable even if the credit sale record is later removed. The
    // phone is the identity; the name is optional
    buyer: {
      firstName: { type: String, default: "" },
      lastName: { type: String, default: "" },
      phone: { type: String, required: true },
    },
    // quotation/invoice: the loan total. receipt: the payment amount
    amount: { type: Number, required: true, min: 0 },
    // The buyer's total remaining balance when this document was made
    balance: { type: Number, required: true, min: 0 },
    url: { type: String, required: true },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    date: { type: Date, default: Date.now },
  },
  { timestamps: true },
);

documentSchema.index({ kind: 1, date: -1 });

module.exports = mongoose.model("Document", documentSchema);

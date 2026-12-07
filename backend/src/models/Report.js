const mongoose = require("mongoose");

// One saved report: the numbers, and where its PDF is stored
const reportSchema = new mongoose.Schema(
  {
    kind: { type: String, default: "daily" },
    // The business day, written as 2026-12-06 (the day it started on at 6 AM)
    day: { type: String, required: true },
    title: { type: String, trim: true },
    from: Date,
    to: Date,
    // The headline numbers, kept so the list can show them without opening the PDF
    revenue: { type: Number, default: 0 },
    cost: { type: Number, default: 0 },
    profit: { type: Number, default: 0 },
    missingCost: { type: Number, default: 0 },
    pieces: { type: Number, default: 0 },
    // The web address of the PDF on Cloudinary
    url: { type: String, required: true },
    savedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true },
);

// One daily report per day. Saving the same day again replaces it
reportSchema.index({ kind: 1, day: 1 }, { unique: true });

module.exports = mongoose.model("Report", reportSchema);

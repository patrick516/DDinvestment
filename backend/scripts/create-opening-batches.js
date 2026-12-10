// One-time migration: every drink that already has stock on the shelf gets
// one "opening batch" at its current cost. From then on each new delivery
// becomes its own batch with its own cost, and sales take from the oldest
// batch first. Safe to run twice: drinks that already have batches are skipped.
//
// Run it once with:  npm run migrate:batches   (from the backend folder)
require("dotenv").config();
const mongoose = require("mongoose");
const Product = require("../src/models/Product");
const StockBatch = require("../src/models/StockBatch");

const run = async () => {
  await mongoose.connect(process.env.MONGODB_URI);
  console.log("Connected. Creating opening batches...");

  const products = await Product.find({ isActive: true });
  let created = 0;
  let skipped = 0;

  for (const p of products) {
    const existing = await StockBatch.countDocuments({ product: p._id });
    if (existing > 0) {
      skipped += 1;
      continue;
    }
    if (p.currentStock <= 0) {
      // Nothing on the shelf: no batch needed, the first delivery creates one
      skipped += 1;
      continue;
    }
    await StockBatch.create({
      product: p._id,
      type: "opening",
      quantity: p.currentStock,
      remaining: p.currentStock,
      costPerBottle: p.costPrice || 0,
      // Dated when the drink was added, so it stays the oldest stock
      date: p.createdAt,
      note: "Opening stock",
    });
    created += 1;
    console.log(
      `  Opening batch: ${p.name} ${p.size} x ${p.currentStock} @ MK ${p.costPrice}`,
    );
  }

  console.log(
    `Done. ${created} opening batch(es) created, ${skipped} drink(s) skipped.`,
  );
  await mongoose.disconnect();
};

run().catch((err) => {
  console.error(err);
  process.exit(1);
});

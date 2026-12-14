// One-time backfill: shot sales made before the system recorded how many
// whole bottles the pool had to open. Replays every shot sale of a drink in
// order through the same formula the sale counter uses, so each old sale
// gets the bottles it really took off the shelf. Needed so a past day's
// stock can be rebuilt accurately.
//
// Run it once with:  npm run backfill:shots   (from the backend folder)
// Safe to run twice: sales that already carry bottlesOpened are only used
// to advance the pool, never rewritten.
require("dotenv").config();
const mongoose = require("mongoose");
const Product = require("../src/models/Product");
const Sale = require("../src/models/Sale");
const shots = require("../src/utils/shots");

const run = async () => {
  await mongoose.connect(process.env.MONGODB_URI);
  console.log("Connected. Replaying shot sales...");

  const products = await Product.find({});
  let fixed = 0;
  let skipped = 0;

  for (const p of products) {
    // Every shot sale of this drink, oldest first, raw so the stored value
    // is visible (hydrated documents would show the schema default instead)
    const sales = await Sale.find({ product: p._id, unit: "shot" })
      .sort({ date: 1, createdAt: 1, _id: 1 })
      .lean();
    if (sales.length === 0) continue;

    const spb = p.shotsPerBottle > 0 ? p.shotsPerBottle : 24;
    // The pool starts empty: the shots feature arrived with openShots at 0
    let pool = 0;

    for (const s of sales) {
      const opens = shots.bottlesToOpen(pool, s.quantity, spb);
      pool += opens * spb - s.quantity;
      if (pool < 0) {
        // The records disagree with themselves; trust the formula and carry
        // on with an empty pool rather than spreading the damage
        console.warn(
          `  Pool went negative on ${p.name} ${p.size}; resetting to 0`,
        );
        pool = 0;
      }
      if (s.bottlesOpened !== undefined && s.bottlesOpened !== null) {
        skipped += 1;
        continue;
      }
      await Sale.updateOne({ _id: s._id }, { $set: { bottlesOpened: opens } });
      fixed += 1;
      if (opens > 0) {
        console.log(
          `  ${p.name} ${p.size}: ${s.quantity} shots opened ${opens} bottle(s)`,
        );
      }
    }
  }

  console.log(`Done. ${fixed} sale(s) backfilled, ${skipped} already set.`);
  await mongoose.disconnect();
};

run().catch((err) => {
  console.error(err);
  process.exit(1);
});

// We need the count model, and the Product model to read and update stock
const StockCount = require("../models/StockCount");
const StockBatch = require("../models/StockBatch");
const Product = require("../models/Product");
const Loss = require("../models/Loss");
const fifo = require("../utils/fifo");
const expectedStock = require("../utils/expectedStock");

// POST /api/stock-count: save the count of one drink
exports.createStockCount = async (req, res) => {
  try {
    // Values sent by the app. Missing numbers become 0
    const { productId } = req.body;
    // The day the count was taken. Defaults to now, so counting today
    // behaves exactly as it always has.
    const date = expectedStock.parseDay(req.body.date);
    if (!date)
      return res.status(400).json({ success: false, message: "Enter a valid date" });
    // Nobody counts the shelf tomorrow
    if (expectedStock.isFutureDay(date))
      return res.status(400).json({
        success: false,
        message: "You cannot count for a future day",
      });

    // How many pieces were counted (accepts quantity or the older bottles field)
    const counted = Number(req.body.quantity) || Number(req.body.bottles) || 0;
    // Why the shelf is short, e.g. "Broken" or her own words
    const note = String(req.body.note || "").trim();

    // Find the drink we are counting
    const product = await Product.findById(productId);
    if (!product)
      return res
        .status(404)
        .json({ success: false, message: "Drink not found" });

    // Counts must be entered oldest first. A later count already fixed the
    // shelf against its own numbers, so slipping an earlier day in behind it
    // would silently rewrite history.
    const later = await StockCount.findOne({
      product: product._id,
      date: { $gt: expectedStock.endOfDay(date) },
    }).select("date");
    if (later)
      return res.status(400).json({
        success: false,
        message: `A stock count after ${date.toLocaleDateString("en-GB")} already exists for this item. Enter counts from the oldest day first.`,
      });

    // What the system should have said on that day. For a count dated today
    // this is just the live stock; for yesterday it undoes everything that
    // happened after the count was taken.
    const expected = await expectedStock.expectedStockAsOf(product, date);
    const difference = counted - expected;
    // How much is missing from the shelf. A surplus is never a shortage.
    const shortage = Math.max(0, expected - counted);
    const surplus = Math.max(0, counted - expected);

    // A shortage is a loss, not a sale, so it must never be saved without a reason
    if (shortage > 0 && !note)
      return res.status(400).json({
        success: false,
        message: "Tell us why the pieces are missing",
      });

    // Missing pieces come out of the oldest batches first, each at that
    // batch's own real cost, so the loss is never overstated or understated
    const batches = await StockBatch.find({
      product: product._id,
      remaining: { $gt: 0 },
    });
    const { allocations, shortfall } = fifo.allocate(batches, shortage);
    let shortageCost = fifo.allocationsCost(allocations);
    // Any piece the batches cannot explain (stock from before batches
    // existed) keeps the old simple cost
    if (shortfall > 0) shortageCost += shortfall * product.costPrice;
    const batchTaken = [];
    for (const a of allocations) {
      const ok = await StockBatch.findOneAndUpdate(
        { _id: a.batch._id, remaining: { $gte: a.quantity } },
        { $inc: { remaining: -a.quantity } },
        { new: true },
      );
      if (!ok) {
        // Somebody sold while we were counting: give back what we took
        await Promise.all(
          batchTaken.map((id) =>
            StockBatch.findByIdAndUpdate(id.batch, {
              $inc: { remaining: id.quantity },
            }),
          ),
        );
        return res.status(400).json({
          success: false,
          message: `Stock for ${product.name} changed while counting. Try again.`,
        });
      }
      batchTaken.push({ batch: a.batch._id, quantity: a.quantity });
    }

    // Save the count record. The loss is kept at cost price, never as money received.
    const count = await StockCount.create({
      product: product._id,
      crates: 0,
      bottles: counted,
      counted,
      expected,
      difference,
      shortage,
      shortageCost,
      allocations: allocations.map((a) => ({
        batch: a.batch._id,
        quantity: a.quantity,
        unitCost: a.unitCost,
      })),
      note,
      // Never book missing stock as revenue or profit
      sold: 0,
      revenue: 0,
      profit: 0,
      costPrice: product.costPrice,
      sellingPrice: product.sellingPrice,
      date,
      createdBy: req.user._id,
    });

    // Extra pieces become their own adjustment batch at the latest cost,
    // so the shelf value stays right after a count
    if (surplus > 0) {
      const latest = await StockBatch.findOne({ product: product._id }).sort({
        date: -1,
        createdAt: -1,
      });
      const adjustmentCost = latest ? latest.costPerBottle : product.costPrice;
      await StockBatch.create({
        product: product._id,
        type: "adjustment",
        quantity: surplus,
        costPerBottle: adjustmentCost,
        note: note || "Found at stock take",
        date,
        createdBy: req.user._id,
      });
      if (adjustmentCost !== product.costPrice) {
        await Product.updateOne(
          { _id: product._id },
          { $set: { costPrice: adjustmentCost } },
        );
      }
    }

    // The shelf is the truth now: move today's stock by the difference the
    // count found. A count dated today lands on the counted number, exactly
    // as before. A count from yesterday only corrects what yesterday's count
    // missed, so bottles sold since then stay sold.
    await Product.updateOne(
      { _id: product._id },
      { $inc: { currentStock: difference } },
    );

    // Lo que falta abre una deuda en el libro de recuperación: la tienda queda
    // pendiente por ese monto a precio de costo, hasta que se vuelva a ganar
    if (shortage > 0 && shortageCost > 0) {
      await Loss.create({
        product: product._id,
        count: count._id,
        quantity: shortage,
        amount: shortageCost,
        reason: note,
        date,
      });
    }

    res.status(201).json({ success: true, data: count });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};

// GET /api/stock-count/expected?productId=...&date=YYYY-MM-DD: what the
// system should have said on that day, so the form can show it before she
// saves a back-dated count
exports.getExpected = async (req, res) => {
  try {
    const { productId } = req.query;
    const date = expectedStock.parseDay(req.query.date);
    if (!productId || !date)
      return res.status(400).json({
        success: false,
        message: "An item and a date are needed",
      });

    const product = await Product.findById(productId).select(
      "name currentStock",
    );
    if (!product)
      return res
        .status(404)
        .json({ success: false, message: "Drink not found" });

    const expected = await expectedStock.expectedStockAsOf(product, date);
    res.json({
      success: true,
      data: {
        expected,
        currentStock: product.currentStock,
        date,
      },
    });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};

exports.getStockCounts = async (req, res) => {
  const filter = {};

  if (req.query.productId) filter.product = req.query.productId;
  if (req.query.from || req.query.to) {
    filter.date = {};
    // from = first moment of that day, to = last moment of that day,
    // both on the shop's own calendar, not UTC
    if (req.query.from) {
      const start = expectedStock.dayStart(req.query.from);
      if (start) filter.date.$gte = start;
    }
    if (req.query.to) {
      const end = expectedStock.endOfDay(expectedStock.parseDay(req.query.to));
      if (end) filter.date.$lte = end;
    }
  }

  const counts = await StockCount.find(filter)
    .populate("product", "name size")
    .sort({ date: -1 });
  res.json({ success: true, data: counts });
};

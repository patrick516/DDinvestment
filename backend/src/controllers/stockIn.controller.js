// We need both models: one to save the delivery, one to raise the stock
const StockIn = require("../models/StockIn");
const StockBatch = require("../models/StockBatch");
const StockCount = require("../models/StockCount");
const Product = require("../models/Product");
const expectedStock = require("../utils/expectedStock");

// POST /api/stock-in: record a delivery
exports.createStockIn = async (req, res) => {
  try {
    // Take the values the app sent. Missing numbers become 0
    const { productId, note } = req.body;
    // The day the delivery arrived. Defaults to now. A past date makes its
    // own FIFO batch from that day, so an old price never mixes with a new one.
    const date = expectedStock.parseDay(req.body.date);
    if (!date)
      return res.status(400).json({ success: false, message: "Enter a valid date" });
    // Nobody receives a delivery tomorrow
    if (expectedStock.isFutureDay(date))
      return res.status(400).json({
        success: false,
        message: "You cannot record a delivery for a future day",
      });
    // How many pieces arrived (accepts quantity or the older bottles field)
    const quantity = Number(req.body.quantity) || Number(req.body.bottles) || 0;

    const product = await Product.findById(productId);
    if (!product)
      return res
        .status(404)
        .json({ success: false, message: "Drink not found" });

    if (quantity < 1) {
      return res.status(400).json({
        success: false,
        message: "Enter at least 1 piece",
      });
    }

    // A count taken after this delivery's day already counted whatever was
    // physically on the shelf, so adding this delivery again would count it
    // twice. Deliveries must be entered before the counts that follow them.
    const laterCount = await StockCount.findOne({
      product: product._id,
      date: { $gt: expectedStock.endOfDay(date) },
    }).select("date");
    if (laterCount)
      return res.status(400).json({
        success: false,
        message: `A stock count on ${laterCount.date.toLocaleDateString("en-GB")} already exists for this item. That count included everything on the shelf, so entering this delivery again would count it twice.`,
      });

    // What this delivery cost per bottle. It is pre-filled with the last cost
    // on the form, so it only changes when the price actually changed.
    const raw = req.body.costPerBottle;
    const costPerBottle =
      raw === undefined || raw === null || raw === ""
        ? product.costPrice
        : Number(raw);
    if (!Number.isFinite(costPerBottle) || costPerBottle < 0) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid cost per bottle",
      });
    }

    // Save the delivery record
    const entry = await StockIn.create({
      product: product._id,
      crates: 0,
      bottles: quantity,
      quantity,
      costPerBottle,
      note,
      date,
      createdBy: req.user._id,
    });

    // Every delivery becomes its own batch, with its own cost. The 3 bottles
    // already on the shelf keep costing what they always cost.
    const batch = await StockBatch.create({
      product: product._id,
      type: "purchase",
      quantity,
      costPerBottle,
      date: entry.date,
      stockIn: entry._id,
      note,
      createdBy: req.user._id,
    });

    // Add the quantity to the drink's stock. $inc adds safely, even if two
    // phones save at once. costPrice follows the newest delivery, and is
    // only used as the "last cost" the form is pre-filled with.
    const updated = await Product.findByIdAndUpdate(
      product._id,
      { $inc: { currentStock: quantity }, $set: { costPrice: costPerBottle } },
      { new: true },
    );

    res.status(201).json({
      success: true,
      data: { entry, batch, currentStock: updated.currentStock },
    });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};

// GET /api/stock-in?from=2026-12-01&to=2026-12-05: list deliveries, with an optional date filter
exports.getStockIns = async (req, res) => {
  const filter = {};
  if (req.query.from || req.query.to) {
    filter.date = {};
    // from = first moment of that day, to = last moment of that day
    if (req.query.from) {
      const start = expectedStock.dayStart(req.query.from);
      if (start) filter.date.$gte = start;
    }
    if (req.query.to) {
      const end = expectedStock.endOfDay(expectedStock.parseDay(req.query.to));
      if (end) filter.date.$lte = end;
    }
  }
  // populate swaps the product id for the drink's name and size. Newest first
  const entries = await StockIn.find(filter)
    .populate("product", "name size")
    .sort({ date: -1 });
  res.json({ success: true, data: entries });
};

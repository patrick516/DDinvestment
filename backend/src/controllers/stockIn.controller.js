// We need both models: one to save the delivery, one to raise the stock
const StockIn = require("../models/StockIn");
const StockBatch = require("../models/StockBatch");
const Product = require("../models/Product");

// POST /api/stock-in: record a delivery
exports.createStockIn = async (req, res) => {
  try {
    // Take the values the app sent. Missing numbers become 0
    const { productId, note, date } = req.body;
    // How many pieces arrived (accepts quantity or the older bottles field)
    const quantity = Number(req.body.quantity) || Number(req.body.bottles) || 0;

    const product = await Product.findById(productId);
    if (!product)
      return res
        .status(404)
        .json({ success: false, message: "Drink not found" });

    if (quantity < 1) {
      return res
        .status(400)
        .json({ success: false, message: "Enter at least 1 piece" });
    }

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
    // from = start of that day
    if (req.query.from) filter.date.$gte = new Date(req.query.from);
    if (req.query.to) {
      // to = end of that day, so the last day is included
      const end = new Date(req.query.to);
      end.setHours(23, 59, 59, 999);
      filter.date.$lte = end;
    }
  }
  // populate swaps the product id for the drink's name and size. Newest first
  const entries = await StockIn.find(filter)
    .populate("product", "name size")
    .sort({ date: -1 });
  res.json({ success: true, data: entries });
};

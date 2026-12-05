// We need both models: one to save the delivery, one to raise the stock
const StockIn = require("../models/StockIn");
const Product = require("../models/Product");

// POST /api/stock-in: record a delivery
exports.createStockIn = async (req, res) => {
  try {
    // Take the values the app sent. Missing numbers become 0
    const { productId, note, date } = req.body;
    const crates = Number(req.body.crates) || 0;
    const bottles = Number(req.body.bottles) || 0;

    // Find the drink, we need its bottlesPerCrate
    const product = await Product.findById(productId);
    if (!product)
      return res
        .status(404)
        .json({ success: false, message: "Drink not found" });

    // Convert crates + bottles into single bottles
    const quantity = crates * product.bottlesPerCrate + bottles;
    if (quantity < 1) {
      return res
        .status(400)
        .json({ success: false, message: "Enter at least 1 bottle or crate" });
    }

    // Save the delivery record
    const entry = await StockIn.create({
      product: product._id,
      crates,
      bottles,
      quantity,
      note,
      date,
    });

    // Add the quantity to the drink's stock. $inc adds safely, even if two phones save at once
    const updated = await Product.findByIdAndUpdate(
      product._id,
      { $inc: { currentStock: quantity } },
      { new: true },
    );

    res
      .status(201)
      .json({
        success: true,
        data: { entry, currentStock: updated.currentStock },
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

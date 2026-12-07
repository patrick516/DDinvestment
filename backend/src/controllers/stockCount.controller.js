// We need the count model, and the Product model to read and update stock
const StockCount = require("../models/StockCount");
const Product = require("../models/Product");

// POST /api/stock-count: save the count of one drink
exports.createStockCount = async (req, res) => {
  try {
    // Values sent by the app. Missing numbers become 0
    const { productId, date } = req.body;
    const crates = Number(req.body.crates) || 0;
    const bottles = Number(req.body.bottles) || 0;
    // Why the shelf is short, e.g. "Broken" or her own words
    const note = String(req.body.note || "").trim();

    // Find the drink we are counting
    const product = await Product.findById(productId);
    if (!product)
      return res
        .status(404)
        .json({ success: false, message: "Drink not found" });

    // Convert crates + loose pieces into single bottles
    const counted = crates * product.bottlesPerCrate + bottles;
    const expected = product.currentStock;
    const difference = counted - expected;
    // How much is missing from the shelf. A surplus is never a shortage.
    const shortage = Math.max(0, expected - counted);

    // A shortage is a loss, not a sale, so it must never be saved without a reason
    if (shortage > 0 && !note)
      return res.status(400).json({
        success: false,
        message: "Tell us why the pieces are missing",
      });

    // Save the count record. The loss is kept at cost price, never as money received.
    const count = await StockCount.create({
      product: product._id,
      crates,
      bottles,
      counted,
      expected,
      difference,
      shortage,
      shortageCost: shortage * product.costPrice,
      note,
      // Never book missing stock as revenue or profit
      sold: 0,
      revenue: 0,
      profit: 0,
      costPrice: product.costPrice,
      sellingPrice: product.sellingPrice,
      date,
    });
    // The shelf is the truth now: stock becomes whatever was counted
    product.currentStock = counted;
    await product.save();

    res.status(201).json({ success: true, data: count });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};

exports.getStockCounts = async (req, res) => {
  const filter = {};

  if (req.query.productId) filter.product = req.query.productId;
  if (req.query.from || req.query.to) {
    filter.date = {};

    if (req.query.from) filter.date.$gte = new Date(req.query.from);
    if (req.query.to) {
      const end = new Date(req.query.to);
      end.setHours(23, 59, 59, 999);
      filter.date.$lte = end;
    }
  }

  const counts = await StockCount.find(filter)
    .populate("product", "name size")
    .sort({ date: -1 });
  res.json({ success: true, data: counts });
};

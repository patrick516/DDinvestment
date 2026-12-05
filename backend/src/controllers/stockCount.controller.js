// We need the count model, and the Product model to read and update stock
const StockCount = require("../models/StockCount");
const Product = require("../models/Product");

// POST /api/stock-count: save the count of one drink
exports.createStockCount = async (req, res) => {
  try {
    // Values sent by the app. Missing numbers become 0
    const { productId, note, date } = req.body;
    const crates = Number(req.body.crates) || 0;
    const bottles = Number(req.body.bottles) || 0;

    // Find the drink we are counting
    const product = await Product.findById(productId);
    if (!product)
      return res
        .status(404)
        .json({ success: false, message: "Drink not found" });

    // Convert crates + bottles into single bottles
    const counted = crates * product.bottlesPerCrate + bottles;
    const expected = product.currentStock;
    const difference = counted - expected;
    const sold = Math.max(0, expected - counted);
    const revenue = sold * product.sellingPrice;
    const profit = sold * (product.sellingPrice - product.costPrice);

    // Save the count record
    const count = await StockCount.create({
      product: product._id,
      crates,
      bottles,
      counted,
      expected,
      difference,
      sold,
      costPrice: product.costPrice,
      sellingPrice: product.sellingPrice,
      revenue,
      profit,
      note,
      date,
    });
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

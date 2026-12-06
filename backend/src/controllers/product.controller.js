const Product = require("../models/Product");

// Turn database errors into short messages for the app
const handleError = (err, res) => {
  if (err.code === 11000) {
    return res.status(400).json({
      success: false,
      message: "This drink or barcode already exists",
    });
  }
  return res.status(400).json({ success: false, message: err.message });
};

// POST /api/products: add a new drink
exports.createProduct = async (req, res) => {
  try {
    const data = { ...req.body };
    // An empty barcode must not be saved, or two drinks would clash
    if (!data.barcode) delete data.barcode;
    if (
      data.image &&
      !String(data.image).startsWith("https://res.cloudinary.com/")
    )
      delete data.image;
    const product = await Product.create(data);
    res.status(201).json({ success: true, data: product });
  } catch (err) {
    handleError(err, res);
  }
};

// GET /api/products?q=carl: list drinks, optionally search by name
exports.getProducts = async (req, res) => {
  const filter = { isActive: true };
  if (req.query.q) {
    const safe = req.query.q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    filter.name = new RegExp(safe, "i");
  }
  const products = await Product.find(filter).sort({ name: 1 });
  res.json({ success: true, data: products });
};

// GET /api/products/barcode/:code: find a drink by a scanned barcode
exports.getByBarcode = async (req, res) => {
  const product = await Product.findOne({
    barcode: req.params.code,
    isActive: true,
  });
  if (!product)
    return res
      .status(404)
      .json({ success: false, message: "Barcode not linked yet" });
  res.json({ success: true, data: product });
};

// PUT /api/products/:id: change a drink, e.g. link a barcode or change price
exports.updateProduct = async (req, res) => {
  try {
    const data = { ...req.body };
    if (!data.barcode) delete data.barcode;
    if (
      data.image &&
      !String(data.image).startsWith("https://res.cloudinary.com/")
    )
      delete data.image;
    const product = await Product.findByIdAndUpdate(req.params.id, data, {
      new: true,
      runValidators: true,
    });
    if (!product)
      return res
        .status(404)
        .json({ success: false, message: "Drink not found" });
    res.json({ success: true, data: product });
  } catch (err) {
    handleError(err, res);
  }
};

// GET /api/products/low-stock: drinks at or below their low stock level
exports.getLowStock = async (req, res) => {
  const products = await Product.find({
    isActive: true,
    $expr: { $lte: ["$currentStock", "$lowStockLevel"] },
  }).sort({ currentStock: 1 });
  res.json({ success: true, count: products.length, data: products });
};

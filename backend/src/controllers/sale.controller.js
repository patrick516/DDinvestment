const mongoose = require("mongoose");
const Sale = require("../models/Sale");
const Product = require("../models/Product");

// POST /api/sales: sell one or many items in one checkout
exports.createSale = async (req, res) => {
  // The app sends: { items: [{ productId, quantity }, ...] }
  const items = Array.isArray(req.body.items) ? req.body.items : [];
  if (items.length === 0) {
    return res
      .status(400)
      .json({ success: false, message: "Add at least one item" });
  }

  // Add up the quantity per item, in case the same item appears twice
  const wanted = new Map();
  for (const item of items) {
    const quantity = Math.floor(Number(item.quantity));
    if (!mongoose.isValidObjectId(item.productId) || !(quantity >= 1)) {
      return res
        .status(400)
        .json({
          success: false,
          message: "Each item needs a quantity of 1 or more",
        });
    }
    const id = String(item.productId);
    wanted.set(id, (wanted.get(id) || 0) + quantity);
  }

  // Items whose stock we already reduced, kept so we can undo if a later one fails
  const taken = [];
  try {
    for (const [id, quantity] of wanted) {
      // One safe step: reduce the stock only if there is enough of it
      const product = await Product.findOneAndUpdate(
        { _id: id, isActive: true, currentStock: { $gte: quantity } },
        { $inc: { currentStock: -quantity } },
        { new: true },
      );
      if (!product) {
        const missing = await Product.findById(id);
        throw new Error(
          `Not enough stock for ${missing ? missing.name : "an item"}`,
        );
      }
      taken.push({ product, quantity });
    }

    // Everything was available: save one sale record per item
    const batch = new mongoose.Types.ObjectId();
    const sales = await Sale.insertMany(
      taken.map(({ product, quantity }) => ({
        product: product._id,
        quantity,
        unitPrice: product.sellingPrice,
        costPrice: product.costPrice,
        total: quantity * product.sellingPrice,
        profit: quantity * (product.sellingPrice - product.costPrice),
        batch,
        soldBy: req.user._id,
      })),
    );
    const total = sales.reduce((sum, s) => sum + s.total, 0);
    res.status(201).json({ success: true, total, data: sales });
  } catch (err) {
    // Something failed: put back the stock we already took
    await Promise.all(
      taken.map(({ product, quantity }) =>
        Product.findByIdAndUpdate(product._id, {
          $inc: { currentStock: quantity },
        }),
      ),
    );
    res.status(400).json({ success: false, message: err.message });
  }
};

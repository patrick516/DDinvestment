const mongoose = require("mongoose");
const Sale = require("../models/Sale");
const Product = require("../models/Product");
const User = require("../models/User");
const recovery = require("../utils/recovery");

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
      return res.status(400).json({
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
    // Si este precio está inflado para recuperar una pérdida, cada pieza que
    // sale devuelve ese recargo al libro, empezando por la pérdida más vieja
    for (const { product, quantity } of taken) {
      const plan = product.recovery;
      if (!plan || !plan.active || !(plan.uplift > 0)) continue;
      await recovery.credit(product._id, plan.uplift * quantity);
      // Ya no queda nada por recuperar: el precio vuelve al normal solo
      await recovery.settle(product._id);
    }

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

// GET /api/sales/by-seller?from=...: sales per person, for the owner
exports.bySeller = async (req, res) => {
  try {
    const from = req.query.from
      ? new Date(req.query.from)
      : new Date(Date.now() - 24 * 60 * 60 * 1000);
    const to = req.query.to ? new Date(req.query.to) : new Date();
    if (isNaN(from) || isNaN(to)) {
      return res.status(400).json({ success: false, message: "Invalid date" });
    }
    const rows = await Sale.aggregate([
      { $match: { date: { $gte: from, $lte: to } } },
      {
        $group: {
          _id: "$soldBy",
          revenue: { $sum: "$total" },
          pieces: { $sum: "$quantity" },
          batches: { $addToSet: "$batch" },
        },
      },
      { $sort: { revenue: -1 } },
    ]);
    const users = await User.find({
      _id: { $in: rows.map((r) => r._id) },
    }).select("firstName lastName");
    const names = new Map(
      users.map((u) => [String(u._id), `${u.firstName} ${u.lastName}`]),
    );
    res.json({
      success: true,
      data: rows.map((r) => ({
        userId: String(r._id),
        name: names.get(String(r._id)) || "Removed user",
        revenue: r.revenue,
        pieces: r.pieces,
        sales: r.batches.length,
      })),
    });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};

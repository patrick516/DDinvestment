const Product = require("../models/Product");
const StockIn = require("../models/StockIn");
const StockBatch = require("../models/StockBatch");
const { stockCost, loadStockBatches } = require("../utils/stockValue");
const recovery = require("../utils/recovery");
const { getLowStockThreshold } = require("../utils/settings");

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
    // The open shot pool only ever changes when a bottle is opened or a
    // shot is sold, never through the item form
    delete data.openShots;
    delete data.shotLayers;
    // Opening quantity from the form becomes the starting stock right away
    let opening = 0;
    if ("quantity" in data) {
      const qty = Number(data.quantity);
      opening = Number.isFinite(qty) && qty > 0 ? Math.floor(qty) : 0;
      delete data.quantity;
    }
    data.currentStock = opening;
    // An empty barcode must not be saved, or two drinks would clash
    if (!data.barcode) delete data.barcode;
    if (
      data.image &&
      !String(data.image).startsWith("https://res.cloudinary.com/")
    )
      delete data.image;

    // A deleted drink still holds its place in the unique name and barcode
    // indexes, so re-adding it must bring the old record back to life
    // instead of failing with "already exists"
    const ghost = await Product.findOne({
      isActive: false,
      $or: [
        { name: data.name, size: data.size || "" },
        ...(data.barcode ? [{ barcode: data.barcode }] : []),
      ],
    });

    let product;
    if (ghost) {
      // Reactivate first: if the new details clash with a live drink the
      // index refuses and nothing has been touched yet
      product = await Product.findByIdAndUpdate(
        ghost._id,
        { ...data, isActive: true },
        { new: true, runValidators: true },
      );
      // The old entry is void: whatever it claimed to hold is replaced by
      // the opening stock she just typed. Sales already made stay on record.
      await StockBatch.updateMany(
        { product: ghost._id, remaining: { $gt: 0 } },
        { $set: { remaining: 0 } },
      );
    } else {
      product = await Product.create(data);
    }

    // Opening stock also counts as a delivery, so reports stay consistent,
    // and it becomes its own batch at the cost the owner typed
    if (opening > 0) {
      const entry = await StockIn.create({
        product: product._id,
        crates: 0,
        bottles: opening,
        quantity: opening,
        costPerBottle: product.costPrice,
        note: "Opening stock",
        createdBy: req.user._id,
      });
      await StockBatch.create({
        product: product._id,
        type: "opening",
        quantity: opening,
        costPerBottle: product.costPrice,
        date: entry.date,
        stockIn: entry._id,
        note: "Opening stock",
        createdBy: req.user._id,
      });
    }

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

  // Si una ventana de precios ya venció, se devuelve el precio normal aquí mismo
  for (const product of products) await recovery.revertIfDue(product);

  // What the shelf stock really cost, counted batch by batch. Owners see it
  // (attendants get it stripped by hideCost) so the profit preview on the
  // Sell screen uses the real cost, not just the last delivery's price.
  const batchMap = await loadStockBatches(products.map((p) => p._id));
  res.json({
    success: true,
    data: products.map((p) => ({
      ...p.toObject(),
      stockCost: stockCost(p, batchMap.get(String(p._id))),
    })),
  });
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
    // The open shot pool only ever changes when a bottle is opened or a
    // shot is sold, never through the item form
    delete data.openShots;
    delete data.shotLayers;
    if (!data.barcode) delete data.barcode;
    if (
      data.image &&
      !String(data.image).startsWith("https://res.cloudinary.com/")
    )
      delete data.image;
    const before = await Product.findById(req.params.id);
    if (!before)
      return res
        .status(404)
        .json({ success: false, message: "Drink not found" });

    const product = await Product.findByIdAndUpdate(req.params.id, data, {
      new: true,
      runValidators: true,
    });

    // Un precio escrito a mano toma el control: el plan de recuperación deja de
    // manejar este precio, pero no se revierte nada, el precio nuevo se queda
    if (before.recovery && before.recovery.active && "sellingPrice" in data) {
      const inflado =
        Number(before.recovery.basePrice) + Number(before.recovery.uplift);
      if (Number(data.sellingPrice) !== inflado) {
        await Product.updateOne(
          { _id: product._id },
          { $unset: { recovery: "" } },
        );
        if (typeof product.set === "function")
          product.set("recovery", undefined);
      }
    }

    res.json({ success: true, data: product });
  } catch (err) {
    handleError(err, res);
  }
};

// DELETE /api/products/:id: take a wrongly added drink off the system
exports.deleteProduct = async (req, res) => {
  try {
    const product = await Product.findById(req.params.id);
    if (!product)
      return res
        .status(404)
        .json({ success: false, message: "Drink not found" });

    // Hide, never destroy: sales, counts and deliveries keep the name and
    // stay in the reports, but the drink disappears from every list, the
    // search and the scanner. Re-adding the same name or barcode later
    // brings this record back to life.
    await Product.updateOne(
      { _id: product._id },
      { $set: { isActive: false }, $unset: { recovery: "" } },
    );

    res.json({
      success: true,
      data: { ...product.toObject(), isActive: false },
    });
  } catch (err) {
    handleError(err, res);
  }
};

// GET /api/products/low-stock: drinks at or below the shop-wide low stock level
exports.getLowStock = async (req, res) => {
  const threshold = await getLowStockThreshold();
  const products = await Product.find({
    isActive: true,
    currentStock: { $lte: threshold },
  }).sort({ currentStock: 1 });
  res.json({
    success: true,
    count: products.length,
    threshold,
    data: products,
  });
};

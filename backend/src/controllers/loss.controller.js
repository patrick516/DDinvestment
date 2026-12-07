const Loss = require("../models/Loss");
const Product = require("../models/Product");
const recovery = require("../utils/recovery");

// Cerrar una pérdida ya saldada, o avisar que algo no cuadra
const fail = (res, status, message) =>
  res.status(status).json({ success: false, message });

// GET /api/losses: el libro de pérdidas, lo que aún se debe y los planes activos
exports.list = async (req, res) => {
  try {
    // Primero se devuelven los precios cuya ventana ya venció, para no
    // reportar como "activa" una alza que debió terminar ayer
    const running = await Product.find({ "recovery.active": true });
    for (const product of running) await recovery.revertIfDue(product);

    const entries = await Loss.find()
      .populate("product", "name size image")
      .sort({ date: -1 })
      .limit(100);

    // Los totales salen de todo el libro, no solo de las 100 filas de arriba
    const grouped = await Loss.aggregate([
      {
        $group: {
          _id: "$status",
          amount: { $sum: "$amount" },
          recovered: { $sum: "$recovered" },
          count: { $sum: 1 },
        },
      },
    ]);

    const totals = { open: 0, recovered: 0, closed: 0, openCount: 0 };
    for (const group of grouped) {
      totals.recovered += group.recovered;
      if (group._id === "open") {
        totals.open += group.amount - group.recovered;
        totals.openCount = group.count;
      } else {
        totals.closed = group.count;
      }
    }

    const plans = await Product.find({ "recovery.active": true })
      .select("name size image sellingPrice recovery")
      .sort({ name: 1 });

    res.json({
      success: true,
      totals,
      entries,
      plans: plans.map((p) => ({
        productId: p._id,
        name: p.name,
        size: p.size,
        image: p.image,
        sellingPrice: p.sellingPrice,
        basePrice: p.recovery.basePrice,
        uplift: p.recovery.uplift,
        startedAt: p.recovery.startedAt,
        endsAt: p.recovery.endsAt,
      })),
    });
  } catch (err) {
    fail(res, 400, err.message);
  }
};

// POST /api/losses/:id/credit  { amount, via }  dinero que ya volvió por otra vía
exports.credit = async (req, res) => {
  try {
    const amount = Number(req.body.amount);
    if (!(amount > 0))
      return fail(res, 400, "Enter how much came back to the shop");

    const loss = await Loss.findById(req.params.id);
    if (!loss) return fail(res, 404, "Loss not found");
    if (loss.status !== "open")
      return fail(res, 400, "This loss is already closed");

    loss.recovered = Math.min(loss.amount, loss.recovered + amount);
    if (loss.recovered >= loss.amount) {
      loss.status = "closed";
      loss.closedVia = "supplier claim";
      loss.closedAt = new Date();
    }
    await loss.save();

    // Si eso era todo lo que faltaba en la bebida, el precio vuelve al normal
    await recovery.settle(loss.product);

    res.json({ success: true, data: loss });
  } catch (err) {
    fail(res, 400, err.message);
  }
};

// POST /api/losses/:id/close  cerrar sin recuperar nada: se acepta la pérdida
exports.close = async (req, res) => {
  try {
    const loss = await Loss.findById(req.params.id);
    if (!loss) return fail(res, 404, "Loss not found");
    if (loss.status !== "open")
      return fail(res, 400, "This loss is already closed");

    loss.status = "closed";
    loss.closedVia = "accepted";
    loss.closedAt = new Date();
    await loss.save();

    await recovery.settle(loss.product);

    res.json({ success: true, data: loss });
  } catch (err) {
    fail(res, 400, err.message);
  }
};

// POST /api/losses/:id/recovery  { uplift, endDate }
// Sube el precio de la bebida para que cada pieza devuelva parte de la deuda
exports.startRecovery = async (req, res) => {
  try {
    const loss = await Loss.findById(req.params.id);
    if (!loss) return fail(res, 404, "Loss not found");
    if (loss.status !== "open")
      return fail(res, 400, "That loss is already closed");

    const uplift = Number(req.body.uplift);
    if (!(uplift > 0))
      return fail(res, 400, "How much do you want to add to the price?");

    const product = await Product.findById(loss.product);
    if (!product) return fail(res, 404, "Drink not found");

    // Una ventana vieja se cierra antes de mirar si ya hay un plan corriendo
    await recovery.revertIfDue(product);
    if (product.recovery && product.recovery.active)
      return fail(
        res,
        400,
        "This drink is already priced higher to recover a loss",
      );

    let endsAt = null;
    if (req.body.endDate) {
      const parsed = new Date(req.body.endDate);
      if (Number.isNaN(parsed.getTime()))
        return fail(res, 400, "That end date is not a real date");
      // El campo llega sin hora: se toma el final de ese día
      parsed.setHours(23, 59, 59, 999);
      if (parsed.getTime() <= Date.now())
        return fail(res, 400, "The end date must be in the future");
      endsAt = parsed;
    }

    const basePrice = product.sellingPrice;
    await Product.updateOne(
      { _id: product._id },
      {
        $set: {
          "recovery.active": true,
          "recovery.basePrice": basePrice,
          "recovery.uplift": uplift,
          "recovery.startedAt": new Date(),
          "recovery.endsAt": endsAt,
          sellingPrice: basePrice + uplift,
        },
      },
    );

    res.status(201).json({
      success: true,
      data: {
        productId: product._id,
        name: product.name,
        size: product.size,
        basePrice,
        sellingPrice: basePrice + uplift,
        uplift,
        startedAt: new Date(),
        endsAt,
      },
    });
  } catch (err) {
    fail(res, 400, err.message);
  }
};

// POST /api/losses/revert/:productId  volver al precio normal sin esperar
exports.endRecovery = async (req, res) => {
  try {
    const product = await Product.findById(req.params.productId);
    if (!product || !product.recovery || !product.recovery.active)
      return fail(res, 400, "No price recovery is running on this drink");

    await recovery.revert(product);
    res.json({ success: true, data: product });
  } catch (err) {
    fail(res, 400, err.message);
  }
};

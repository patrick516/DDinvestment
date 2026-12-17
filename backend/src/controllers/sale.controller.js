const mongoose = require("mongoose");
const Sale = require("../models/Sale");
const Product = require("../models/Product");
const StockBatch = require("../models/StockBatch");
const User = require("../models/User");
const CreditSale = require("../models/CreditSale");
const fifo = require("../utils/fifo");
const shots = require("../utils/shots");
const recovery = require("../utils/recovery");
const { normalizePhone, isPhone } = require("../utils/whatsapp");
const { issueDocument } = require("../utils/issue");
const { dayStartFor } = require("../utils/shopTime");

// Turn an $inc object into its opposite, so a failure can give everything back
const invert = (inc) =>
  Object.fromEntries(Object.entries(inc).map(([k, v]) => [k, -v]));

// Take `quantity` pieces from the oldest batches, exactly like the shelf
// works, so the sale remembers what those pieces really cost. Stock that
// predates batches gets an opening batch created on the fly: a sale never
// blocks, and the cost is never guessed twice.
const takeFromBatches = async (product, quantity) => {
  let batches = await StockBatch.find({
    product: product._id,
    remaining: { $gt: 0 },
  });
  if (batches.length === 0) {
    await StockBatch.updateOne(
      { product: product._id, type: "opening" },
      {
        $setOnInsert: {
          product: product._id,
          type: "opening",
          quantity: product.currentStock + quantity,
          remaining: product.currentStock + quantity,
          costPerBottle: product.costPrice,
          date: product.createdAt,
          note: "Opening stock",
        },
      },
      { upsert: true },
    );
    batches = await StockBatch.find({
      product: product._id,
      remaining: { $gt: 0 },
    });
  }
  const { allocations, shortfall } = fifo.allocate(batches, quantity);
  if (shortfall > 0) {
    // Batches and the stock counter disagree: never sell at a guessed
    // cost. The owner runs a stock take and the records line up again.
    throw new Error(
      `Stock records for ${product.name} are out of date. Run a stock take.`,
    );
  }
  return allocations;
};

// POST /api/sales: sell one or many items in one checkout
exports.createSale = async (req, res) => {
  // The app sends: { items: [{ productId, quantity, unit? }, ...] }
  // unit is "bottle" (the default) or "shot"
  const items = Array.isArray(req.body.items) ? req.body.items : [];
  if (items.length === 0) {
    return res
      .status(400)
      .json({ success: false, message: "Add at least one item" });
  }

  // Add up the quantity per item and unit, in case the same item appears twice
  const wanted = new Map();
  for (const item of items) {
    const quantity = Math.floor(Number(item.quantity));
    if (!mongoose.isValidObjectId(item.productId) || !(quantity >= 1)) {
      return res.status(400).json({
        success: false,
        message: "Each item needs a quantity of 1 or more",
      });
    }
    const unit = item.unit === "shot" ? "shot" : "bottle";
    const key = `${item.productId}:${unit}`;
    const prev = wanted.get(key);
    if (prev) prev.quantity += quantity;
    else
      wanted.set(key, {
        productId: String(item.productId),
        unit,
        quantity,
      });
  }

  // Optional: goods taken on loan. The buyer block is validated before
  // anything leaves the shelf, so a bad phone never half-sells.
  const buyerRaw = req.body.buyer;
  let buyer = null;
  if (buyerRaw) {
    const firstName = String(buyerRaw.firstName || "").trim();
    const lastName = String(buyerRaw.lastName || "").trim();
    const phone = normalizePhone(buyerRaw.phone);
    if (!firstName)
      return res
        .status(400)
        .json({ success: false, message: "Enter the buyer's first name" });
    if (!isPhone(phone))
      return res.status(400).json({
        success: false,
        message: "Enter a valid phone number for the buyer",
      });
    buyer = { firstName, lastName, phone };
  }

  // Optional: how much the customer actually handed over right now.
  // Absent = the old behaviour (a plain cash sale, or a full loan when a
  // buyer is given). Anything below the total turns the rest into a debt.
  const raw = req.body.received;
  let received = null;
  if (raw !== undefined && raw !== null && raw !== "") {
    received = Number(raw);
    if (!Number.isFinite(received) || received < 0)
      return res.status(400).json({
        success: false,
        message: "Enter how much they paid as zero or more",
      });
  }

  // Everything we changed, kept so a failure can give it all back:
  // the sale lines to save, the product stock, the batch counters, the pool
  const lines = [];
  const stockTaken = [];
  const batchTaken = [];
  const poolTaken = [];

  // Give everything back: the pool, then the batches, then the stock
  const undo = async () => {
    await Promise.all(
      poolTaken.map((p) =>
        Product.findOneAndUpdate(
          { _id: p.id, openShots: p.now },
          {
            $set: {
              openShots: p.was.openShots,
              shotLayers: p.was.shotLayers,
            },
          },
        ),
      ),
    );
    await Promise.all(
      batchTaken.map((b) =>
        StockBatch.findByIdAndUpdate(b.id, { $inc: invert(b.inc) }),
      ),
    );
    await Promise.all(
      stockTaken.map((s) =>
        Product.findByIdAndUpdate(s.id, {
          $inc: { currentStock: s.quantity },
        }),
      ),
    );
  };
  // Forget an attempt that was already given back
  const forget = () => {
    lines.length = 0;
    stockTaken.length = 0;
    batchTaken.length = 0;
    poolTaken.length = 0;
  };

  // Sell every line of this checkout, oldest batch first
  const runItems = async () => {
    for (const { productId, unit, quantity } of wanted.values()) {
      if (unit === "shot") {
        // ---- Shots: use the open pool first, open bottles when it runs dry
        const read = await Product.findOne({ _id: productId, isActive: true });
        if (!read) throw new Error("Item not found");
        const spb = read.shotsPerBottle > 0 ? read.shotsPerBottle : 24;
        const pool = read.openShots || 0;
        if (pool + read.currentStock * spb < quantity) {
          throw new Error(`Not enough stock for ${read.name}`);
        }

        // How many whole bottles the pool needs, opened from the oldest batch
        let openedLayers = [];
        const opens = shots.bottlesToOpen(pool, quantity, spb);
        if (opens > 0) {
          const reserved = await Product.findOneAndUpdate(
            { _id: productId, isActive: true, currentStock: { $gte: opens } },
            { $inc: { currentStock: -opens } },
            { new: true },
          );
          if (!reserved) throw new Error(`Not enough stock for ${read.name}`);
          stockTaken.push({ id: read._id, quantity: opens });
          const allocations = await takeFromBatches(reserved, opens);
          for (const a of allocations) {
            const inc = { remaining: -a.quantity };
            const ok = await StockBatch.findOneAndUpdate(
              { _id: a.batch._id, remaining: { $gte: a.quantity } },
              { $inc: inc },
              { new: true },
            );
            if (!ok) {
              throw new Error(
                `Stock for ${read.name} changed while selling. Try again.`,
              );
            }
            batchTaken.push({ id: a.batch._id, inc });
          }
          openedLayers = shots.layersFromBottles(allocations, spb);
        }

        // The pool as it is right now, plus the bottles just opened
        const fresh = await Product.findById(productId).select(
          "openShots shotLayers",
        );
        const before = {
          openShots: fresh.openShots || 0,
          shotLayers: fresh.shotLayers || [],
        };
        const layers = [...before.shotLayers, ...openedLayers];
        const drawn = shots.drawFromLayers(layers, quantity);
        const openedNow = openedLayers.reduce((n, l) => n + l.shots, 0);
        const afterPool = before.openShots + openedNow - quantity;
        if (drawn.shortfall > 0 || afterPool < 0) {
          // Somebody else was pouring at the same time
          throw new Error(
            `Stock for ${read.name} changed while selling. Try again.`,
          );
        }
        // One safe step: change the pool only if it is still what we read.
        // Items saved before the shots feature have no openShots stored at
        // all, and MongoDB does not match {openShots: 0} against a missing
        // field, so an absent field must count as an empty pool too.
        const updated = await Product.findOneAndUpdate(
          {
            _id: productId,
            $or: [
              { openShots: before.openShots },
              ...(before.openShots === 0
                ? [{ openShots: { $exists: false } }]
                : []),
            ],
          },
          { $set: { openShots: afterPool, shotLayers: drawn.layers } },
          { new: true },
        );
        if (!updated) {
          throw new Error(
            `Stock for ${read.name} changed while selling. Try again.`,
          );
        }
        poolTaken.push({
          id: read._id,
          now: afterPool,
          // Plain copies: a rollback must never write back live documents
          was: {
            openShots: before.openShots,
            shotLayers: before.shotLayers.map((l) =>
              l && typeof l.toObject === "function" ? l.toObject() : l,
            ),
          },
        });

        // The bottles these shots came from record what they earned
        const byBatch = new Map();
        for (const c of drawn.consumed) {
          const key = String(c.batch);
          const g = byBatch.get(key) || { batch: c.batch, shots: 0, cogs: 0 };
          g.shots += c.shots;
          g.cogs += c.shots * c.unitCost;
          byBatch.set(key, g);
        }
        for (const g of byBatch.values()) {
          const inc = {
            soldShots: g.shots,
            revenue: g.shots * (read.shotPrice || 0),
            cogs: g.cogs,
          };
          const ok = await StockBatch.findOneAndUpdate(
            { _id: g.batch },
            { $inc: inc },
            { new: true },
          );
          if (!ok) {
            throw new Error(
              `Stock for ${read.name} changed while selling. Try again.`,
            );
          }
          batchTaken.push({ id: g.batch, inc });
        }
        lines.push({
          product: read,
          unit,
          quantity,
          // Whole bottles this sale took off the shelf to keep the pool
          // pouring. Recorded so a past day's stock can be rebuilt.
          bottlesOpened: opens,
          allocations: drawn.consumed.map((c) => ({
            batch: { _id: c.batch },
            quantity: c.shots,
            unitCost: c.unitCost,
          })),
          cogs: shots.shotsCost(drawn.consumed),
        });
        continue;
      }

      // ---- Whole bottles: reduce the stock only if there is enough of it
      const product = await Product.findOneAndUpdate(
        { _id: productId, isActive: true, currentStock: { $gte: quantity } },
        { $inc: { currentStock: -quantity } },
        { new: true },
      );
      if (!product) {
        const missing = await Product.findById(productId);
        throw new Error(
          `Not enough stock for ${missing ? missing.name : "an item"}`,
        );
      }
      stockTaken.push({ id: product._id, quantity });

      const allocations = await takeFromBatches(product, quantity);
      const cogs = fifo.allocationsCost(allocations);
      for (const a of allocations) {
        const inc = {
          remaining: -a.quantity,
          soldBottles: a.quantity,
          cogs: a.quantity * a.unitCost,
          revenue: a.quantity * product.sellingPrice,
        };
        const ok = await StockBatch.findOneAndUpdate(
          { _id: a.batch._id, remaining: { $gte: a.quantity } },
          { $inc: inc },
          { new: true },
        );
        if (!ok) {
          throw new Error(
            `Stock for ${product.name} changed while selling. Try again.`,
          );
        }
        batchTaken.push({ id: a.batch._id, inc });
      }
      lines.push({ product, unit, quantity, allocations, cogs });
    }
  };

  try {
    // Two phones can pour at the same moment: the loser gives everything
    // back and starts over with fresh numbers, so the shopkeeper never
    // sees "Try again" for a race that lasted milliseconds.
    let saved = false;
    for (let attempt = 1; attempt <= 3 && !saved; attempt++) {
      forget();
      try {
        await runItems();
        saved = true;
      } catch (err) {
        await undo();
        forget();
        const transient = String(err.message).includes(
          "changed while selling",
        );
        if (!transient || attempt === 3) throw err;
      }
    }

    // Everything was available: save one sale record per item
    // The total, priced exactly the way insertMany below prices each line
    const total = lines.reduce(
      (s, l) =>
        s +
        l.quantity *
          (l.unit === "shot" ? l.product.shotPrice || 0 : l.product.sellingPrice),
      0,
    );
    // Money short of the total leaves a balance, so the buyer must be
    // known. Throwing here runs undo(): nothing has been saved yet, so
    // the shelf goes back exactly as it was.
    if (received !== null && received > total)
      throw new Error("Payment cannot be more than the total");
    if (received !== null && received < total && !buyer)
      throw new Error(
        "Enter the buyer's details for the amount still owed",
      );

    const batch = new mongoose.Types.ObjectId();
    const sales = await Sale.insertMany(
      lines.map(({ product, unit, quantity, bottlesOpened, allocations, cogs }) => {
        const unitPrice =
          unit === "shot" ? product.shotPrice || 0 : product.sellingPrice;
        return {
          product: product._id,
          quantity,
          unit,
          bottlesOpened: bottlesOpened || 0,
          unitPrice,
          // One cost per piece: what those pieces really cost, across every
          // batch they came from. Old sales keep their own numbers forever.
          costPrice: quantity > 0 ? cogs / quantity : 0,
          total: quantity * unitPrice,
          // Money kept = money received minus what those pieces really cost
          profit: quantity * unitPrice - cogs,
          allocations: allocations.map((a) => ({
            batch: a.batch._id || a.batch,
            quantity: a.quantity,
            unitCost: a.unitCost,
          })),
          batch,
          soldBy: req.user._id,
        };
      }),
    );
    // Si este precio está inflado para recuperar una pérdida, cada pieza que
    // sale devuelve ese recargo al libro, empezando por la pérdida más vieja.
    // Las shots recuperan en pasos de botella: 24 shots = un uplift completo.
    for (const { product, unit, quantity } of lines) {
      const plan = product.recovery;
      if (!plan || !plan.active || !(plan.uplift > 0)) continue;
      const spb = product.shotsPerBottle > 0 ? product.shotsPerBottle : 24;
      const pieces = unit === "shot" ? quantity / spb : quantity;
      await recovery.credit(product._id, plan.uplift * pieces);
      // Ya no queda nada por recuperar: el precio vuelve al normal solo
      await recovery.settle(product._id);
    }

    // Goods on loan (or short of the total): save the debt against the
    // buyer. Same stock, same reports as any sale — the money arrives
    // later. The quotation PDF is best-effort (issueDocument returns null
    // instead of throwing), so a slow upload can never undo goods that
    // already left the shelf. received === total means fully paid: cash.
    let credit = null;
    if (buyer && (received === null || received < total)) {
      const paidNow = received === null ? 0 : received;
      const doc = await CreditSale.create({
        buyer,
        items: lines.map(({ product, unit, quantity }) => {
          const unitPrice =
            unit === "shot" ? product.shotPrice || 0 : product.sellingPrice;
          const name = [product.name, product.size].filter(Boolean).join(" ");
          return {
            product: product._id,
            name,
            quantity,
            unit,
            unitPrice,
            total: quantity * unitPrice,
          };
        }),
        total,
        paid: paidNow,
        balance: total - paidNow,
        // Money already in hand makes the account partial from the start
        status: paidNow > 0 ? "partial" : "unpaid",
        // The down payment joins the payment history, so paid always
        // equals the sum of payments and "money received" maths work
        payments:
          paidNow > 0
            ? [{ amount: paidNow, receivedBy: req.user._id }]
            : [],
        batch,
        soldBy: req.user._id,
      });
      const issued = await issueDocument("quotation", doc, {
        userId: req.user._id,
      });
      if (issued) {
        doc.quotationUrl = issued.url;
        await doc.save();
      }
      credit = {
        id: doc._id,
        pdfUrl: issued ? issued.url : "",
        whatsappUrl: issued ? issued.whatsappUrl : "",
      };
    }

    res.status(201).json({ success: true, total, data: sales, credit });
  } catch (err) {
    // Something failed after the retries: give back the pool, then the
    // batches, then the stock (an empty list here is already undone)
    await undo();
    res.status(400).json({ success: false, message: err.message });
  }
};

// GET /api/sales/today: every checkout recorded so far today, newest
// first, with what was received and what is still owed. The shopkeeper
// opens this when a person leaves and takes the final payment against
// the total that was written down earlier.
exports.today = async (req, res) => {
  try {
    const start = dayStartFor(new Date());
    const rows = await Sale.find({ date: { $gte: start } })
      .select("batch date total quantity product unit soldBy")
      .populate("product", "name size")
      .populate("soldBy", "firstName")
      .sort({ date: -1 })
      .limit(600);

    const batchIds = [...new Set(rows.map((r) => String(r.batch)))];
    const credits = batchIds.length
      ? await CreditSale.find({ batch: { $in: batchIds } })
      : [];
    const creditByBatch = new Map(credits.map((c) => [String(c.batch), c]));

    // One entry per checkout, newest first. A cash sale has no credit
    // record: the whole total arrived. A loan carries its paid/balance.
    const out = [];
    const index = new Map();
    for (const r of rows) {
      const id = String(r.batch);
      let entry = index.get(id);
      if (!entry) {
        const credit = creditByBatch.get(id);
        entry = {
          id,
          time: r.date,
          soldBy: r.soldBy ? r.soldBy.firstName : "",
          total: 0,
          paid: credit ? credit.paid : 0,
          balance: credit ? credit.balance : 0,
          status: credit ? credit.status : "cash",
          buyer: credit
            ? {
                firstName: credit.buyer.firstName,
                lastName: credit.buyer.lastName || "",
                phone: credit.buyer.phone,
              }
            : null,
          items: [],
        };
        index.set(id, entry);
        out.push(entry);
      }
      entry.total += r.total;
      entry.items.push({
        name: r.product
          ? `${r.product.name} ${r.product.size}`.trim()
          : "Removed item",
        qty: r.quantity,
        unit: r.unit,
      });
      // The lines are newest first: keep the checkout's real start time
      entry.time = r.date;
    }
    for (const e of out) if (e.status === "cash") e.paid = e.total;

    res.json({ success: true, data: out.slice(0, 30) });
  } catch (err) {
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

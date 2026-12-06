const mongoose = require("mongoose");
const Sale = require("../models/Sale");
const StockCount = require("../models/StockCount");
const Product = require("../models/Product");
const getRange = require("./dateRange");

const DAY = 24 * 60 * 60 * 1000;
// A percentage with one decimal, e.g. 25.5. Returns 0 when there is nothing to divide by
const pct = (part, whole) =>
  whole > 0 ? Math.round((part / whole) * 1000) / 10 : 0;
// How much a number changed compared with before, in percent. null when there is no earlier number
const change = (now, before) =>
  before ? Math.round(((now - before) / Math.abs(before)) * 1000) / 10 : null;

// Adds up one collection per item: pieces sold, money, profit
// f tells it which field of that collection holds each number
const group = (Model, match, f) =>
  Model.aggregate([
    { $match: match },
    {
      $group: {
        _id: "$product",
        sold: { $sum: f.sold },
        revenue: { $sum: f.revenue },
        profit: { $sum: f.profit },
      },
    },
  ]);

// Sales and stock-take shortages per item for one date range. Returns a Map keyed by item id
const collect = async (from, to, productId) => {
  const match = { date: { $gte: from, $lte: to } };
  if (productId) match.product = new mongoose.Types.ObjectId(productId);
  // recorded = sales saved with Sell. counted = pieces missing at stock take
  const [recorded, counted] = await Promise.all([
    group(Sale, match, {
      sold: "$quantity",
      revenue: "$total",
      profit: "$profit",
    }),
    group(StockCount, match, {
      sold: "$sold",
      revenue: "$revenue",
      profit: "$profit",
    }),
  ]);
  const byId = new Map();
  const add = (list, key) => {
    for (const r of list) {
      const id = String(r._id);
      const row = byId.get(id) || {
        productId: id,
        recorded: 0,
        unrecorded: 0,
        revenue: 0,
        profit: 0,
      };
      row[key] += r.sold;
      row.revenue += r.revenue;
      row.profit += r.profit;
      byId.set(id, row);
    }
  };
  add(recorded, "recorded");
  add(counted, "unrecorded");
  return byId;
};

// Grand totals of all items in a Map
const sumUp = (map) => {
  const t = { sold: 0, recorded: 0, unrecorded: 0, revenue: 0, profit: 0 };
  for (const r of map.values()) {
    t.recorded += r.recorded;
    t.unrecorded += r.unrecorded;
    t.sold += r.recorded + r.unrecorded;
    t.revenue += r.revenue;
    t.profit += r.profit;
  }
  // Cost of what was sold = money received minus profit
  t.cost = t.revenue - t.profit;
  t.margin = pct(t.profit, t.revenue);
  return t;
};

exports.buildSummary = async (query) => {
  const { from, to } = getRange(query);
  const length = to - from;
  // The period right before this one, of the same length, to compare with
  const [now, before] = await Promise.all([
    collect(from, to, query.productId),
    collect(new Date(from - length), new Date(from - 1), query.productId),
  ]);

  const totals = sumUp(now);
  const prev = sumUp(before);
  const previous = {
    revenue: prev.revenue,
    profit: prev.profit,
    revenueChange: change(totals.revenue, prev.revenue),
    profitChange: change(totals.profit, prev.profit),
  };

  // Details of the items: all active ones, plus any that sold in this period
  const filter = query.productId
    ? { _id: query.productId }
    : { $or: [{ isActive: true }, { _id: { $in: [...now.keys()] } }] };
  const products = await Product.find(filter).select(
    "name size category currentStock bottlesPerCrate lowStockLevel costPrice sellingPrice isActive",
  );
  const info = new Map(products.map((p) => [String(p._id), p]));

  // One row per item that sold, most profitable first
  const rows = [...now.values()]
    .map((r) => {
      const p = info.get(r.productId);
      return {
        ...r,
        sold: r.recorded + r.unrecorded,
        cost: r.revenue - r.profit,
        margin: pct(r.profit, r.revenue),
        name: p ? p.name : "Removed item",
        size: p ? p.size : "",
        category: p ? p.category : "",
      };
    })
    .sort((a, b) => b.profit - a.profit);

  // The stock position: what is on the shelf right now, whatever the period
  const days = Math.max(1, length / DAY);
  const soldOf = (id) => {
    const r = now.get(id);
    return r ? r.recorded + r.unrecorded : 0;
  };
  const stockRows = products
    .filter((p) => p.isActive || query.productId)
    .map((p) => {
      const sold = soldOf(String(p._id));
      // How many days the stock would last at the pace of this period
      const daysLeft =
        sold > 0 ? Math.round(p.currentStock / (sold / days)) : null;
      let status = "steady";
      if (p.currentStock === 0) status = "out";
      else if (sold === 0) status = "stuck";
      else if (daysLeft > 90) status = "slow";
      else if (daysLeft <= 30) status = "fast";
      const cost = p.currentStock * p.costPrice;
      const value = p.currentStock * p.sellingPrice;
      return {
        productId: String(p._id),
        name: p.name,
        size: p.size,
        category: p.category,
        currentStock: p.currentStock,
        bottlesPerCrate: p.bottlesPerCrate,
        lowStockLevel: p.lowStockLevel,
        low: p.currentStock <= p.lowStockLevel,
        cost,
        value,
        profit: value - cost,
        sold,
        daysLeft,
        status,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  const stockTotals = stockRows.reduce(
    (t, s) => ({
      items: t.items + 1,
      pieces: t.pieces + s.currentStock,
      cost: t.cost + s.cost,
      value: t.value + s.value,
      profit: t.profit + s.profit,
    }),
    { items: 0, pieces: 0, cost: 0, value: 0, profit: 0 },
  );

  // Best sellers: the 5 items with the most pieces sold
  const best = [...rows]
    .sort((a, b) => b.sold - a.sold)
    .slice(0, 5)
    .filter((r) => r.sold > 0);
  // Slow movers: the 5 items that are not selling or selling slowly, with the most money tied up
  const slow = stockRows
    .filter((s) => s.status === "stuck" || s.status === "slow")
    .sort((a, b) => b.cost - a.cost)
    .slice(0, 5);

  return {
    from,
    to,
    totals,
    previous,
    rows,
    best,
    slow,
    stock: { totals: stockTotals, data: stockRows },
  };
};

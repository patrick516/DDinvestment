const mongoose = require("mongoose");
const Sale = require("../models/Sale");
const StockCount = require("../models/StockCount");
const Product = require("../models/Product");
const getRange = require("./dateRange");
const { getLowStockThreshold } = require("./settings");
const { stockValue, loadStockBatches } = require("./stockValue");

const DAY = 24 * 60 * 60 * 1000;
// A percentage with one decimal, e.g. 25.5. Returns 0 when there is nothing to divide by
const pct = (part, whole) =>
  whole > 0 ? Math.round((part / whole) * 1000) / 10 : 0;
// How much a number changed compared with before, in percent. null when there is no earlier number
const change = (now, before) =>
  before ? Math.round(((now - before) / Math.abs(before)) * 1000) / 10 : null;

// Real sales (money that arrived) and stock-take shortages (a loss at cost price),
// per item for one date range. Returns a Map keyed by item id.
const collect = async (from, to, productId) => {
  const match = { date: { $gte: from, $lte: to } };
  if (productId) match.product = new mongoose.Types.ObjectId(productId);
  const [soldRows, lostRows] = await Promise.all([
    Sale.aggregate([
      { $match: match },
      {
        $group: {
          _id: "$product",
          pieces: { $sum: "$quantity" },
          revenue: { $sum: "$total" },
          profit: { $sum: "$profit" },
        },
      },
    ]),
    StockCount.aggregate([
      { $match: match },
      {
        $group: {
          _id: "$product",
          // Older counts stored the shortage inside "sold", newer ones in "shortage"
          pieces: {
            $sum: {
              $add: [{ $ifNull: ["$shortage", 0] }, { $ifNull: ["$sold", 0] }],
            },
          },
          // What the missing pieces cost her. Old rows only stored the cost price.
          cost: {
            $sum: {
              $add: [
                { $ifNull: ["$shortageCost", 0] },
                {
                  $multiply: [
                    { $ifNull: ["$sold", 0] },
                    { $ifNull: ["$costPrice", 0] },
                  ],
                },
              ],
            },
          },
        },
      },
    ]),
  ]);

  const byId = new Map();
  const rowFor = (id) => {
    let row = byId.get(id);
    if (!row) {
      row = {
        productId: id,
        recorded: 0,
        unrecorded: 0,
        missingCost: 0,
        revenue: 0,
        profit: 0,
      };
      byId.set(id, row);
    }
    return row;
  };
  for (const r of soldRows) {
    const row = rowFor(String(r._id));
    row.recorded += r.pieces;
    row.revenue += r.revenue;
    row.profit += r.profit;
  }
  for (const r of lostRows) {
    const row = rowFor(String(r._id));
    row.unrecorded += r.pieces;
    row.missingCost += r.cost;
  }
  return byId;
};

// Grand totals of all items in a Map
const sumUp = (map) => {
  const t = {
    sold: 0,
    recorded: 0,
    unrecorded: 0,
    revenue: 0,
    cost: 0,
    profit: 0,
    missingCost: 0,
    saleProfit: 0,
  };
  for (const r of map.values()) {
    t.recorded += r.recorded;
    t.unrecorded += r.unrecorded;
    t.sold += r.recorded + r.unrecorded;
    t.revenue += r.revenue;
    t.missingCost += r.missingCost;
    t.saleProfit += r.profit;
  }
  // Cost of the pieces that really sold = money received minus what they earned
  t.cost = t.revenue - t.saleProfit;
  // What she really keeps: sales profit, less the cost of everything that went missing
  t.profit = t.saleProfit - t.missingCost;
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
  const [products, lowThreshold] = await Promise.all([
    Product.find(filter).select(
      "name size category currentStock bottlesPerCrate costPrice sellingPrice isActive openShots shotPrice shotLayers",
    ),
    getLowStockThreshold(),
  ]);
  const info = new Map(products.map((p) => [String(p._id), p]));
  // The shelf stock, counted batch by batch so every bottle keeps the cost
  // of the delivery it came from
  const batchMap = await loadStockBatches(products.map((p) => p._id));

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
      // Only out when the shelf is empty AND the open shot pool has nothing
      // left to pour: shots keep an item selling after the last bottle
      if (p.currentStock === 0 && (p.openShots || 0) === 0) status = "out";
      else if (sold === 0) status = "stuck";
      else if (daysLeft > 90) status = "slow";
      else if (daysLeft <= 30) status = "fast";
      const worth = stockValue(p, batchMap.get(String(p._id)));
      const cost = worth.cost;
      const value = worth.value;
      return {
        productId: String(p._id),
        name: p.name,
        size: p.size,
        category: p.category,
        currentStock: p.currentStock,
        openShots: p.openShots || 0,
        bottlesPerCrate: p.bottlesPerCrate,
        low: p.currentStock <= lowThreshold,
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

  // Best sellers: the 5 items customers actually bought. Missing pieces are a
  // loss, so they never push an item up this list.
  const best = rows
    .filter((r) => r.recorded > 0)
    .sort((a, b) => b.recorded - a.recorded)
    .slice(0, 5);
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
exports.collect = collect;
exports.sumUp = sumUp;

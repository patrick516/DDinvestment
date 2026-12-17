const Sale = require("../models/Sale");
const CreditSale = require("../models/CreditSale");
const Product = require("../models/Product");
const Report = require("../models/Report");
const { collect, sumUp } = require("../utils/reportData");
const {
  stockValue,
  loadStockBatches,
} = require("../utils/stockValue");
const { getLowStockThreshold } = require("../utils/settings");
const {
  openDebtors,
  loanTotalsFor,
  paymentsFor,
} = require("../utils/creditStats");
const {
  OPEN_HOUR,
  CLOSE_HOUR,
  dayStartFor,
  addDays,
  dayKey,
  isOpen,
  isReconciling,
  closingDayStart,
} = require("../utils/shopTime");

// How much a number changed compared with before, in percent. null when there is nothing to compare with
const pctChange = (now, before) =>
  before ? Math.round(((now - before) / Math.abs(before)) * 1000) / 10 : null;
// Totals for a stretch of time, worked out exactly like the Reports screen
const totalsFor = async (from, to) => sumUp(await collect(from, to));

// GET /api/dashboard: the overview. Owners see everything, attendants a short version
exports.getDashboard = async (req, res) => {
  try {
    const owner = req.user.role === "owner";
    const now = new Date();
    const start = dayStartFor(now);
    const today = { date: { $gte: start, $lte: now } };
    const recon = isReconciling(now);
    const briefStart = closingDayStart(now);

    const [
      week,
      yesterdaySoFar,
      topRows,
      shotRows,
      batches,
      recentRows,
      soldMonth,
      products,
      saved,
      lowThreshold,
      debts,
      loanToday,
      paymentsToday,
    ] = await Promise.all([
      // Day 0 is today so far, day 1 is yesterday, and so on back 7 days
      Promise.all(
        [0, 1, 2, 3, 4, 5, 6].map((i) =>
          totalsFor(
            addDays(start, -i),
            i === 0 ? now : new Date(addDays(start, -i + 1).getTime() - 1),
          ),
        ),
      ),
      // Yesterday up to this same time, for a fair comparison with the day so far
      totalsFor(addDays(start, -1), addDays(now, -1)),
      // The 5 items sold most today
      Sale.aggregate([
        { $match: today },
        {
          $group: {
            _id: "$product",
            pieces: { $sum: "$quantity" },
            revenue: { $sum: "$total" },
          },
        },
        { $sort: { pieces: -1 } },
        { $limit: 5 },
      ]),
      // The 5 drinks that earned most from shots today, most first
      Sale.aggregate([
        { $match: { ...today, unit: "shot" } },
        {
          $group: {
            _id: "$product",
            shots: { $sum: "$quantity" },
            revenue: { $sum: "$total" },
          },
        },
        { $sort: { shots: -1 } },
        { $limit: 5 },
      ]),
      // One id per checkout today, so we can count the sales
      Sale.distinct("batch", today),
      // The latest sale lines, who made them (owners only)
      owner
        ? Sale.find(today)
            .sort({ date: -1 })
            .limit(40)
            .populate("product", "name size")
            .populate("soldBy", "firstName")
        : Promise.resolve([]),
      // Items that sold in the last 30 days
      Sale.distinct("product", { date: { $gte: addDays(now, -30) } }),
      Product.find({ isActive: true }).select(
        "name size image currentStock costPrice sellingPrice shotsPerBottle openShots shotPrice shotLayers",
      ),
      // Was that day already saved as a report?
      Report.findOne({ kind: "daily", day: dayKey(briefStart) }).select(
        "url createdAt revenue profit",
      ),
      getLowStockThreshold(),
      // Who still owes money, and the loan half of today's sales
      openDebtors(),
      loanTotalsFor(start, now),
      // Every payment recorded today, down-payments included
      paymentsFor(start, now),
    ]);

    const t = week[0];
    const y = recon ? week[0] : week[1];
    const byId = new Map(products.map((p) => [String(p._id), p]));

    // The bottles on the shelf, valued batch by batch: each at the cost of
    // the delivery it really came from, plus the open shot pool on top
    const batchMap = await loadStockBatches(products.map((p) => p._id));

    // Most sold today, with names and photos
    const best = topRows.map((r) => {
      const p = byId.get(String(r._id));
      return {
        productId: String(r._id),
        name: p ? p.name : "Removed item",
        size: p ? p.size : "",
        image: p ? p.image : undefined,
        pieces: r.pieces,
        revenue: r.revenue,
      };
    });

    // Shot sales today: what they earned, and what the same bottles would
    // have fetched whole. The bottles' cost is identical either way, so the
    // difference in money received is the difference in earnings.
    const shotSales = shotRows
      .map((r) => {
        const p = byId.get(String(r._id));
        if (!p) return null;
        const spb = p.shotsPerBottle > 0 ? p.shotsPerBottle : 24;
        const asBottles = (r.shots / spb) * p.sellingPrice;
        return {
          productId: String(r._id),
          name: p.name,
          size: p.size,
          image: p.image,
          shots: r.shots,
          earned: r.revenue,
          asBottles,
          difference: r.revenue - asBottles,
        };
      })
      .filter(Boolean);

    // The stock position, and the money stuck in items that did not sell for 30 days
    const soldRecently = new Set(soldMonth.map(String));
    const stock = {
      items: products.length,
      pieces: 0,
      cost: 0,
      value: 0,
      profit: 0,
      low: 0,
      out: 0,
      lowList: [],
      stuckCost: 0,
      stuckItems: 0,
    };
    for (const p of products) {
      const worth = stockValue(p, batchMap.get(String(p._id)));
      stock.pieces += p.currentStock;
      stock.cost += worth.cost;
      stock.value += worth.value;
      if (p.currentStock === 0) stock.out += 1;
      if (p.currentStock <= lowThreshold) {
        stock.low += 1;
        stock.lowList.push({
          productId: String(p._id),
          name: p.name,
          size: p.size,
          image: p.image,
          currentStock: p.currentStock,
        });
      }
      if (p.currentStock > 0 && !soldRecently.has(String(p._id))) {
        stock.stuckCost += worth.cost;
        stock.stuckItems += 1;
      }
    }
    stock.profit = stock.value - stock.cost;
    // The emptiest 5 first
    stock.lowList = stock.lowList
      .sort((a, b) => a.currentStock - b.currentStock)
      .slice(0, 5);

    const base = {
      success: true,
      now,
      open: isOpen(now),
      reconciling: recon,
      openHour: OPEN_HOUR,
      closeHour: CLOSE_HOUR,
    };

    // The credit book at a glance: money out there, and how many people
    // it is with. Both roles see this — the Debtors screen shows it too.
    const loans = {
      owed: debts.owed,
      people: debts.people,
      open: debts.open,
    };

    // Money that actually arrived today: plain cash sales plus every
    // payment recorded (down-payments on today's loans and later
    // payments on older debts alike). This is the drawer count.
    const received =
      t.revenue - loanToday.revenue + paymentsToday.paid;

    // Attendants: no costs, no profit, no stock value
    if (!owner) {
      return res.json({
        ...base,
        role: "attendant",
        today: {
          revenue: t.revenue,
          received,
          pieces: t.recorded,
          sales: batches.length,
        },
        best,
        stock: { low: stock.low, out: stock.out, lowList: stock.lowList },
        loans,
      });
    }

    // Join the sale lines of one checkout into one entry, newest first
    const checkouts = new Map();
    for (const s of recentRows) {
      const id = String(s.batch);
      if (!checkouts.has(id))
        checkouts.set(id, {
          time: s.date,
          by: s.soldBy ? s.soldBy.firstName : "",
          total: 0,
          items: [],
        });
      const c = checkouts.get(id);
      c.total += s.total;
      c.items.push({
        name: s.product
          ? `${s.product.name} ${s.product.size}`.trim()
          : "Removed item",
        qty: s.quantity,
      });
    }

    // What arrived on each of those checkouts and what is still out, so
    // Recent sales tells the same story as Recorded today: cash, part
    // paid, still owing, settled or crossed out
    const recentIds = [...checkouts.keys()];
    const recentCredits = recentIds.length
      ? await CreditSale.find({ batch: { $in: recentIds } })
      : [];
    const creditByBatch = new Map(
      recentCredits.map((c) => [String(c.batch), c]),
    );
    for (const [id, c] of checkouts) {
      const credit = creditByBatch.get(id);
      c.status = credit ? credit.status : "cash";
      c.balance = credit ? credit.balance : 0;
      c.buyer = credit
        ? {
            firstName: credit.buyer.firstName,
            lastName: credit.buyer.lastName || "",
            phone: credit.buyer.phone,
          }
        : null;
    }

    res.json({
      ...base,
      role: "owner",
      dayStart: start,
      today: {
        revenue: t.revenue,
        cost: t.cost,
        profit: t.profit,
        missingCost: t.missingCost,
        margin: t.margin,
        pieces: t.recorded,
        sales: batches.length,
        // Money that arrived in the drawer today (cash sales + payments),
        // and profit with the loans counted or without them: the cash
        // half is already in hand, the loan half is still out there
        received,
        cashProfit: t.profit - loanToday.profit,
        loanRevenue: loanToday.revenue,
        loanProfit: loanToday.profit,
        revenueVsYesterday: pctChange(t.revenue, yesterdaySoFar.revenue),
        yesterdaySoFar: {
          revenue: yesterdaySoFar.revenue,
          profit: yesterdaySoFar.profit,
        },
      },
      loans: {
        ...loans,
        // What today's loans handed out, and what they earned
        today: loanToday,
      },
      best,
      // What shots earned today, and whether pouring beat selling whole
      shotSales,
      recent: [...checkouts.values()].slice(0, 8),
      // Oldest day first, today last
      week: week
        .map((d, i) => ({
          day: dayKey(addDays(start, -i)),
          revenue: d.revenue,
          profit: d.profit,
        }))
        .reverse(),
      stock,
      // The last finished business day, offered to the owner each morning
      brief: {
        day: dayKey(briefStart),
        closing: recon,
        revenue: y.revenue,
        cost: y.cost,
        profit: y.profit,
        missingCost: y.missingCost,
        pieces: y.recorded,
        hasActivity: y.revenue > 0 || y.missingCost > 0,
        // outdated = the figures changed after the report was saved
        saved: saved
          ? {
              url: saved.url,
              at: saved.createdAt,
              outdated:
                Math.round(saved.revenue) !== Math.round(y.revenue) ||
                Math.round(saved.profit) !== Math.round(y.profit),
            }
          : null,
      },
    });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};

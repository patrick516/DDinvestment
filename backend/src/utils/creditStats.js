// Numbers about the credit book: who owes what, and what loans earned
const CreditSale = require("../models/CreditSale");
const Sale = require("../models/Sale");

// Everyone who still owes money, biggest debt first. One row per phone,
// however many loans that person took.
const openDebtors = async () => {
  const open = await CreditSale.find({ status: { $nin: ["paid", "waived"] } })
    .select("buyer total paid balance date")
    .sort({ date: 1 });
  const byPhone = new Map();
  for (const s of open) {
    const key = s.buyer.phone;
    let d = byPhone.get(key);
    if (!d) {
      d = {
        phone: key,
        firstName: s.buyer.firstName,
        lastName: s.buyer.lastName || "",
        owed: 0,
        paid: 0,
        loans: 0,
        oldest: s.date,
      };
      byPhone.set(key, d);
    }
    d.owed += s.balance;
    d.paid += s.paid;
    d.loans += 1;
    if (s.date < d.oldest) d.oldest = s.date;
  }
  const debtors = [...byPhone.values()].sort((a, b) => b.owed - a.owed);
  return {
    debtors,
    owed: debtors.reduce((s, d) => s + d.owed, 0),
    people: debtors.length,
    open: open.length,
  };
};

// What loans handed out during a stretch of time earned. Loan goods are
// ordinary Sale lines (same cost, same profit), only identified by the
// checkout batch the CreditSale recorded, so old loans count too.
const loanTotalsFor = async (from, to) => {
  const batches = await CreditSale.distinct("batch", {
    date: { $gte: from, $lte: to },
  });
  if (!batches.length)
    return { loans: 0, revenue: 0, cost: 0, profit: 0, pieces: 0 };
  const rows = await Sale.aggregate([
    { $match: { batch: { $in: batches } } },
    {
      $group: {
        _id: null,
        revenue: { $sum: "$total" },
        profit: { $sum: "$profit" },
        pieces: { $sum: "$quantity" },
      },
    },
  ]);
  const r = rows[0] || { revenue: 0, profit: 0, pieces: 0 };
  return {
    loans: batches.length,
    revenue: r.revenue,
    cost: r.revenue - r.profit,
    profit: r.profit,
    pieces: r.pieces,
  };
};

// Money that actually arrived from debtors during a stretch of time
const paymentsFor = async (from, to) => {
  const rows = await CreditSale.aggregate([
    { $match: { "payments.date": { $gte: from, $lte: to } } },
    { $unwind: "$payments" },
    { $match: { "payments.date": { $gte: from, $lte: to } } },
    {
      $group: {
        _id: null,
        paid: { $sum: "$payments.amount" },
        count: { $sum: 1 },
      },
    },
  ]);
  return rows[0]
    ? { paid: rows[0].paid, count: rows[0].count }
    : { paid: 0, count: 0 };
};

// The whole credit book at this moment: lent out, received back, settled
const bookTotals = async () => {
  const rows = await CreditSale.aggregate([
    {
      $group: {
        _id: null,
        lent: { $sum: "$total" },
        paid: { $sum: "$paid" },
        loans: { $sum: 1 },
        settled: {
          $sum: { $cond: [{ $eq: ["$status", "paid"] }, 1, 0] },
        },
      },
    },
  ]);
  return rows[0] || { lent: 0, paid: 0, loans: 0, settled: 0 };
};

module.exports = { openDebtors, loanTotalsFor, paymentsFor, bookTotals };

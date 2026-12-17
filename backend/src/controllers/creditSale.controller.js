const CreditSale = require("../models/CreditSale");
const { allocatePayment, totalBalance } = require("../utils/debt");
const {
  normalizePhone,
  isPhone,
  waLink,
  reminderMessage,
  invoiceMessage,
} = require("../utils/whatsapp");
const { issueDocument } = require("../utils/issue");

// The buyer's name when one exists, otherwise their phone — the number
// is the identity, names are optional
const nameOf = (b) => [b.firstName, b.lastName].filter(Boolean).join(" ") || b.phone;

// How many calendar days since the oldest loan was taken
const daysSince = (date) => {
  const start = new Date(date);
  start.setHours(0, 0, 0, 0);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.max(0, Math.round((today - start) / 86400000));
};

// GET /api/credit-sales: everyone who still owes money, oldest debtor first.
// Loans are grouped by phone so one person shows one card with a total.
exports.list = async (req, res) => {
  try {
    const open = await CreditSale.find({ status: { $nin: ["paid", "waived"] } }).sort({
      date: 1,
    });
    const byPhone = new Map();
    for (const s of open) {
      const key = s.buyer.phone;
      if (!byPhone.has(key))
        byPhone.set(key, {
          phone: key,
          firstName: s.buyer.firstName,
          lastName: s.buyer.lastName || "",
          totalOwed: 0,
          oldest: s.date,
          loans: [],
        });
      const person = byPhone.get(key);
      person.totalOwed += s.balance;
      if (s.date < person.oldest) person.oldest = s.date;
      person.loans.push({
        _id: s._id,
        date: s.date,
        total: s.total,
        paid: s.paid,
        balance: s.balance,
        status: s.status,
        items: s.items.map((i) => ({
          name: i.name,
          quantity: i.quantity,
          unit: i.unit,
        })),
      });
    }
    const people = [...byPhone.values()]
      .map((p) => ({
        ...p,
        daysOwed: daysSince(p.oldest),
        loanCount: p.loans.length,
        reminderUrl: waLink(p.phone, reminderMessage(p, p.totalOwed)),
      }))
      .sort((a, b) => new Date(a.oldest) - new Date(b.oldest));

    // Everyone who ever had a tab, most recent first: the name chips on
    // the Sell screen, so a settled regular is still one tap away
    const recent = await CreditSale.aggregate([
      { $sort: { date: -1 } },
      {
        $group: {
          _id: "$buyer.phone",
          firstName: { $first: "$buyer.firstName" },
          lastName: { $first: "$buyer.lastName" },
          lastDate: { $first: "$date" },
        },
      },
      { $sort: { lastDate: -1 } },
      { $limit: 20 },
    ]);
    const owedByPhone = new Map(people.map((p) => [p.phone, p.totalOwed]));
    const known = recent.map((r) => ({
      phone: r._id,
      firstName: r.firstName,
      lastName: r.lastName || "",
      owed: owedByPhone.get(r._id) || 0,
    }));

    res.json({
      success: true,
      data: people,
      known,
      totals: {
        owed: people.reduce((sum, p) => sum + p.totalOwed, 0),
        people: people.length,
      },
    });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};

// POST /api/credit-sales/payments { phone, amount }: take money off a
// person's debt, oldest loan first. One receipt every time; an extra
// invoice when the last balance reaches zero.
exports.pay = async (req, res) => {
  try {
    const amount = Number(req.body.amount);
    if (!(amount > 0))
      return res
        .status(400)
        .json({ success: false, message: "Enter an amount greater than zero" });
    const phone = normalizePhone(req.body.phone);
    if (!isPhone(phone))
      return res
        .status(400)
        .json({ success: false, message: "Enter a valid phone number" });

    const open = await CreditSale.find({
      "buyer.phone": phone,
      status: { $nin: ["paid", "waived"] },
    }).sort({ date: 1 });
    const owed = totalBalance(open);
    if (open.length === 0)
      return res
        .status(400)
        .json({ success: false, message: "No money is owed under this number" });
    if (amount > owed + 0.001)
      return res.status(400).json({
        success: false,
        message: `Payment cannot be more than they owe (MK ${Math.round(owed).toLocaleString("en-US")})`,
      });

    // Take the money off the oldest loans first. If one update fails in the
    // middle, everything already applied is given back before answering.
    const parts = allocatePayment(open, amount);
    const applied = [];
    let primary = null;
    try {
      for (const part of parts) {
        const remaining = part.sale.balance - part.amount;
        const updated = await CreditSale.findOneAndUpdate(
          { _id: part.sale._id, balance: { $gte: part.amount } },
          {
            $inc: { paid: part.amount, balance: -part.amount },
            $set: { status: remaining <= 0 ? "paid" : "partial" },
            $push: {
              payments: { amount: part.amount, receivedBy: req.user._id },
            },
          },
          { new: true },
        );
        if (!updated)
          throw new Error("This debt changed while paying. Try again.");
        applied.push({
          id: updated._id,
          amount: part.amount,
          paymentId: updated.payments[updated.payments.length - 1]._id,
        });
        if (!primary) primary = updated;
      }
    } catch (err) {
      for (const a of applied.reverse()) {
        await CreditSale.findByIdAndUpdate(a.id, {
          $inc: { paid: -a.amount, balance: a.amount },
          $set: { status: "partial" },
          $pull: { payments: { _id: a.paymentId } },
        });
      }
      // A loan that was fully paid before this attempt stays paid
      await CreditSale.updateMany(
        { status: { $nin: ["paid", "waived"] }, $expr: { $eq: ["$balance", 0] } },
        { $set: { status: "paid" } },
      );
      throw err;
    }

    // What the person still owes across every loan, after this payment
    const stillOpen = await CreditSale.find({
      "buyer.phone": phone,
      status: { $nin: ["paid", "waived"] },
    }).sort({ date: 1 });
    const balance = totalBalance(stillOpen);
    const settled = balance <= 0.001;

    // Every payment gets a receipt; settling the account adds the invoice
    const receipt = await issueDocument("receipt", primary, {
      amount,
      balance,
      userId: req.user._id,
    });
    let invoice = null;
    if (settled)
      invoice = await issueDocument("invoice", primary, {
        balance: 0,
        userId: req.user._id,
      });

    // On the final payment the invoice leads, with the receipt link after it
    let whatsappUrl = receipt ? receipt.whatsappUrl : "";
    if (invoice) {
      const text =
        invoiceMessage(primary) + (receipt ? `\nReceipt: ${receipt.url}` : "");
      whatsappUrl = waLink(primary.buyer.phone, text);
    }

    res.json({
      success: true,
      data: {
        balance: Math.max(0, balance),
        settled,
        name: nameOf(primary.buyer),
      },
      receiptUrl: receipt ? receipt.url : "",
      invoiceUrl: invoice ? invoice.url : "",
      whatsappUrl,
    });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};

// POST /api/credit-sales/:id/waive { reason }: the owner crosses out a
// remaining balance instead of collecting it — the paper note gets
// crossed out too. The money was never received, so paid and payments
// stay untouched and waived cash never counts in any total.
exports.waive = async (req, res) => {
  try {
    const sale = await CreditSale.findById(req.params.id);
    if (!sale)
      return res
        .status(404)
        .json({ success: false, message: "Loan not found" });
    if (sale.status === "waived")
      return res.status(400).json({
        success: false,
        message: "This loan is already waived",
      });
    if (sale.status === "paid" || sale.balance <= 0)
      return res.status(400).json({
        success: false,
        message: "This loan is already settled",
      });

    const waived = sale.balance;
    // Only clears a loan that still has a balance right now, so two
    // people tapping at once cannot clear it twice
    const updated = await CreditSale.findOneAndUpdate(
      {
        _id: sale._id,
        balance: { $gt: 0 },
        status: { $nin: ["paid", "waived"] },
      },
      {
        $set: {
          balance: 0,
          status: "waived",
          waivedReason: String(req.body.reason || "")
            .trim()
            .slice(0, 200),
          waivedBy: req.user._id,
          waivedAt: new Date(),
        },
      },
      { new: true },
    );
    if (!updated)
      return res.status(400).json({
        success: false,
        message: "This loan changed. Try again.",
      });

    // What the person still owes across every other loan of theirs
    const stillOpen = await CreditSale.find({
      "buyer.phone": updated.buyer.phone,
      status: { $nin: ["paid", "waived"] },
    }).sort({ date: 1 });
    const balance = totalBalance(stillOpen);
    res.json({
      success: true,
      data: {
        balance: Math.max(0, balance),
        settled: balance <= 0.001,
        name: nameOf(updated.buyer),
        waived,
      },
    });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};

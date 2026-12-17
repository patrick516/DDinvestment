// pdfkit builds the PDF file
const PDFDocument = require("pdfkit");
const { buildSummary } = require("../utils/reportData");
const drawReport = require("../utils/reportPdf");
const drawCredit = require("../utils/creditReportPdf");
const Report = require("../models/Report");
const StockBatch = require("../models/StockBatch");
const getRange = require("../utils/dateRange");
const { addDays, dayKey, closingDayStart } = require("../utils/shopTime");
const { uploadPdf } = require("../utils/cloudPdf");
const {
  openDebtors,
  loanTotalsFor,
  paymentsFor,
  bookTotals,
} = require("../utils/creditStats");

// GET /api/reports/summary?period=month&productId=...
exports.getSummary = async (req, res) => {
  try {
    const data = await buildSummary(req.query);
    res.json({ success: true, ...data });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};

// GET /api/reports/pdf?period=month&productId=...
exports.getPdf = async (req, res) => {
  try {
    const data = await buildSummary(req.query);

    const doc = new PDFDocument({ size: "A4", margin: 40 });
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      'inline; filename="dd-investment-report.pdf"',
    );

    doc.pipe(res);
    drawReport(doc, data, req.query);
    doc.end();
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};

// Collects a PDF that is being drawn into one Buffer, so it can be uploaded
const toBuffer = (doc) =>
  new Promise((resolve, reject) => {
    const chunks = [];
    doc.on("data", (c) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });

// POST /api/reports/save-day: saves the last finished business day (6 AM to 6 AM) as a PDF on Cloudinary
exports.saveDay = async (req, res) => {
  try {
    const start = closingDayStart(new Date());
    const end = new Date(addDays(start, 1).getTime() - 1);
    const day = dayKey(start);
    // The same report as the Reports screen, for exactly that day
    const data = await buildSummary({
      fromTs: start.toISOString(),
      toTs: end.toISOString(),
    });

    const doc = new PDFDocument({ size: "A4", margin: 40 });
    const pdf = toBuffer(doc);
    // The page prints dates only, so the shown range ends on the same calendar day it starts
    drawReport(
      doc,
      { ...data, to: new Date(end.getTime() - 6 * 3600 * 1000) },
      {},
    );
    doc.end();

    const file = await uploadPdf(await pdf, `daily-${day}.pdf`);
    const t = data.totals;
    // Saving the same day again replaces the old record
    const report = await Report.findOneAndUpdate(
      { kind: "daily", day },
      {
        kind: "daily",
        day,
        title: `Daily report ${day}`,
        from: start,
        to: end,
        revenue: t.revenue,
        cost: t.cost,
        profit: t.profit,
        missingCost: t.missingCost,
        pieces: t.recorded,
        url: file.secure_url,
        savedBy: req.user._id,
      },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );
    res.status(201).json({ success: true, data: report });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};

// GET /api/reports/purchases?period=month&productId=&from=&to=: every
// delivery on its own, so the owner can see what each purchase really earned
exports.getPurchases = async (req, res) => {
  try {
    const { from, to } = getRange(req.query);
    const filter = {};
    if (req.query.productId) filter.product = req.query.productId;

    // All batches of the chosen item(s), oldest first. They are numbered
    // across the whole lifetime (Batch 1 = the first delivery ever), then
    // cut down to the chosen period for the screen.
    const batches = await StockBatch.find(filter)
      .populate("product", "name size sellingPrice")
      .sort({ date: 1, createdAt: 1 });

    const counters = new Map();
    const data = [];
    for (const b of batches) {
      const productId = String(b.product?._id || b.product);
      const batchNo = (counters.get(productId) || 0) + 1;
      counters.set(productId, batchNo);
      if (b.date < from || b.date > to) continue;
      data.push({
        _id: b._id,
        productId,
        name: b.product ? b.product.name : "Removed item",
        size: b.product ? b.product.size : "",
        batchNo,
        type: b.type,
        date: b.date,
        quantity: b.quantity,
        costPerBottle: b.costPerBottle,
        remaining: b.remaining,
        soldBottles: b.soldBottles,
        soldShots: b.soldShots,
        revenue: b.revenue,
        cogs: b.cogs,
        // What this delivery has earned so far
        profit: b.revenue - b.cogs,
        note: b.note,
      });
    }
    res.json({ success: true, data });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};

// GET /api/reports/saved: the saved reports, newest first
exports.listSaved = async (req, res) => {
  const reports = await Report.find().sort({ day: -1 }).limit(100);
  res.json({ success: true, data: reports });
};

// Everything the Debts tab and its PDF need for one period: what loans
// handed out and earned, what came back as payments, and who still owes
// (the debtors list is all-time and sorted biggest debt first).
const buildCredit = async (query) => {
  const { from, to } = getRange(query);
  const [period, incoming, book, open] = await Promise.all([
    loanTotalsFor(from, to),
    paymentsFor(from, to),
    bookTotals(),
    openDebtors(),
  ]);
  return {
    from,
    to,
    period: {
      ...period,
      paidInPeriod: incoming.paid,
      payments: incoming.count,
    },
    totals: { owed: open.owed, people: open.people, open: open.open },
    allTime: book,
    debtors: open.debtors,
  };
};

// GET /api/reports/credit?period=month&from=&to=: the debtors book
exports.getCredit = async (req, res) => {
  try {
    const data = await buildCredit(req.query);
    res.json({ success: true, ...data });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};

// GET /api/reports/credit/pdf?period=month: the same as a printable PDF
exports.getCreditPdf = async (req, res) => {
  try {
    const data = await buildCredit(req.query);

    const doc = new PDFDocument({ size: "A4", margin: 40 });
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      'inline; filename="dd-investment-debtors-report.pdf"',
    );

    doc.pipe(res);
    drawCredit(doc, data);
    doc.end();
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};

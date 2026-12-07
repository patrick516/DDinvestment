// pdfkit builds the PDF file
const PDFDocument = require("pdfkit");
const { buildSummary } = require("../utils/reportData");
const drawReport = require("../utils/reportPdf");
const Report = require("../models/Report");
const { dayStartFor, addDays, dayKey } = require("../utils/shopTime");
const { uploadPdf } = require("../utils/cloudPdf");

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
    const start = addDays(dayStartFor(new Date()), -1);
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

// GET /api/reports/saved: the saved reports, newest first
exports.listSaved = async (req, res) => {
  const reports = await Report.find().sort({ day: -1 }).limit(100);
  res.json({ success: true, data: reports });
};

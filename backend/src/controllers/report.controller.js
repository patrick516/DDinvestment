// pdfkit builds the PDF file
const PDFDocument = require("pdfkit");
const { buildSummary } = require("../utils/reportData");
const drawReport = require("../utils/reportPdf");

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

// mongoose is needed to turn a text id into a real database id
const mongoose = require("mongoose");
// pdfkit builds the PDF file
const PDFDocument = require("pdfkit");
// The count records hold all the sales numbers
const StockCount = require("../models/StockCount");
// Our date helper
const getRange = require("../utils/dateRange");

// Shared calculation, used by both the JSON report and the PDF
const buildSummary = async (query) => {
  const { from, to } = getRange(query);

  // Only counts inside the date range
  const match = { date: { $gte: from, $lte: to } };
  // Optional: only one drink
  if (query.productId)
    match.product = new mongoose.Types.ObjectId(query.productId);

  const rows = await StockCount.aggregate([
    { $match: match },
    // Add up all counts of the same drink
    {
      $group: {
        _id: "$product",
        sold: { $sum: "$sold" },
        revenue: { $sum: "$revenue" },
        profit: { $sum: "$profit" },
        counts: { $sum: 1 },
      },
    },
    // Fetch each drink's name, size and category
    {
      $lookup: {
        from: "products",
        localField: "_id",
        foreignField: "_id",
        as: "product",
      },
    },
    { $unwind: "$product" },
    // Keep only the fields the app needs
    {
      $project: {
        _id: 0,
        productId: "$_id",
        name: "$product.name",
        size: "$product.size",
        category: "$product.category",
        sold: 1,
        revenue: 1,
        profit: 1,
        counts: 1,
      },
    },
    // Most profitable drinks first
    { $sort: { profit: -1 } },
  ]);

  // Grand totals across all drinks in the list
  const totals = rows.reduce(
    (t, r) => ({
      sold: t.sold + r.sold,
      revenue: t.revenue + r.revenue,
      profit: t.profit + r.profit,
    }),
    { sold: 0, revenue: 0, profit: 0 },
  );

  return { from, to, totals, rows };
};

// GET /api/reports/summary?period=month&productId=...
exports.getSummary = async (req, res) => {
  try {
    const { from, to, totals, rows } = await buildSummary(req.query);
    res.json({ success: true, from, to, totals, data: rows });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};

// Money as text: 10000 becomes "MK 10,000"
const money = (n) => "MK " + Math.round(n).toLocaleString("en-US");
// Date as text: "5 Dec 2026"
const day = (d) =>
  d.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

// GET /api/reports/pdf?period=month&productId=...
exports.getPdf = async (req, res) => {
  try {
    const { from, to, totals, rows } = await buildSummary(req.query);

    // A4 page with 40 points of space around the edges
    const doc = new PDFDocument({ size: "A4", margin: 40 });
    // Tell the browser or phone this is a PDF
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", 'inline; filename="stock-report.pdf"');
    // Send the PDF straight to the caller while it is being built
    doc.pipe(res);

    // Title, then the period, then today's date on the right
    doc
      .fillColor("#000")
      .font("Helvetica-Bold")
      .fontSize(20)
      .text("Sales & Profit Report", 40, 40);
    doc
      .fillColor("#555")
      .font("Helvetica")
      .fontSize(11)
      .text(`${day(from)} to ${day(to)}`, 40, 68);
    doc
      .fontSize(9)
      .text("Generated " + day(new Date()), 355, 46, {
        width: 200,
        align: "right",
      });
    // For a single-drink report, say which drink
    if (req.query.productId && rows.length === 1) {
      doc.fontSize(11).text(`Drink: ${rows[0].name} ${rows[0].size}`, 40, 86);
    }

    // One summary box: label on top, big value below
    const box = (x, label, value) => {
      doc.roundedRect(x, 110, 165, 55, 6).stroke("#cccccc");
      doc
        .fillColor("#666")
        .font("Helvetica")
        .fontSize(10)
        .text(label, x + 10, 120, { width: 145 });
      doc
        .fillColor("#000")
        .font("Helvetica-Bold")
        .fontSize(15)
        .text(value, x + 10, 138, { width: 145 });
    };
    box(40, "Bottles sold", totals.sold.toLocaleString("en-US"));
    box(215, "Money expected", money(totals.revenue));
    box(390, "Profit", money(totals.profit));

    // Table columns: where each starts (x) and how wide it is (w)
    const cols = [
      { x: 40, w: 190 },
      { x: 230, w: 90 },
      { x: 320, w: 50 },
      { x: 375, w: 80 },
      { x: 460, w: 95 },
    ];
    // Draw one table row. The number columns are right-aligned
    const drawRow = (cells, yy, bold) => {
      doc
        .font(bold ? "Helvetica-Bold" : "Helvetica")
        .fontSize(10)
        .fillColor("#000");
      cells.forEach((text, i) =>
        doc.text(text, cols[i].x, yy, {
          width: cols[i].w,
          align: i >= 2 ? "right" : "left",
          lineBreak: false,
          ellipsis: true,
        }),
      );
    };

    // Grey header row
    let y = 190;
    doc.rect(40, y - 5, 515, 22).fill("#eeeeee");
    drawRow(["Drink", "Category", "Sold", "Revenue", "Profit"], y, true);

    // One row per drink
    y += 24;
    rows.forEach((r) => {
      // Near the bottom of the page: start a new page
      if (y > 760) {
        doc.addPage();
        y = 40;
      }
      drawRow(
        [
          `${r.name} ${r.size}`,
          r.category,
          String(r.sold),
          money(r.revenue),
          money(r.profit),
        ],
        y,
        false,
      );
      y += 20;
    });

    // Friendly message when nothing was counted in this period
    if (rows.length === 0) {
      doc
        .fillColor("#666")
        .font("Helvetica")
        .text("No counts were saved in this period.", 40, y);
    }

    // Finish the PDF
    doc.end();
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};

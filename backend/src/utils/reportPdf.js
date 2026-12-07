const fs = require("fs");
const path = require("path");

// The logo copied into the assets folder earlier
const LOGO = path.join(__dirname, "../../assets/logo.png");
// The colours of the report
const C = {
  ink: "#1f1611",
  mute: "#6b6358",
  line: "#e8dfcf",
  gold: "#fbbf24",
  cream: "#fff8e6",
  green: "#15803d",
  red: "#b91c1c",
  amber: "#b45309",
  greenBg: "#dcfce7",
  redBg: "#fee2e2",
  goldBg: "#fef3c7",
};
// Each stock status: its words and its colour
const STATUS = {
  out: ["Out of stock", C.red],
  stuck: ["Not selling", C.red],
  slow: ["Slow seller", C.amber],
  fast: ["Fast seller", C.green],
  steady: ["Steady", C.mute],
};

// 10000 becomes "MK 10,000"
const money = (n) => "MK " + Math.round(n).toLocaleString("en-US");
// A date as "5 Dec 2026"
const day = (d) =>
  d.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

// Start a new page when there is not enough room left for the next block
const room = (doc, y, need) => {
  if (y + need > 770) {
    doc.addPage();
    return 40;
  }
  return y;
};

// A section heading with a gold line under it. Returns the y position after it
const title = (doc, text, y) => {
  doc.fillColor(C.ink).font("Helvetica-Bold").fontSize(13).text(text, 40, y);
  doc
    .moveTo(40, y + 19)
    .lineTo(555, y + 19)
    .lineWidth(1.5)
    .stroke(C.gold);
  doc.lineWidth(1);
  return y + 28;
};

// A row of four summary boxes. Each is [label, value, small text, options]
const boxes = (doc, y, list) =>
  list.forEach(([label, value, sub, o = {}], i) => {
    const x = 40 + i * 131;
    doc.roundedRect(x, y, 122, 64, 8).fillAndStroke(o.bg || "#ffffff", C.line);
    doc
      .fillColor(C.mute)
      .font("Helvetica")
      .fontSize(8.5)
      .text(label, x + 8, y + 9, {
        width: 106,
        lineBreak: false,
        ellipsis: true,
      });
    doc
      .fillColor(o.color || C.ink)
      .font("Helvetica-Bold")
      .fontSize(13)
      .text(value, x + 8, y + 24, {
        width: 106,
        lineBreak: false,
        ellipsis: true,
      });
    doc
      .fillColor(C.mute)
      .font("Helvetica")
      .fontSize(7.5)
      .text(sub, x + 8, y + 46, { width: 106 });
  });

// A table with a gold header and striped rows. A cell is text, or { t, color, bold }
const drawTable = (doc, y, cols, rows) => {
  const header = (yy) => {
    doc.rect(40, yy - 5, 515, 22).fill(C.gold);
    doc.fillColor(C.ink).font("Helvetica-Bold").fontSize(9);
    cols.forEach((c) =>
      doc.text(c.title, c.x, yy + 1, {
        width: c.w,
        align: c.align || "left",
        lineBreak: false,
      }),
    );
    return yy + 24;
  };
  y = header(y);
  rows.forEach((cells, i) => {
    // At the bottom of the page: continue on a new page with the header again
    if (y > 765) {
      doc.addPage();
      y = header(40);
    }
    if (i % 2 === 0) doc.rect(40, y - 5, 515, 22).fill(C.cream);
    cells.forEach((cell, j) => {
      const o = typeof cell === "object" ? cell : { t: cell };
      doc
        .fillColor(o.color || C.ink)
        .font(o.bold ? "Helvetica-Bold" : "Helvetica")
        .fontSize(9.5);
      doc.text(o.t, cols[j].x, y + 1, {
        width: cols[j].w,
        align: cols[j].align || "left",
        lineBreak: false,
        ellipsis: true,
      });
    });
    y += 22;
  });
  return y + 12;
};

// A short grey message, used when a list is empty
const note = (doc, y, text) => {
  doc.fillColor(C.mute).font("Helvetica").fontSize(10).text(text, 40, y);
  return y + 28;
};

// Colour for profit numbers: red when negative
const profitCell = (n) => ({
  t: money(n),
  color: n < 0 ? C.red : C.green,
  bold: true,
});

module.exports = function drawReport(
  doc,
  { from, to, totals, previous, rows, best, slow, stock },
  query,
) {
  // Logo with rounded corners. If the file is missing, the report still works
  if (fs.existsSync(LOGO)) {
    doc.save();
    doc.roundedRect(40, 36, 52, 52, 12).clip();
    doc.image(LOGO, 40, 36, { width: 52, height: 52 });
    doc.restore();
  }
  doc
    .fillColor(C.ink)
    .font("Helvetica-Bold")
    .fontSize(20)
    .text("DD Investment", 104, 40);
  doc
    .fillColor(C.mute)
    .font("Helvetica")
    .fontSize(11)
    .text("Sales, Profit & Stock Report", 104, 66);
  doc
    .fontSize(9)
    .text("Generated " + day(new Date()), 355, 44, {
      width: 200,
      align: "right",
    });
  doc
    .fillColor(C.ink)
    .font("Helvetica-Bold")
    .fontSize(12)
    .text(`${day(from)} to ${day(to)}`, 40, 104);
  // When the report is for one item, say which
  if (query.productId && stock.data.length === 1) {
    doc
      .fillColor(C.mute)
      .font("Helvetica")
      .fontSize(11)
      .text(`Item: ${stock.data[0].name} ${stock.data[0].size}`, 40, 122);
  }

  // 1. Sales summary
  let y = title(doc, "Sales summary", 146);
  const win = totals.profit >= 0;
  const lostToTheft = totals.missingCost > 0;
  boxes(doc, y, [
    [
      "Money received",
      money(totals.revenue),
      `${totals.recorded} pieces sold`,
    ],
    ["Cost of what was sold", money(totals.cost), "what you paid for them"],
    [
      "Profit",
      money(totals.profit),
      lostToTheft
        ? `after losing ${money(totals.missingCost)} to missing stock`
        : win
          ? "you are making money"
          : "you are losing money",
      { color: win ? C.green : C.red, bg: win ? C.greenBg : C.redBg },
    ],
    [
      "Profit margin",
      totals.margin + "%",
      `keep MK ${totals.margin} of MK 100`,
      { color: win ? C.green : C.red },
    ],
  ]);
  y += 76;
  // Better or worse than the period before
  if (previous.profitChange !== null) {
    const up = previous.profitChange >= 0;
    doc
      .fillColor(up ? C.green : C.red)
      .font("Helvetica-Bold")
      .fontSize(10);
    doc.text(
      `Profit is ${up ? "up" : "down"} ${Math.abs(previous.profitChange)}% compared with the previous period (${money(previous.profit)}).`,
      40,
      y,
      { width: 515 },
    );
    y += 16;
  }
  doc.fillColor(C.mute).font("Helvetica").fontSize(9);
  doc.text(
    `Recorded sales: ${totals.recorded} pcs. Missing at stock take: ${totals.unrecorded} pcs (cost ${money(totals.missingCost)}) — counted as a loss, never as a sale.`,
    40,
    y,
    { width: 515 },
  );
  y = doc.y + 4;
  // Every item that was short, with what it cost her
  const lostItems = rows.filter((r) => r.unrecorded > 0);
  if (lostItems.length) {
    doc.fillColor(C.red).font("Helvetica-Bold").fontSize(9);
    doc.text(
      lostItems
        .map((r) => `${r.name} ${r.size}: ${r.unrecorded} pcs · ${money(r.missingCost)}`)
        .join("   ·   "),
      40,
      y,
      { width: 515 },
    );
    y = doc.y + 4;
  }
  y += 14;

  // 2. Stock right now
  y = title(doc, "Your stock right now", y);
  boxes(doc, y, [
    [
      "Pieces in stock",
      stock.totals.pieces.toLocaleString("en-US"),
      `${stock.totals.items} items`,
      { bg: C.goldBg },
    ],
    [
      "Cost of this stock",
      money(stock.totals.cost),
      "money you put into it",
      { bg: C.goldBg },
    ],
    [
      "Worth if all sold",
      money(stock.totals.value),
      "what you will receive",
      { bg: C.goldBg },
    ],
    [
      "Profit if all sold",
      money(stock.totals.profit),
      "after selling everything",
      { bg: C.goldBg, color: stock.totals.profit < 0 ? C.red : C.green },
    ],
  ]);
  y += 90;

  // 3. Best sellers
  y = room(doc, y, 70 + best.length * 22);
  y = title(doc, "Best sellers: what customers buy most", y);
  y = best.length
    ? drawTable(
        doc,
        y,
        [
          { title: "Item", x: 40, w: 215 },
          { title: "Sold", x: 255, w: 70, align: "right" },
          { title: "Revenue", x: 325, w: 115, align: "right" },
          { title: "Profit", x: 440, w: 115, align: "right" },
        ],
        best.map((r, i) => [
          `${i + 1}. ${r.name} ${r.size}`.trim(),
          String(r.recorded),
          money(r.revenue),
          profitCell(r.profit),
        ]),
      )
    : note(doc, y, "Nothing was sold in this period.");

  // 4. Slow movers
  y = room(doc, y, 70 + slow.length * 22);
  y = title(doc, "Slow movers: money stuck on the shelf", y);
  y = slow.length
    ? drawTable(
        doc,
        y,
        [
          { title: "Item", x: 40, w: 175 },
          { title: "In stock", x: 215, w: 70, align: "right" },
          { title: "Money tied up", x: 285, w: 100, align: "right" },
          { title: "Sold", x: 385, w: 70, align: "right" },
          { title: "Status", x: 455, w: 100, align: "right" },
        ],
        slow.map((s) => [
          `${s.name} ${s.size}`.trim(),
          String(s.currentStock),
          { t: money(s.cost), color: C.red, bold: true },
          String(s.sold),
          { t: STATUS[s.status][0], color: STATUS[s.status][1], bold: true },
        ]),
      )
    : note(doc, y, "Nothing is stuck. Everything in stock is selling.");

  // 5. Sales by item
  y = room(doc, y, 100);
  y = title(doc, "Sales by item", y);
  y = rows.length
    ? drawTable(
        doc,
        y,
        [
          { title: "Item", x: 40, w: 150 },
          { title: "Sold", x: 190, w: 50, align: "right" },
          { title: "Received", x: 240, w: 80, align: "right" },
          { title: "Cost", x: 320, w: 80, align: "right" },
          { title: "Profit", x: 400, w: 80, align: "right" },
          { title: "Margin", x: 480, w: 75, align: "right" },
        ],
        rows.map((r) => [
          `${r.name} ${r.size}`.trim(),
          String(r.recorded),
          money(r.revenue),
          money(r.cost),
          profitCell(r.profit),
          {
            t: r.margin + "%",
            color: r.profit < 0 ? C.red : C.green,
            bold: true,
          },
        ]),
      )
    : note(doc, y, "No sales or counts were saved in this period.");

  // 6. Stock by item
  y = room(doc, y, 100);
  y = title(doc, "Stock by item (as of today)", y);
  drawTable(
    doc,
    y,
    [
      { title: "Item", x: 40, w: 140 },
      { title: "In stock", x: 180, w: 55, align: "right" },
      { title: "Cost", x: 235, w: 75, align: "right" },
      { title: "Worth", x: 310, w: 75, align: "right" },
      { title: "Profit", x: 385, w: 80, align: "right" },
      { title: "Status", x: 465, w: 90, align: "right" },
    ],
    stock.data.map((s) => [
      `${s.name} ${s.size}`.trim(),
      String(s.currentStock),
      money(s.cost),
      money(s.value),
      profitCell(s.profit),
      // A low stock item gets "LOW" added to its status
      {
        t: STATUS[s.status][0] + (s.low && s.status !== "out" ? " LOW" : ""),
        color: s.low ? C.red : STATUS[s.status][1],
        bold: true,
      },
    ]),
  );
};

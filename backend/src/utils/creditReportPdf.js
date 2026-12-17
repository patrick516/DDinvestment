const fs = require("fs");
const path = require("path");

// The logo copied into the assets folder earlier
const LOGO = path.join(__dirname, "../../assets/logo.png");
// The colours, same as the sales report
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

// 10000 becomes "MK 10,000"
const money = (n) => "MK " + Math.round(n).toLocaleString("en-US");
// A date as "5 Dec 2026"
const day = (d) =>
  d.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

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

// A table with a gold header and striped rows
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

// The Debts report: who owes most, what loans earned, what came back
module.exports = function drawCreditReport(doc, data) {
  const { from, to, totals, allTime, period, debtors } = data;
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
    .text("Debtors & Loan Report", 104, 66);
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

  // 1. What is still out there on loan
  let y = title(doc, "The credit book right now", 132);
  boxes(doc, y, [
    [
      "Owed to the shop",
      money(totals.owed),
      "money still to arrive",
      { color: totals.owed > 0 ? C.red : C.green, bg: totals.owed > 0 ? C.redBg : C.greenBg },
    ],
    [
      "People owing",
      String(totals.people),
      totals.people === 1 ? "one buyer" : "buyers with open loans",
    ],
    [
      "Open loans",
      String(totals.open),
      `${allTime.settled} of ${allTime.loans} settled`,
    ],
    [
      "Paid back all time",
      money(allTime.paid),
      `of ${money(allTime.lent)} lent out`,
      { color: C.green, bg: C.greenBg },
    ],
  ]);
  y += 76;

  // 2. What the loans of this period earned
  y = title(doc, "Loans in this period", y);
  boxes(doc, y, [
    ["Loan sales", money(period.revenue), `${period.loans} loans handed out`],
    ["Cost of those goods", money(period.cost), "what you paid for them"],
    [
      "Profit on loans",
      money(period.profit),
      "earned, whatever is paid",
      { color: period.profit < 0 ? C.red : C.green, bg: period.profit < 0 ? C.redBg : C.greenBg },
    ],
    [
      "Money received back",
      money(period.paidInPeriod),
      `${period.payments} payment${period.payments === 1 ? "" : "s"} this period`,
      { color: C.amber, bg: C.goldBg },
    ],
  ]);
  y += 76;
  doc.fillColor(C.mute).font("Helvetica").fontSize(9);
  doc.text(
    "Loan goods are counted as sales the moment they leave the shelf, so the profit above is already earned. The payments column is the money that has actually arrived. What is still out there is in the table below.",
    40,
    y,
    { width: 515 },
  );
  y = doc.y + 8;

  // 3. Who owes most, biggest debt first
  y = title(doc, "Who owes most", y);
  y = debtors.length
    ? drawTable(
        doc,
        y,
        [
          { title: "Name", x: 40, w: 130 },
          { title: "Phone", x: 170, w: 95 },
          { title: "Loans", x: 265, w: 45, align: "right" },
          { title: "Paid", x: 320, w: 75, align: "right" },
          { title: "Owed", x: 405, w: 75, align: "right" },
          { title: "Since", x: 490, w: 65, align: "right" },
        ],
        debtors.map((d, i) => [
          `${i + 1}. ${[d.firstName, d.lastName].filter(Boolean).join(" ") || "—"}`,
          d.phone,
          String(d.loans),
          money(d.paid),
          { t: money(d.owed), color: C.red, bold: true },
          day(d.oldest),
        ]),
      )
    : note(doc, y, "Nobody owes anything. Well done!");
};

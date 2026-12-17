// PDFs for buyer documents: quotation (goods taken on loan), receipt
// (a payment received) and invoice (fully settled). Same visual family
// as reportPdf.js: DD logo, gold accents, shop contact footer.
const fs = require("fs");
const path = require("path");

const LOGO = path.join(__dirname, "../../assets/logo.png");
const C = {
  ink: "#1f1611",
  mute: "#6b6358",
  line: "#e8dfcf",
  gold: "#fbbf24",
  cream: "#fff8e6",
  green: "#15803d",
  red: "#b91c1c",
  greenBg: "#dcfce7",
  redBg: "#fee2e2",
  goldBg: "#fef3c7",
};

const money = (n) => "MK " + Math.round(n).toLocaleString("en-US");
const day = (d) =>
  new Date(d).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
const stamp = (d) =>
  new Date(d).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

const buyerName = (b) => [b.firstName, b.lastName].filter(Boolean).join(" ");

// Logo + "DD Investment" + document title. Returns the y after the header.
const header = (doc, title, subtitle) => {
  if (fs.existsSync(LOGO)) {
    doc.save();
    doc.roundedRect(40, 36, 52, 52, 12).clip();
    doc.image(LOGO, 40, 36, { width: 52, height: 52 });
    doc.restore();
  }
  doc.fillColor(C.ink).font("Helvetica-Bold").fontSize(20).text("DD Investment", 104, 40);
  doc.fillColor(C.mute).font("Helvetica").fontSize(11).text(subtitle, 104, 66);
  doc.fillColor(C.ink).font("Helvetica-Bold").fontSize(16).text(title, 40, 104);
  doc.moveTo(40, 128).lineTo(555, 128).lineWidth(1.5).stroke(C.gold);
  doc.lineWidth(1);
  return 146;
};

// The buyer block: name (or the number when no name was given), phone, date
const buyerBlock = (doc, y, credit, dateLabel) => {
  const shown = buyerName(credit.buyer);
  doc.fillColor(C.mute).font("Helvetica").fontSize(9).text("SOLD TO", 40, y);
  doc.fillColor(C.ink).font("Helvetica-Bold").fontSize(13).text(shown || credit.buyer.phone, 40, y + 14);
  if (shown) doc.fillColor(C.mute).font("Helvetica").fontSize(10).text(credit.buyer.phone, 40, y + 32);
  doc
    .fillColor(C.mute)
    .font("Helvetica")
    .fontSize(10)
    .text(`${dateLabel}: ${stamp(credit.date)}`, 355, y + 14, {
      width: 200,
      align: "right",
    });
  return y + 56;
};

// A gold-header table of the loan's items
const itemsTable = (doc, y, items) => {
  doc.rect(40, y - 5, 515, 22).fill(C.gold);
  doc.fillColor(C.ink).font("Helvetica-Bold").fontSize(9);
  doc.text("Item", 48, y + 1, { width: 250, lineBreak: false });
  doc.text("Qty", 300, y + 1, { width: 60, align: "right", lineBreak: false });
  doc.text("Unit price", 370, y + 1, { width: 90, align: "right", lineBreak: false });
  doc.text("Total", 470, y + 1, { width: 77, align: "right", lineBreak: false });
  y += 24;
  items.forEach((it, i) => {
    if (i % 2 === 0) doc.rect(40, y - 5, 515, 22).fill(C.cream);
    doc.fillColor(C.ink).font("Helvetica").fontSize(9.5);
    doc.text(it.name, 48, y + 1, { width: 250, lineBreak: false, ellipsis: true });
    doc.text(`${it.quantity} ${it.unit}`, 300, y + 1, { width: 60, align: "right", lineBreak: false });
    doc.text(money(it.unitPrice), 370, y + 1, { width: 90, align: "right", lineBreak: false });
    doc.fillColor(C.ink).font("Helvetica-Bold").fontSize(9.5);
    doc.text(money(it.total), 470, y + 1, { width: 77, align: "right", lineBreak: false });
    y += 22;
  });
  return y + 8;
};

// Total / paid / still-owing boxes
const totalsRow = (doc, y, rows) => {
  rows.forEach(([label, value, o = {}], i) => {
    const x = 40 + i * 173;
    doc.roundedRect(x, y, 164, 56, 8).fillAndStroke(o.bg || "#ffffff", C.line);
    doc.fillColor(C.mute).font("Helvetica").fontSize(8.5).text(label, x + 10, y + 9, { width: 144 });
    doc
      .fillColor(o.color || C.ink)
      .font("Helvetica-Bold")
      .fontSize(15)
      .text(value, x + 10, y + 26, { width: 144, lineBreak: false, ellipsis: true });
  });
  return y + 70;
};

// Footer on every document: shop contact details + a closing line
const footer = (doc, shop, closing) => {
  const y = 742;
  doc.moveTo(40, y).lineTo(555, y).lineWidth(1).stroke(C.line);
  const parts = [
    shop.address,
    shop.contactPhone && `Tel ${shop.contactPhone}`,
    shop.whatsappNumber && `WhatsApp ${shop.whatsappNumber}`,
  ].filter(Boolean);
  doc.fillColor(C.mute).font("Helvetica").fontSize(8.5);
  doc.text(
    parts.length ? `DD Investment · ${parts.join("  ·  ")}` : "DD Investment",
    40,
    y + 10,
    { width: 515 },
  );
  if (closing) {
    doc.fillColor(C.ink).font("Helvetica-Bold").fontSize(9.5).text(closing, 40, y + 26, { width: 515 });
  }
};

// ---- The three documents ----------------------------------------------

// Goods taken on loan: what was taken, what it costs, what is due
exports.drawQuotation = (doc, credit, shop) => {
  let y = header(doc, "QUOTATION", "Goods taken on loan");
  y = buyerBlock(doc, y, credit, "Taken on");
  y = itemsTable(doc, y, credit.items);
  y = totalsRow(doc, y, [
    ["TOTAL", money(credit.total), { bg: C.goldBg }],
    ["AMOUNT DUE", money(credit.balance), { bg: C.goldBg, color: C.red }],
    ["PAID SO FAR", money(credit.paid), { color: credit.paid > 0 ? C.green : C.mute }],
  ]);
  doc.fillColor(C.mute).font("Helvetica").fontSize(10);
  doc.text(
    "Please pay the amount due when you can. Quote this document when paying.",
    40,
    y,
    { width: 515 },
  );
  footer(doc, shop, "Thank you for your business!");
};

// A payment received: how much, what is left, thanks
exports.drawReceipt = (doc, credit, shop, amount, balance) => {
  let y = header(doc, "RECEIPT", "Payment received");
  y = buyerBlock(doc, y, credit, "Payment on");
  y = totalsRow(doc, y, [
    ["AMOUNT RECEIVED", money(amount), { bg: C.greenBg, color: C.green }],
    ["TOTAL STILL OWING", money(balance), balance > 0 ? { bg: C.redBg, color: C.red } : { bg: C.greenBg, color: C.green }],
    ["LOAN TOTAL", money(credit.total)],
  ]);
  doc.fillColor(C.mute).font("Helvetica").fontSize(10);
  doc.text(
    balance > 0
      ? `Thank you for your payment. ${money(balance)} remains to be paid on this loan.`
      : "Thank you! This loan is now fully settled.",
    40,
    y,
    { width: 515 },
  );
  footer(doc, shop, "Thank you for your payment!");
};

// The closing document once everything is paid: PAID IN FULL
exports.drawInvoice = (doc, credit, shop) => {
  let y = header(doc, "INVOICE", "Paid in full");
  y = buyerBlock(doc, y, credit, "Taken on");
  y = itemsTable(doc, y, credit.items);
  y = totalsRow(doc, y, [
    ["LOAN TOTAL", money(credit.total)],
    ["TOTAL PAID", money(credit.paid), { bg: C.greenBg, color: C.green }],
    ["BALANCE", money(0), { bg: C.greenBg, color: C.green }],
  ]);
  doc.fillColor(C.green).font("Helvetica-Bold").fontSize(13);
  doc.text("PAID IN FULL — thank you!", 40, y, { width: 515 });
  footer(doc, shop, "Thank you for your business!");
};

// Collects a PDF that is being drawn into one Buffer, so it can be uploaded
exports.toBuffer = (doc) =>
  new Promise((resolve, reject) => {
    const chunks = [];
    doc.on("data", (c) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });

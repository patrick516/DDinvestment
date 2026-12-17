// WhatsApp helpers: buyer phone numbers become wa.me links with a
// pre-filled message the shopkeeper sends from their own WhatsApp.

// Malawi numbers: "0991..." → "265991...", already-265 numbers kept,
// anything else stripped to digits and used as-is.
exports.normalizePhone = (raw) => {
  let d = String(raw || "").replace(/\D/g, "");
  if (d.startsWith("00265")) d = d.slice(2);
  if (d.startsWith("265")) return d;
  if (d.startsWith("0")) return "265" + d.slice(1);
  // A bare 9-digit mobile (991..., 888...) without the leading 0
  if (d.length === 9) return "265" + d;
  return d;
};

// A phone good enough to open a chat with: at least 7 digits
exports.isPhone = (raw) => exports.normalizePhone(raw).length >= 7;

// https://wa.me/265991...?text=...
exports.waLink = (phone, text) =>
  `https://wa.me/${exports.normalizePhone(phone)}?text=${encodeURIComponent(text)}`;

// The buyer's name when one was written down, otherwise the phone —
// numbers are the identity, names are optional decoration.
const name = (b) => [b.firstName, b.lastName].filter(Boolean).join(" ") || b.phone || "there";

// "2 × Skol 500ml, 1 × Castel" — what the loan or receipt covers
exports.itemsLine = (items) =>
  items.map((i) => `${i.quantity} × ${i.name}`).join(", ");

exports.quotationMessage = (credit) => {
  const head = `Hello ${name(credit.buyer)}, here is your quotation from DD Investment for goods taken today: ${exports.itemsLine(
    credit.items,
  )}. Total: MK ${Math.round(credit.total).toLocaleString("en-US")}.`;
  // A part payment at the time of the sale: say what arrived and what is left
  if (credit.paid > 0)
    return `${head} Paid so far: MK ${Math.round(
      credit.paid,
    ).toLocaleString("en-US")}. Still owing: MK ${Math.round(
      credit.balance,
    ).toLocaleString("en-US")}. Please pay the rest when you can. Thank you!`;
  return `${head} Please pay when you can. Thank you!`;
};

exports.receiptMessage = (credit, amount, balance) =>
  `Hello ${name(
    credit.buyer,
  )}, we received MK ${amount.toLocaleString(
    "en-US",
  )} from you. Total still owing: MK ${balance.toLocaleString(
    "en-US",
  )}. Thank you for your payment!`;

exports.invoiceMessage = (credit) =>
  `Hello ${name(
    credit.buyer,
  )}, your account with DD Investment is fully settled. Invoice attached. Thank you!`;

exports.reminderMessage = (person, balance) =>
  `Hello ${name(
    person,
  )}, this is a friendly reminder from DD Investment that MK ${balance.toLocaleString(
    "en-US",
  )} is still owing. Please pay when convenient. Thank you!`;

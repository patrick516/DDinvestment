const test = require("node:test");
const assert = require("node:assert/strict");
const { normalizePhone, isPhone, waLink } = require("../src/utils/whatsapp");
const { allocatePayment, totalBalance } = require("../src/utils/debt");

// ---- Phone numbers ------------------------------------------------------

test("normalizePhone turns a local 0-number into 265...", () => {
  assert.equal(normalizePhone("0991 234 567"), "265991234567");
  assert.equal(normalizePhone("0888123456"), "265888123456");
});

test("normalizePhone keeps an already-265 number", () => {
  assert.equal(normalizePhone("+265 991 234 567"), "265991234567");
  assert.equal(normalizePhone("265991234567"), "265991234567");
});

test("normalizePhone accepts a bare 9-digit mobile", () => {
  assert.equal(normalizePhone("991234567"), "265991234567");
  assert.equal(normalizePhone("888 123 456"), "265888123456");
});

test("normalizePhone strips 00 country prefix", () => {
  assert.equal(normalizePhone("00265991234567"), "265991234567");
});

test("normalizePhone removes dashes, dots and letters", () => {
  assert.equal(normalizePhone("0991-234.567"), "265991234567");
  assert.equal(normalizePhone("call me"), "");
});

test("isPhone needs at least 7 digits after normalizing", () => {
  assert.equal(isPhone("0991234567"), true);
  assert.equal(isPhone("991234567"), true);
  assert.equal(isPhone("12345"), false);
  assert.equal(isPhone(""), false);
  assert.equal(isPhone(null), false);
});

test("waLink builds a WhatsApp chat link with encoded text", () => {
  const link = waLink("0991 234 567", "Hello Jane & Co");
  assert.equal(
    link,
    "https://wa.me/265991234567?text=Hello%20Jane%20%26%20Co",
  );
});

// ---- Spreading a payment across loans -----------------------------------

const loan = (id, balance) => ({ _id: id, balance });

test("allocatePayment empties the oldest loan first", () => {
  const parts = allocatePayment([loan("old", 5000), loan("new", 3000)], 5000);
  assert.deepEqual(
    parts.map((p) => [p.sale._id, p.amount]),
    [["old", 5000]],
  );
});

test("allocatePayment spills into the next loan", () => {
  const parts = allocatePayment([loan("old", 2000), loan("new", 8000)], 5000);
  assert.deepEqual(
    parts.map((p) => [p.sale._id, p.amount]),
    [
      ["old", 2000],
      ["new", 3000],
    ],
  );
});

test("allocatePayment never exceeds the open balances", () => {
  const parts = allocatePayment([loan("only", 4000)], 99999);
  assert.equal(parts.length, 1);
  assert.equal(parts[0].amount, 4000);
  assert.equal(
    parts.reduce((s, p) => s + p.amount, 0),
    4000,
  );
});

test("allocatePayment returns nothing for a zero amount", () => {
  assert.deepEqual(allocatePayment([loan("a", 1000)], 0), []);
});

test("allocatePayment skips loans that are already clear", () => {
  const parts = allocatePayment(
    [loan("clear", 0), loan("open", 3000)],
    1000,
  );
  assert.deepEqual(
    parts.map((p) => [p.sale._id, p.amount]),
    [["open", 1000]],
  );
});

test("totalBalance sums every open loan", () => {
  assert.equal(totalBalance([loan("a", 1000), loan("b", 2500)]), 3500);
  assert.equal(totalBalance([]), 0);
});

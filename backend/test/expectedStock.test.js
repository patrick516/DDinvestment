const test = require("node:test");
const assert = require("node:assert/strict");
const {
  parseDay,
  dayStart,
  endOfDay,
  isFutureDay,
  applyEventsBackwards,
} = require("../src/utils/expectedStock");

// --- parseDay / dayStart / endOfDay -------------------------------------

test("parseDay turns a YYYY-MM-DD string into noon of that day", () => {
  const d = parseDay("2026-12-12");
  assert.equal(d.getFullYear(), 2026);
  assert.equal(d.getMonth(), 11);
  assert.equal(d.getDate(), 12);
  assert.equal(d.getHours(), 12);
});

test("parseDay accepts a full timestamp and rejects nonsense", () => {
  const d = parseDay("2026-12-12T09:30:00.000Z");
  assert.ok(d instanceof Date);
  assert.ok(!Number.isNaN(d.getTime()));
  assert.equal(parseDay("not a date"), null);
  // Nothing sent (or an empty field) means "right now"
  assert.ok(parseDay("") instanceof Date);
  assert.ok(parseDay(undefined) instanceof Date);
});

test("dayStart is midnight of the calendar day", () => {
  const s = dayStart("2026-12-12");
  assert.equal(s.getHours(), 0);
  assert.equal(s.getMinutes(), 0);
  assert.equal(s.getDate(), 12);
});

test("endOfDay never points into the future", () => {
  const now = new Date();
  const past = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 3);
  const end = endOfDay(past);
  assert.ok(end <= now);
  assert.equal(end.getHours(), 23);
});

test("isFutureDay only rejects tomorrow and later", () => {
  const now = new Date();
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 12);
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 12);
  assert.equal(isFutureDay(tomorrow), true);
  assert.equal(isFutureDay(yesterday), false);
  // Today itself, even a moment from now, is never "future"
  assert.equal(isFutureDay(new Date()), false);
  assert.equal(isFutureDay(parseDay(now.toLocaleDateString("en-CA"))), false);
});

// --- applyEventsBackwards ------------------------------------------------

test("no events: the stock is unchanged", () => {
  assert.equal(applyEventsBackwards(12, []), 12);
});

test("a delivery after the day is taken back out", () => {
  // Shelf holds 12 today, but 5 arrived AFTER the day we are checking
  assert.equal(
    applyEventsBackwards(12, [{ type: "stockIn", quantity: 5 }]),
    7,
  );
});

test("a sale after the day is put back on the shelf", () => {
  // Shelf holds 7 today, 5 were sold after the day we are checking
  assert.equal(applyEventsBackwards(7, [{ type: "sale", quantity: 5 }]), 12);
});

test("a later count jumps to the stock recorded before it", () => {
  // Today says 7, but a count after our day had already reset the shelf
  assert.equal(
    applyEventsBackwards(7, [{ type: "count", expected: 20 }]),
    20,
  );
});

test("events are undone newest first", () => {
  // Newest first: undo the sale (+5) -> 15, then the delivery (-3) -> 12
  const events = [
    { type: "sale", quantity: 5 },
    { type: "stockIn", quantity: 3 },
  ];
  assert.equal(applyEventsBackwards(10, events), 12);
});

test("a count jump only lands right when newer events are undone first", () => {
  // Right order (sale is newer): 10 + 5 = 15, then jump to the count's 20
  assert.equal(
    applyEventsBackwards(10, [
      { type: "sale", quantity: 5 },
      { type: "count", expected: 20 },
    ]),
    20,
  );
  // Wrong order: jump first, then the sale is wrongly added on top
  assert.equal(
    applyEventsBackwards(10, [
      { type: "count", expected: 20 },
      { type: "sale", quantity: 5 },
    ]),
    25,
  );
});

test("dirty data that would go below zero clamps at zero", () => {
  assert.equal(
    applyEventsBackwards(4, [{ type: "stockIn", quantity: 10 }]),
    0,
  );
});

test("a full story: yesterday's count against today's shelf", () => {
  // Yesterday she counted 14. Since then: sold 3, received 5. Today the
  // shelf holds 16. What should the system have said yesterday?
  //   16 - 5 (delivery not yet there) + 3 (still on the shelf) = 14
  const events = [
    { type: "stockIn", quantity: 5 },
    { type: "sale", quantity: 3 },
  ];
  assert.equal(applyEventsBackwards(16, events), 14);
});

test("a count after our day jumps to the shelf as it was before that count", () => {
  // Timeline: our day -> a count (expected 11, shelf reset) -> sold 4 -> now 9.
  // Walking back: undo the sale (9 + 4 = 13), then jump to the count's
  // expected (11): the shelf as it stood the moment before that count.
  const events = [
    { type: "sale", quantity: 4 },
    { type: "count", expected: 11 },
  ];
  assert.equal(applyEventsBackwards(9, events), 11);
});

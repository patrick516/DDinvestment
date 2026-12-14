// What the stock counter SHOULD have said on a past day.
//
// The shelf only knows its stock right now. To compare a count taken
// yesterday against the right number, we walk every recorded movement
// AFTER that day backwards out of today's stock:
//
//   delivery after that day  ->  take it out (it had not arrived yet)
//   sale after that day      ->  put it back (it was still on the shelf)
//   count after that day     ->  jump to what the shelf said before it
//
// The anchor is the END of the chosen day, so a count dated today is
// still compared against the live stock (nothing has happened "after
// today" yet) and yesterday's count only undoes today's activity.

const StockIn = require("../models/StockIn");
const Sale = require("../models/Sale");
const StockCount = require("../models/StockCount");

// The last moment of the calendar day containing `date`, never in the future
const endOfDay = (date) => {
  const end = new Date(date);
  end.setHours(23, 59, 59, 999);
  const now = new Date();
  return end > now ? now : end;
};

// Is `date` on a calendar day that has not started yet? A count or a
// delivery dated tomorrow is refused; anything from today back is fine.
const isFutureDay = (date) => {
  const end = new Date(date);
  end.setHours(23, 59, 59, 999);
  const todayEnd = new Date();
  todayEnd.setHours(23, 59, 59, 999);
  return end > todayEnd;
};

// "2026-12-12" from an input[type=date] becomes noon of that day. Midnight
// would parse as UTC and could land on the wrong calendar day in some
// timezones; noon is safely inside the day everywhere. Anything else is
// taken as a normal timestamp. Returns null when the value is unusable.
const parseDay = (value) => {
  if (value === undefined || value === null || value === "") return new Date();
  const text = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    const [y, m, d] = text.split("-").map(Number);
    const day = new Date(y, m - 1, d, 12, 0, 0, 0);
    return Number.isNaN(day.getTime()) ? null : day;
  }
  const day = new Date(text);
  return Number.isNaN(day.getTime()) ? null : day;
};

// The first moment of the calendar day containing `value`
const dayStart = (value) => {
  const day = parseDay(value);
  if (!day) return null;
  day.setHours(0, 0, 0, 0);
  return day;
};

// Newest first: the most recent movement is undone first. A tie on the
// exact millisecond falls back to creation time, then to nothing (stable).
const newestFirst = (a, b) => {
  const at = new Date(a.at || 0).getTime() - new Date(b.at || 0).getTime();
  if (at !== 0) return -at;
  return (
    new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
  );
};

// Pure core, so it can be tested without a database. `events` arrives
// newest first; each is { type: "stockIn" | "sale" | "count", ... }.
// A sale's quantity is already whole bottles (shot sales carry the
// bottles they opened). A count jumps to the stock recorded before it.
const applyEventsBackwards = (currentStock, events) => {
  let cur = currentStock;
  for (const e of events) {
    if (e.type === "stockIn") cur -= e.quantity;
    else if (e.type === "sale") cur += e.quantity;
    else if (e.type === "count") cur = e.expected;
  }
  // Records can drift below zero on dirty data; the shelf never shows less
  // than nothing
  return Math.max(0, cur);
};

// The stock as it stood at the end of the day containing `date`.
// `product` needs _id and currentStock.
const expectedStockAsOf = async (product, date) => {
  const anchor = endOfDay(date);
  const [ins, sales, counts] = await Promise.all([
    StockIn.find({ product: product._id, date: { $gt: anchor } })
      .select("quantity date createdAt")
      .lean(),
    Sale.find({ product: product._id, date: { $gt: anchor } })
      .select("quantity unit bottlesOpened date createdAt")
      .lean(),
    StockCount.find({ product: product._id, date: { $gt: anchor } })
      .select("expected date createdAt")
      .lean(),
  ]);

  const events = [
    ...ins.map((i) => ({
      type: "stockIn",
      quantity: i.quantity || 0,
      at: i.date,
      createdAt: i.createdAt,
    })),
    ...sales.map((s) => ({
      type: "sale",
      // A bottle sale leaves the shelf by its quantity; a shot sale only
      // takes bottles off the shelf when the pool ran dry and it opened some
      quantity:
        s.unit === "shot" ? s.bottlesOpened || 0 : s.quantity || 0,
      at: s.date,
      createdAt: s.createdAt,
    })),
    ...counts.map((c) => ({
      type: "count",
      expected: c.expected || 0,
      at: c.date,
      createdAt: c.createdAt,
    })),
  ].sort(newestFirst);

  return applyEventsBackwards(product.currentStock || 0, events);
};

module.exports = {
  parseDay,
  dayStart,
  endOfDay,
  isFutureDay,
  applyEventsBackwards,
  expectedStockAsOf,
};

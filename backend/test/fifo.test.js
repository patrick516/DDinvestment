const test = require("node:test");
const assert = require("node:assert/strict");
const {
  sortOldestFirst,
  available,
  allocate,
  allocationsCost,
  weightedCost,
} = require("../src/utils/fifo");

// A batch the way the controllers build them
const b = (id, date, remaining, costPerBottle) => ({
  _id: id,
  date: new Date(date),
  createdAt: new Date(date),
  remaining,
  costPerBottle,
});

test("sortOldestFirst puts the earliest delivery first", () => {
  const batches = [b("c", "2026-01-10", 5, 33000), b("a", "2026-01-01", 5, 30000), b("b", "2026-01-05", 5, 31000)];
  assert.deepEqual(
    sortOldestFirst(batches).map((x) => x._id),
    ["a", "b", "c"],
  );
});

test("sortOldestFirst breaks date ties by creation time, then id", () => {
  const sameDay = "2026-01-01T12:00:00Z";
  const batches = [
    { _id: "z", date: new Date(sameDay), createdAt: new Date(sameDay), remaining: 1, costPerBottle: 1 },
    { _id: "a", date: new Date(sameDay), createdAt: new Date("2026-01-01T11:00:00Z"), remaining: 1, costPerBottle: 1 },
    { _id: "m", date: new Date(sameDay), createdAt: new Date(sameDay), remaining: 1, costPerBottle: 1 },
  ];
  assert.deepEqual(
    sortOldestFirst(batches).map((x) => x._id),
    ["a", "m", "z"],
  );
});

test("available adds up the remaining pieces", () => {
  assert.equal(available([b("a", "2026-01-01", 3, 30000), b("b", "2026-01-02", 2, 33000)]), 5);
  assert.equal(available([]), 0);
});

test("allocate takes everything from the single oldest batch", () => {
  const batches = [b("old", "2026-01-01", 10, 30000), b("new", "2026-01-05", 5, 33000)];
  const { allocations, shortfall } = allocate(batches, 4);
  assert.equal(shortfall, 0);
  assert.equal(allocations.length, 1);
  assert.equal(allocations[0].batch._id, "old");
  assert.equal(allocations[0].quantity, 4);
  assert.equal(allocations[0].unitCost, 30000);
});

test("allocate splits one sale across batches, oldest first", () => {
  // Day 1: 10 at 30,000. Day 5: 3 left, top up 5 at 33,000. Sell 4.
  const batches = [b("old", "2026-01-01", 3, 30000), b("new", "2026-01-05", 5, 33000)];
  const { allocations, shortfall } = allocate(batches, 4);
  assert.equal(shortfall, 0);
  assert.deepEqual(
    allocations.map((a) => [a.batch._id, a.quantity, a.unitCost]),
    [
      ["old", 3, 30000],
      ["new", 1, 33000],
    ],
  );
  // The exact cost of those 4 bottles: 3 x 30,000 + 1 x 33,000
  assert.equal(allocationsCost(allocations), 3 * 30000 + 33000);
  // One cost per bottle on the sale line: 123,000 / 4
  assert.equal(weightedCost(allocations, 4), 123000 / 4);
});

test("allocate reports a shortfall when there is not enough stock", () => {
  const batches = [b("only", "2026-01-01", 2, 30000)];
  const { allocations, shortfall } = allocate(batches, 5);
  assert.equal(shortfall, 3);
  assert.equal(allocations.length, 1);
  assert.equal(allocations[0].quantity, 2);
  assert.equal(allocationsCost(allocations), 60000);
});

test("allocate never takes from an empty or exhausted batch", () => {
  const batches = [
    b("empty", "2026-01-01", 0, 30000),
    b("full", "2026-01-02", 2, 33000),
  ];
  const { allocations, shortfall } = allocate(batches, 2);
  assert.equal(shortfall, 0);
  assert.equal(allocations.length, 1);
  assert.equal(allocations[0].batch._id, "full");
});

test("allocate with zero demand takes nothing", () => {
  const batches = [b("a", "2026-01-01", 5, 30000)];
  const { allocations, shortfall } = allocate(batches, 0);
  assert.equal(allocations.length, 0);
  assert.equal(shortfall, 0);
  assert.equal(allocationsCost(allocations), 0);
  assert.equal(weightedCost(allocations, 0), 0);
});

test("allocate floors fractional quantities", () => {
  const batches = [b("a", "2026-01-01", 5, 30000)];
  const { allocations, shortfall } = allocate(batches, 2.7);
  assert.equal(shortfall, 0);
  assert.equal(allocations[0].quantity, 2);
});

test("weightedCost averages by pieces, not by batch count", () => {
  const allocations = [
    { batch: { _id: "a" }, quantity: 9, unitCost: 30000 },
    { batch: { _id: "b" }, quantity: 1, unitCost: 33000 },
  ];
  // (9 x 30,000 + 1 x 33,000) / 10 = 30,300
  assert.equal(weightedCost(allocations, 10), 30300);
});

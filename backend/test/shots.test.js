const test = require("node:test");
const assert = require("node:assert/strict");
const {
  bottlesToOpen,
  poolSize,
  drawFromLayers,
  shotsCost,
  layersFromBottles,
} = require("../src/utils/shots");

const layer = (shots, unitCost, batch = "b1") => ({ shots, unitCost, batch });

test("bottlesToOpen: an empty pool opens enough bottles for the order", () => {
  assert.equal(bottlesToOpen(0, 24, 24), 1);
  assert.equal(bottlesToOpen(0, 25, 24), 2);
  assert.equal(bottlesToOpen(0, 1, 24), 1);
});

test("bottlesToOpen: the pool is used first", () => {
  assert.equal(bottlesToOpen(24, 24, 24), 0);
  assert.equal(bottlesToOpen(21, 3, 24), 0);
  assert.equal(bottlesToOpen(21, 4, 24), 0); // pool still covers it
  assert.equal(bottlesToOpen(3, 4, 24), 1); // one shot past the pool
  assert.equal(bottlesToOpen(10, 30, 24), 1); // 10 in pool + 24 opened
});

test("bottlesToOpen: never negative, handles bad input", () => {
  assert.equal(bottlesToOpen(24, 0, 24), 0);
  assert.equal(bottlesToOpen(0, -5, 24), 0);
  assert.equal(bottlesToOpen(5, 10, 0), 1); // broken setting falls back to 24
});

test("poolSize adds up every layer", () => {
  assert.equal(poolSize([layer(24, 1375), layer(10, 1350)]), 34);
  assert.equal(poolSize([]), 0);
  assert.equal(poolSize(null), 0);
});

test("drawFromLayers takes from the oldest bottle first", () => {
  const layers = [layer(24, 1375, "old"), layer(24, 1350, "new")];
  const { consumed, shortfall } = drawFromLayers(layers, 30);
  assert.equal(shortfall, 0);
  assert.deepEqual(
    consumed.map((c) => [c.batch, c.shots, c.unitCost]),
    [
      ["old", 24, 1375],
      ["new", 6, 1350],
    ],
  );
  assert.equal(shotsCost(consumed), 24 * 1375 + 6 * 1350);
});

test("drawFromLayers leaves the rest of the layer in place", () => {
  const { layers, consumed } = drawFromLayers([layer(24, 1375)], 3);
  assert.equal(consumed[0].shots, 3);
  assert.equal(layers.length, 1);
  assert.equal(layers[0].shots, 21);
  assert.equal(layers[0].unitCost, 1375);
  assert.equal(poolSize(layers), 21);
});

test("drawFromLayers removes a layer that is fully drunk", () => {
  const { layers } = drawFromLayers([layer(24, 1375)], 24);
  assert.equal(layers.length, 0);
  assert.equal(poolSize(layers), 0);
});

test("drawFromLayers reports a shortfall when the pool is too small", () => {
  const { consumed, layers, shortfall } = drawFromLayers(
    [layer(5, 1375)],
    8,
  );
  assert.equal(shortfall, 3);
  assert.equal(consumed[0].shots, 5);
  assert.equal(layers.length, 0);
});

test("drawFromLayers with nothing to draw takes nothing", () => {
  const { consumed, shortfall } = drawFromLayers([layer(24, 1375)], 0);
  assert.equal(consumed.length, 0);
  assert.equal(shortfall, 0);
});

test("drawFromLayers copies subdocument-style layers into clean objects", () => {
  // A mongoose subdocument spreads badly: the old values hide in _doc.
  // The leftover layer must be a plain object with only its own fields.
  const subdoc = {
    toObject() {
      return { shots: 19, unitCost: 250, batch: "b1" };
    },
    shots: 19,
    unitCost: 250,
    batch: "b1",
  };
  const { layers, consumed } = drawFromLayers([subdoc], 15);
  assert.equal(consumed[0].shots, 15);
  assert.deepEqual(layers, [{ shots: 4, unitCost: 250, batch: "b1" }]);
});

test("layersFromBottles turns opened bottles into cost layers", () => {
  const allocations = [
    { batch: { _id: "batchA" }, quantity: 2, unitCost: 30000 },
    { batch: { _id: "batchB" }, quantity: 1, unitCost: 33000 },
  ];
  const layers = layersFromBottles(allocations, 24);
  assert.equal(layers.length, 2);
  assert.deepEqual(layers[0], {
    shots: 48,
    unitCost: 30000 / 24,
    batch: "batchA",
  });
  assert.equal(layers[1].shots, 24);
  assert.equal(layers[1].unitCost, 33000 / 24);
  // Two bottles open = 48 + 24 shots in the pool
  assert.equal(poolSize(layers), 72);
});

const StockBatch = require("../models/StockBatch");

// Group a list of batches by product id, as a Map of arrays
const groupByProduct = (batches) => {
  const map = new Map();
  for (const b of batches) {
    const key = String(b.product);
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(b);
  }
  return map;
};

// How much the bottles on the shelf really cost, counted batch by batch:
// every bottle at the cost of the batch it actually came from. Items with
// no batches yet (before the one-time migration) keep the old simple maths.
const stockCost = (product, batches) => {
  if (!batches || batches.length === 0)
    return product.currentStock * product.costPrice;
  let cost = 0;
  let counted = 0;
  for (const b of batches) {
    cost += b.remaining * b.costPerBottle;
    counted += b.remaining;
  }
  // Anything the batches do not explain keeps the old cost, never less
  const gap = product.currentStock - counted;
  if (gap > 0) cost += gap * product.costPrice;
  return cost;
};

// Load every batch that still holds stock for these products, grouped by product
const loadStockBatches = async (productIds) => {
  if (!productIds || productIds.length === 0) return new Map();
  const batches = await StockBatch.find({
    product: { $in: productIds },
    remaining: { $gt: 0 },
  });
  return groupByProduct(batches);
};

// What the open shot pool is worth: what the shots cost (their bottles'
// batch costs divided up) and what they will sell for
const poolValue = (product) => {
  const cost = (product.shotLayers || []).reduce(
    (sum, l) => sum + (l.shots || 0) * (l.unitCost || 0),
    0,
  );
  return {
    cost,
    value: (product.openShots || 0) * (product.shotPrice || 0),
  };
};

// Everything the shop owns for one item: bottles on the shelf at their
// own batch costs, plus the open shot pool on top
const stockValue = (product, batches) => {
  const shelf = stockCost(product, batches);
  const pool = poolValue(product);
  return {
    cost: shelf + pool.cost,
    value: product.currentStock * product.sellingPrice + pool.value,
  };
};

module.exports = {
  groupByProduct,
  stockCost,
  stockValue,
  poolValue,
  loadStockBatches,
};

// First in, first out: the oldest stock on the shelf is sold first, exactly
// like a shop works. These functions are pure so they can be tested without
// a database; the controllers do the reading and writing.

// Oldest delivery first. Ties are broken by creation time, then by id, so
// the order is always the same no matter how the database returns them.
const sortOldestFirst = (batches) =>
  [...batches].sort((a, b) => {
    const byDate =
      new Date(a.date || 0).getTime() - new Date(b.date || 0).getTime();
    if (byDate !== 0) return byDate;
    const byCreated =
      new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime();
    if (byCreated !== 0) return byCreated;
    return String(a._id || "").localeCompare(String(b._id || ""));
  });

// How many pieces are still on the shelf across these batches
const available = (batches) =>
  batches.reduce((n, b) => n + (b.remaining || 0), 0);

// Take `qty` pieces from the oldest batches first.
// Returns allocations of { batch, quantity, unitCost } and how many pieces
// could not be found (shortfall). Never takes more than a batch holds.
const allocate = (batches, qty) => {
  let left = Math.max(0, Math.floor(qty));
  const allocations = [];
  for (const batch of sortOldestFirst(batches)) {
    if (left <= 0) break;
    const take = Math.min(left, batch.remaining || 0);
    if (take <= 0) continue;
    allocations.push({
      batch,
      quantity: take,
      unitCost: batch.costPerBottle,
    });
    left -= take;
  }
  return { allocations, shortfall: left };
};

// What all these allocations cost together, in money
const allocationsCost = (allocations) =>
  allocations.reduce((sum, a) => sum + a.quantity * a.unitCost, 0);

// The one cost per piece to write on a sale: the real total cost divided by
// the pieces sold. One sale that crosses two batches gets this exact average.
const weightedCost = (allocations, quantity) => {
  if (!(quantity > 0)) return 0;
  return allocationsCost(allocations) / quantity;
};

module.exports = {
  sortOldestFirst,
  available,
  allocate,
  allocationsCost,
  weightedCost,
};

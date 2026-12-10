// The open pool of shots: bottles that were opened and poured into the
// pool, each with its own cost per shot (that bottle's batch cost divided
// by the shots per bottle). Pure functions, so they can be tested without
// a database; the sale controller does the reading and writing.

// How many whole bottles must be opened so the pool can cover `shots`.
// The pool is used first, then whole bottles are opened from the shelf.
const bottlesToOpen = (openShots, shots, shotsPerBottle) => {
  const spb = shotsPerBottle > 0 ? shotsPerBottle : 24;
  const pool = openShots > 0 ? openShots : 0;
  return Math.max(0, Math.ceil((shots - pool) / spb));
};

// How many shots are sitting in the pool
const poolSize = (layers) =>
  (layers || []).reduce((n, l) => n + (l.shots || 0), 0);

// A layer may arrive as a plain object or as a mongoose subdocument.
// Spreading a subdocument keeps its internal _doc with the OLD values, so
// always work from a plain copy before changing the shot count.
const plain = (layer) =>
  layer && typeof layer.toObject === "function" ? layer.toObject() : { ...layer };

// Draw `shots` from the layers, oldest bottle first (first in, first out).
// Returns the shots taken with their cost, the layers that are left, and
// how many shots could not be found (shortfall).
const drawFromLayers = (layers, shots) => {
  let left = Math.max(0, Math.floor(shots));
  const consumed = [];
  const leftOver = [];
  for (const raw of layers || []) {
    const layer = plain(raw);
    if (left <= 0) {
      leftOver.push(layer);
      continue;
    }
    const take = Math.min(left, layer.shots || 0);
    if (take > 0) {
      consumed.push({
        batch: layer.batch,
        shots: take,
        unitCost: layer.unitCost,
      });
      left -= take;
    }
    const rest = (layer.shots || 0) - take;
    if (rest > 0) leftOver.push({ ...layer, shots: rest });
  }
  return { consumed, layers: leftOver, shortfall: left };
};

// What all these consumed shots cost together, in money
const shotsCost = (consumed) =>
  consumed.reduce((sum, c) => sum + c.shots * c.unitCost, 0);

// The bottles about to be opened become new layers, one per bottle batch
const layersFromBottles = (allocations, shotsPerBottle) => {
  const spb = shotsPerBottle > 0 ? shotsPerBottle : 24;
  return (allocations || []).map((a) => ({
    shots: a.quantity * spb,
    unitCost: a.unitCost / spb,
    batch: a.batch._id,
  }));
};

module.exports = {
  bottlesToOpen,
  poolSize,
  drawFromLayers,
  shotsCost,
  layersFromBottles,
};

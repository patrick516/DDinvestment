// Shows a total number of pieces as packs + singles, e.g. 77 with 24 per pack = "3 packs + 5 pcs"
export const crateText = (total: number, perCrate: number) => {
  // Items sold one by one are just shown as pieces
  if (perCrate <= 1) return `${total} pcs`;
  // Whole packs, and what is left over after them
  const packs = Math.floor(total / perCrate);
  const pieces = total % perCrate;
  return `${packs} ${packs === 1 ? "pack" : "packs"} + ${pieces} pcs`;
};
export const money = (n: number) => `MK ${Math.round(n).toLocaleString()}`;

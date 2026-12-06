// Shows a total number of pieces as crates + loose pieces, e.g. 77 with 24 per crate = "3 crates + 5 pcs"
export const crateText = (total: number, perCrate: number) => {
  // Items not sold in crates (like a single packet) are just shown as pieces
  if (perCrate <= 1) return `${total} pcs`;
  // Whole crates, and what is left over after them
  const crates = Math.floor(total / perCrate);
  const pieces = total % perCrate;
  return `${crates} ${crates === 1 ? "crate" : "crates"} + ${pieces} pcs`;
};
export const money = (n: number) => `MK ${Math.round(n).toLocaleString()}`;

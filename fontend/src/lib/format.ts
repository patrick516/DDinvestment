// Stock is always shown as a simple number of pieces, e.g. "77 pcs"
export const crateText = (total: number) => `${total} pcs`;
export const money = (n: number) => `MK ${Math.round(n).toLocaleString()}`;

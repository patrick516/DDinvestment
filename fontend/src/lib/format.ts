import type { Product } from "@/types";

// Stock is always shown as a simple number of pieces, e.g. "77 pcs"
export const crateText = (total: number) => `${total} pcs`;
export const money = (n: number) => `MK ${Math.round(n).toLocaleString()}`;

// What one piece on the shelf really costs: the average across the batches
// it came from. Owners only — the server never sends stockCost to attendants,
// and costPrice (the last delivery's cost) is the fallback.
export const unitCost = (p: Product) =>
  p.stockCost !== undefined && p.currentStock > 0
    ? p.stockCost / p.currentStock
    : p.costPrice;

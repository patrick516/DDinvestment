import type { Product } from "@/types";

// Stock is always shown as a simple number of pieces, e.g. "77 pcs"
export const crateText = (total: number) => `${total} pcs`;
export const money = (n: number) => `MK ${Math.round(n).toLocaleString()}`;

// Typing money: digits only, thousands separated as you go, and never
// allowed to exceed what the customer actually owes. "300000000" against
// a MK 1,500 balance instantly reads "1,500".
export const typeMoney = (raw: string, max: number) => {
  const n = Math.min(Number(raw.replace(/\D/g, "")) || 0, Math.max(0, max));
  return n ? n.toLocaleString("en-US") : "";
};

// The number behind the formatted string: "1,500" → 1500
export const typedAmount = (s: string) => Number(s.replace(/\D/g, "")) || 0;

// What one piece on the shelf really costs: the average across the batches
// it came from. Owners only — the server never sends stockCost to attendants,
// and costPrice (the last delivery's cost) is the fallback.
export const unitCost = (p: Product) =>
  p.stockCost !== undefined && p.currentStock > 0
    ? p.stockCost / p.currentStock
    : p.costPrice;

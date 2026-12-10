import { useState } from "react";
import { useOutletContext } from "react-router-dom";
import { Search, Wine } from "lucide-react";
import { imageUrl } from "@/lib/api";
import { crateText, unitCost } from "@/lib/format";
import type { LayoutContext, Product } from "@/types";
import CategoryChips from "@/components/CategoryChips";

type Props = {
  products: Product[];
  // Called with the item she taps
  onPick: (product: Product) => void;
  // How many cards per row on each screen size (the default fills a wide page)
  gridClass?: string;
};

export default function ProductSelect({
  products,
  onPick,
  gridClass = "sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4",
}: Props) {
  // Only the owner sees cost and profit
  const { user, lowStockThreshold } = useOutletContext<LayoutContext>();
  const isOwner = user?.role === "owner";
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");

  // Category names for the filter buttons
  const categories = [...new Set(products.map((p) => p.category))].sort();
  // Match the chosen category, and the typed text against name, size and category
  const matches = products.filter(
    (p) =>
      (!cat || p.category === cat) &&
      `${p.name} ${p.size} ${p.category}`
        .toLowerCase()
        .includes(q.toLowerCase()),
  );
  // Show at most 60 at a time, so the page stays fast
  const shown = matches.slice(0, 60);

  return (
    <div className="space-y-3">
      <label className="glass flex h-14 items-center gap-3 px-4 !rounded-2xl">
        <Search size={20} className="text-muted-foreground" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search for an item"
          className="w-full bg-transparent outline-none"
        />
      </label>
      <CategoryChips categories={categories} value={cat} onChange={setCat} />

      {shown.length === 0 && (
        <p className="glass p-6 text-center text-sm text-muted-foreground">
          No item found
        </p>
      )}

      <div className={`grid gap-3 ${gridClass}`}>
        {shown.map((p) => {
          // Shots can still be sold while bottles last, and vice versa, so
          // an item is only empty when neither unit has anything left
          const pool = p.openShots || 0;
          const spb = p.shotsPerBottle || 24;
          const empty = p.sellByShots
            ? pool + p.currentStock * spb === 0
            : p.currentStock === 0;
          const low =
            !empty && p.currentStock <= lowStockThreshold && pool === 0;
          // The card leads with the unit the item sells in by default
          const price = p.sellByShots ? p.shotPrice || 0 : p.sellingPrice;
          const cost = p.sellByShots ? unitCost(p) / spb : unitCost(p);
          return (
            // On a phone: a compact row. On a large screen: a card with a big photo
            <button
              key={p._id}
              type="button"
              onClick={() => onPick(p)}
              className={`glass flex items-center gap-3 p-3 text-left transition active:scale-95 lg:flex-col lg:items-stretch lg:gap-0 lg:overflow-hidden lg:p-0 lg:hover:shadow-xl ${empty ? "opacity-60" : ""}`}
            >
              <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-secondary lg:h-44 lg:w-full lg:rounded-none">
                {p.image ? (
                  <img
                    src={imageUrl(p.image)}
                    alt={p.name}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <Wine className="h-6 w-6 text-muted-foreground lg:h-12 lg:w-12" />
                )}
              </div>
              <div className="min-w-0 flex-1 lg:space-y-1 lg:p-4 lg:pb-2">
                <p className="truncate font-semibold">
                  {p.name} {p.size}
                </p>
                <p className="text-xs text-muted-foreground">{p.category}</p>
                {/* Red when the stock is low, with the exact amount left */}
                <p
                  className={`text-sm font-medium ${low ? "text-destructive" : "text-muted-foreground"}`}
                >
                  {empty
                    ? "Out of stock"
                    : p.sellByShots
                      ? `${pool} shots open · ${p.currentStock} bottles`
                      : crateText(p.currentStock)}
                </p>
                {/* Shot items still sell whole bottles, so both prices show */}
                {p.sellByShots && !empty && (
                  <p className="text-xs text-muted-foreground">
                    Bottle MK {p.sellingPrice.toLocaleString()}
                  </p>
                )}
                {isOwner && (
                  <p className="hidden text-xs text-muted-foreground lg:block">
                    Cost MK {Math.round(cost).toLocaleString()} · Profit MK{" "}
                    {Math.round(price - cost).toLocaleString()}
                  </p>
                )}
              </div>
              <p className="text-sm font-bold lg:px-4 lg:pb-4 lg:text-lg">
                MK {price.toLocaleString()}
                {p.sellByShots && (
                  <span className="text-xs font-medium text-muted-foreground">
                    {" "}
                    / shot
                  </span>
                )}
              </p>
            </button>
          );
        })}
      </div>
      {matches.length > shown.length && (
        <p className="text-center text-sm text-muted-foreground">
          Showing the first 60. Type to narrow the list.
        </p>
      )}
    </div>
  );
}

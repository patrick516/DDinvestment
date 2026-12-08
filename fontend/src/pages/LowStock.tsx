import { useEffect, useState } from "react";
import { useNavigate, useOutletContext } from "react-router-dom";
import { ArrowLeft, Wine } from "lucide-react";
import { api, imageUrl } from "@/lib/api";
import { crateText } from "@/lib/format";
import type { LayoutContext, Product } from "@/types";
import BigButton from "@/components/BigButton";

export default function LowStock() {
  const navigate = useNavigate();
  const { lowStockThreshold } = useOutletContext<LayoutContext>();
  // null = still loading, [] = nothing is low
  const [items, setItems] = useState<Product[] | null>(null);
  const [error, setError] = useState("");

  // When the screen opens, ask the backend for the items at or below their low level
  useEffect(() => {
    api<{ data: Product[] }>("/products/low-stock")
      .then((r) => setItems(r.data))
      .catch((err) =>
        setError(err instanceof Error ? err.message : "Something went wrong"),
      );
  }, []);

  return (
    <main className="mx-auto max-w-2xl space-y-5">
      {/* Top bar with a back button */}
      <header className="flex items-center gap-3">
        <button
          onClick={() => navigate("/")}
          aria-label="Back"
          className="glass flex h-12 w-12 items-center justify-center !rounded-2xl"
        >
          <ArrowLeft size={22} />
        </button>
        <div>
          <h1 className="text-xl font-bold">Low stock</h1>
          <p className="text-sm text-muted-foreground">
            {items ? `${items.length} to replenish` : "Loading..."}
          </p>
        </div>
      </header>

      {error && (
        <p className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">
          {error}
        </p>
      )}

      {/* Friendly message when nothing is low */}
      {items && items.length === 0 && (
        <div className="glass p-6 text-center">
          <p className="font-semibold">Everything is well stocked.</p>
          <p className="text-sm text-muted-foreground">
            Items that run low will appear here.
          </p>
        </div>
      )}

      {/* One card per low item */}
      {items?.map((p) => (
        <article key={p._id} className="glass space-y-3 p-4">
          <div className="flex items-center gap-4">
            {/* The photo, or a glass icon when there is no photo */}
            <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-secondary">
              {p.image ? (
                <img
                  src={imageUrl(p.image)}
                  alt={p.name}
                  className="h-full w-full object-cover"
                />
              ) : (
                <Wine className="text-muted-foreground" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate font-bold">
                {p.name} {p.size}
              </p>
              <p className="text-sm text-muted-foreground">{p.category}</p>
            </div>
          </div>

          {/* Two small boxes: what is left, and the level that triggers the warning */}
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-xl bg-destructive/10 p-3">
              <p className="text-muted-foreground">In stock</p>
              <p className="font-bold text-destructive">
                {p.currentStock === 0
                  ? "Out of stock"
                  : crateText(p.currentStock)}
              </p>
            </div>
            <div className="rounded-xl bg-secondary p-3">
              <p className="text-muted-foreground">Low level</p>
              <p className="font-bold">
                {crateText(lowStockThreshold)}
              </p>
            </div>
          </div>

          {/* Opens Stock In with this item already chosen */}
          <BigButton onClick={() => navigate(`/stock-in?product=${p._id}`)}>
            Replenish
          </BigButton>
        </article>
      ))}
    </main>
  );
}

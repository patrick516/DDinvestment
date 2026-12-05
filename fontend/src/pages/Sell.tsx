import { useEffect, useRef, useState } from "react";
import {
  useLocation,
  useOutletContext,
  useSearchParams,
} from "react-router-dom";
import { ChevronDown, Minus, Plus, ShoppingCart, Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import type { LayoutContext, Product } from "@/types";
import BigButton from "@/components/BigButton";
import ProductSelect from "@/components/ProductSelect";
import Thumb from "@/components/Thumb";

// One item in the basket and how many of it
type Line = { product: Product; qty: number };
const mk = (n: number) => `MK ${n.toLocaleString()}`;

export default function Sell() {
  const { user } = useOutletContext<LayoutContext>();
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const [products, setProducts] = useState<Product[] | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const [error, setError] = useState("");
  // The total of the sale that was just completed
  const [doneTotal, setDoneTotal] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  // Remembers which scan we already added, so it is never added twice
  const handled = useRef("");

  const load = () =>
    api<{ data: Product[] }>("/products")
      .then((r) => setProducts(r.data))
      .catch((err) =>
        setError(err instanceof Error ? err.message : "Something went wrong"),
      );

  useEffect(() => {
    load();
  }, []);

  // Add one piece of an item to the basket
  const add = (p: Product) => {
    setDoneTotal(null);
    setError("");
    if (p.currentStock < 1) return setError(`${p.name} is out of stock`);
    setLines((prev) => {
      const i = prev.findIndex((l) => l.product._id === p._id);
      // New item: start at 1. Already there: add 1, but never more than the stock
      if (i < 0) return [...prev, { product: p, qty: 1 }];
      return prev.map((l, j) =>
        j === i ? { ...l, qty: Math.min(l.qty + 1, p.currentStock) } : l,
      );
    });
  };

  // When the Scan button sends us here with ?product=..., add that item once
  useEffect(() => {
    const id = params.get("product");
    if (!id || !products || handled.current === location.key) return;
    handled.current = location.key;
    const p = products.find((x) => x._id === id);
    if (p) add(p);
    setParams({}, { replace: true });
  }, [products, params, location.key]);

  // Set a quantity, kept between 1 and the stock available
  const setQty = (id: string, value: number) =>
    setLines((prev) =>
      prev.map((l) =>
        l.product._id === id
          ? { ...l, qty: Math.max(1, Math.min(l.product.currentStock, value)) }
          : l,
      ),
    );
  const remove = (id: string) =>
    setLines((prev) => prev.filter((l) => l.product._id !== id));

  // The maths: everything is worked out from the basket
  const pieces = lines.reduce((s, l) => s + l.qty, 0);
  const total = lines.reduce((s, l) => s + l.qty * l.product.sellingPrice, 0);
  const profit = lines.reduce(
    (s, l) => s + l.qty * (l.product.sellingPrice - l.product.costPrice),
    0,
  );

  const complete = async () => {
    setError("");
    setLoading(true);
    try {
      await api("/sales", {
        method: "POST",
        body: JSON.stringify({
          items: lines.map((l) => ({
            productId: l.product._id,
            quantity: l.qty,
          })),
        }),
      });
      setDoneTotal(total);
      setLines([]);
      // Stock changed, so get the fresh numbers
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold">Sell</h1>
        <p className="text-sm text-muted-foreground">
          Tap an item or use Scan. Each starts at 1.
        </p>
      </div>

      {/* Phone only: a strip that stays at the top and jumps to the basket */}
      {lines.length > 0 && (
        <button
          onClick={() =>
            document
              .getElementById("basket")
              ?.scrollIntoView({ behavior: "smooth" })
          }
          className="sticky top-16 z-10 flex w-full items-center justify-between rounded-2xl bg-primary px-4 py-3 font-semibold text-primary-foreground shadow-lg shadow-primary/30 xl:hidden"
        >
          <span className="flex items-center gap-2">
            <ShoppingCart size={20} /> {pieces} pcs · {mk(total)}
          </span>
          <span className="flex items-center gap-1 text-sm">
            Review <ChevronDown size={18} />
          </span>
        </button>
      )}

      {error && (
        <p className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">
          {error}
        </p>
      )}
      {doneTotal !== null && (
        <p className="rounded-xl bg-emerald-100 p-3 font-medium text-emerald-800">
          Sale saved. Total {mk(doneTotal)}.
        </p>
      )}

      {/* Very wide screens: items on the left, basket on the right */}
      <div className="space-y-5 xl:grid xl:grid-cols-[1fr_360px] xl:items-start xl:gap-6 xl:space-y-0">
        <div>
          {products && (
            <ProductSelect
              products={products}
              onPick={add}
              gridClass="sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-2 2xl:grid-cols-3"
            />
          )}
        </div>

        <aside id="basket" className="space-y-3 xl:sticky xl:top-24">
          <h2 className="text-lg font-bold">
            Basket{" "}
            {lines.length > 0 && (
              <span className="text-muted-foreground">({pieces} pcs)</span>
            )}
          </h2>
          {lines.length === 0 && (
            <p className="glass p-6 text-center text-sm text-muted-foreground">
              Tap an item to add it to the sale.
            </p>
          )}

          {lines.map(({ product: p, qty }) => (
            <article key={p._id} className="glass space-y-3 p-3">
              <div className="flex items-center gap-3">
                <Thumb image={p.image} name={p.name} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">
                    {p.name} {p.size}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {mk(p.sellingPrice)} each · {p.currentStock} in stock
                  </p>
                </div>
                <button
                  onClick={() => remove(p._id)}
                  aria-label="Remove"
                  className="flex h-10 w-10 items-center justify-center rounded-xl text-destructive hover:bg-destructive/10"
                >
                  <Trash2 size={18} />
                </button>
              </div>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setQty(p._id, qty - 1)}
                    aria-label="Less"
                    className="flex h-11 w-11 items-center justify-center rounded-xl bg-secondary"
                  >
                    <Minus size={18} />
                  </button>
                  <input
                    type="number"
                    inputMode="numeric"
                    value={qty}
                    onChange={(e) =>
                      setQty(p._id, Math.floor(Number(e.target.value)) || 1)
                    }
                    className="h-11 w-16 rounded-xl border border-input bg-white/80 text-center font-semibold outline-none focus:border-primary"
                  />
                  <button
                    onClick={() => setQty(p._id, qty + 1)}
                    aria-label="More"
                    className="flex h-11 w-11 items-center justify-center rounded-xl bg-secondary"
                  >
                    <Plus size={18} />
                  </button>
                </div>
                <p className="text-lg font-bold">{mk(qty * p.sellingPrice)}</p>
              </div>
            </article>
          ))}

          {/* Total and the button, shown once the basket has something */}
          {lines.length > 0 && (
            <div className="glass space-y-3 p-4">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Total</span>
                <span className="text-2xl font-bold">{mk(total)}</span>
              </div>
              {user?.role === "owner" && (
                <p className="text-right text-sm text-muted-foreground">
                  Profit on this sale: {mk(profit)}
                </p>
              )}
              <BigButton onClick={complete} loading={loading}>
                Complete sale
              </BigButton>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

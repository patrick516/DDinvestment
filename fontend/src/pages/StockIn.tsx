import { useEffect, useRef, useState, type FormEvent } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import { api } from "@/lib/api";
import { crateText } from "@/lib/format";
import type { Product } from "@/types";
import BigButton from "@/components/BigButton";
import Field from "@/components/Field";
import ProductSelect from "@/components/ProductSelect";
import ScanCounter from "@/components/ScanCounter";
import Thumb from "@/components/Thumb";

export default function StockIn() {
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const [products, setProducts] = useState<Product[] | null>(null);
  const [selected, setSelected] = useState<Product | null>(null);
  const [quantity, setQuantity] = useState("");
  // Units counted by the optional scanner; the quantity field stays the truth
  const [scanned, setScanned] = useState(0);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  // Remembers which scan or Replenish tap we already used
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

  // Scan or Replenish sends us here with ?product=..., so choose that item
  useEffect(() => {
    const id = params.get("product");
    if (!id || !products || handled.current === location.key) return;
    handled.current = location.key;
    const p = products.find((x) => x._id === id);
    if (p) {
      setSelected(p);
      setScanned(0);
      setMessage("");
    }
    setParams({}, { replace: true });
  }, [products, params, location.key]);

  // How many pieces arrived
  const total = Number(quantity) || 0;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setError("");
    setLoading(true);
    try {
      const r = await api<{ data: { currentStock: number } }>("/stock-in", {
        method: "POST",
        body: JSON.stringify({
          productId: selected._id,
          quantity: total,
          note,
        }),
      });
      setMessage(
        `Added ${total} pcs of ${selected.name}. Stock is now ${crateText(r.data.currentStock)}.`,
      );
      // Clear the form for the next delivery
      setSelected(null);
      setQuantity("");
      setScanned(0);
      setNote("");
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
        <h1 className="text-2xl font-bold">Stock In</h1>
        <p className="text-sm text-muted-foreground">
          Record a delivery you received.
        </p>
      </div>

      {message && (
        <p className="rounded-xl bg-emerald-100 p-3 font-medium text-emerald-800">
          {message}
        </p>
      )}
      {error && (
        <p className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">
          {error}
        </p>
      )}

      {/* Step 1: choose the item. Step 2: say how much arrived */}
      {!selected && products && (
        <ProductSelect
          products={products}
          onPick={(p) => {
            setSelected(p);
            setScanned(0);
            setMessage("");
          }}
        />
      )}

      {selected && (
        <form
          onSubmit={submit}
          className="glass mx-auto w-full max-w-2xl space-y-4 p-4"
        >
          <div className="flex items-center gap-3">
            <Thumb image={selected.image} name={selected.name} />
            <div className="min-w-0 flex-1">
              <p className="truncate font-bold">
                {selected.name} {selected.size}
              </p>
              <p className="text-sm text-muted-foreground">
                Now: {crateText(selected.currentStock)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setSelected(null);
                setScanned(0);
              }}
              className="text-sm font-medium text-muted-foreground underline"
            >
              Change
            </button>
          </div>

          <Field
            label="Quantity (pcs)"
            type="number"
            inputMode="numeric"
            min={0}
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            placeholder="e.g. 24"
            autoFocus
          />
          <ScanCounter
            barcode={selected.barcode}
            target={total}
            count={scanned}
            onCount={setScanned}
          />
          <Field
            label="Note (optional)"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="e.g. supplier name"
          />

          <p className="rounded-xl bg-secondary p-3 text-center">
            Receiving <b>{total} pcs</b> → stock becomes{" "}
            <b>{crateText(selected.currentStock + total)}</b>
          </p>
          <BigButton type="submit" loading={loading} disabled={total < 1}>
            Save delivery
          </BigButton>
        </form>
      )}
    </div>
  );
}

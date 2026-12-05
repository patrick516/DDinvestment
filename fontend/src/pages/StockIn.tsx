import { useEffect, useRef, useState, type FormEvent } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import { api } from "@/lib/api";
import { crateText } from "@/lib/format";
import type { Product } from "@/types";
import BigButton from "@/components/BigButton";
import Field from "@/components/Field";
import ProductSelect from "@/components/ProductSelect";
import Thumb from "@/components/Thumb";

export default function StockIn() {
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const [products, setProducts] = useState<Product[] | null>(null);
  const [selected, setSelected] = useState<Product | null>(null);
  const [crates, setCrates] = useState("");
  const [pieces, setPieces] = useState("");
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
      setMessage("");
    }
    setParams({}, { replace: true });
  }, [products, params, location.key]);

  // Crates and loose pieces turned into a total of single pieces
  const perCrate = selected?.bottlesPerCrate ?? 1;
  const total = (Number(crates) || 0) * perCrate + (Number(pieces) || 0);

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
          crates: Number(crates) || 0,
          bottles: Number(pieces) || 0,
          note,
        }),
      });
      setMessage(
        `Added ${total} pcs of ${selected.name}. Stock is now ${crateText(r.data.currentStock, perCrate)}.`,
      );
      // Clear the form for the next delivery
      setSelected(null);
      setCrates("");
      setPieces("");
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
                Now: {crateText(selected.currentStock, perCrate)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelected(null)}
              className="text-sm font-medium text-muted-foreground underline"
            >
              Change
            </button>
          </div>

          {/* Crates are shown only for items sold in crates or packs */}
          <div className="grid grid-cols-2 gap-3">
            {perCrate > 1 && (
              <Field
                label={`Crates (${perCrate} each)`}
                type="number"
                inputMode="numeric"
                min={0}
                value={crates}
                onChange={(e) => setCrates(e.target.value)}
              />
            )}
            <Field
              label="Loose pieces"
              type="number"
              inputMode="numeric"
              min={0}
              value={pieces}
              onChange={(e) => setPieces(e.target.value)}
            />
          </div>
          <Field
            label="Note (optional)"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="e.g. supplier name"
          />

          <p className="rounded-xl bg-secondary p-3 text-center">
            Receiving <b>{total} pcs</b> → stock becomes{" "}
            <b>{crateText(selected.currentStock + total, perCrate)}</b>
          </p>
          <BigButton type="submit" loading={loading} disabled={total < 1}>
            Save delivery
          </BigButton>
        </form>
      )}
    </div>
  );
}

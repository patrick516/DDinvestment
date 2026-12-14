import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import { api } from "@/lib/api";
import { crateText, money } from "@/lib/format";
import type { Product, StockInRecord } from "@/types";
import BigButton from "@/components/BigButton";
import Field from "@/components/Field";
import ProductSelect from "@/components/ProductSelect";
import ScanCounter from "@/components/ScanCounter";
import Thumb from "@/components/Thumb";

// Today as YYYY-MM-DD, the format input[type=date] speaks
const todayKey = () => new Date().toLocaleDateString("en-CA");
// "Mon 12 Dec 2026" for a YYYY-MM-DD day
const dayLabel = (day: string) =>
  new Date(`${day}T12:00:00`).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });

export default function StockIn() {
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const [products, setProducts] = useState<Product[] | null>(null);
  // "new" = the delivery form, "history" = every delivery already recorded
  const [tab, setTab] = useState<"new" | "history">("new");
  const [selected, setSelected] = useState<Product | null>(null);
  const [quantity, setQuantity] = useState("");
  // What one bottle of this delivery costs. Pre-filled with the last cost,
  // so the owner only changes it when the price actually changed.
  const [cost, setCost] = useState("");
  // The day the delivery arrived. Back-date it if it was forgotten yesterday
  const [date, setDate] = useState(todayKey());
  // Units counted by the optional scanner; the quantity field stays the truth
  const [scanned, setScanned] = useState(0);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  // Remembers which scan or Replenish tap we already used
  const handled = useRef("");
  // History: the deliveries, and the date filter over them
  const [rows, setRows] = useState<StockInRecord[] | null>(null);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [historyError, setHistoryError] = useState("");

  const load = () =>
    api<{ data: Product[] }>("/products")
      .then((r) => setProducts(r.data))
      .catch((err) =>
        setError(err instanceof Error ? err.message : "Something went wrong"),
      );

  useEffect(() => {
    load();
  }, []);

  // Every delivery in the chosen window, newest first
  useEffect(() => {
    if (tab !== "history") return;
    setHistoryError("");
    const q = new URLSearchParams();
    if (from) q.set("from", from);
    if (to) q.set("to", to);
    const suffix = q.toString() ? `?${q.toString()}` : "";
    api<{ data: StockInRecord[] }>(`/stock-in${suffix}`)
      .then((r) => setRows(r.data))
      .catch((err) =>
        setHistoryError(
          err instanceof Error ? err.message : "Something went wrong",
        ),
      );
  }, [tab, from, to]);

  // Choosing an item pre-fills the cost with the last one she paid
  const pick = (p: Product) => {
    setSelected(p);
    setScanned(0);
    setCost(p.costPrice > 0 ? String(p.costPrice) : "");
    setMessage("");
  };

  // Scan or Replenish sends us here with ?product=..., so choose that item
  useEffect(() => {
    const id = params.get("product");
    if (!id || !products || handled.current === location.key) return;
    handled.current = location.key;
    const p = products.find((x) => x._id === id);
    if (p) {
      setTab("new");
      pick(p);
    }
    setParams({}, { replace: true });
  }, [products, params, location.key]);

  // How many pieces arrived
  const total = Number(quantity) || 0;
  const costEach = cost === "" ? 0 : Number(cost) || 0;
  const deliveryCost = total * costEach;
  const isPastDate = date !== todayKey();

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
          // This delivery's own cost, kept in its own batch so the bottles
          // already on the shelf keep costing what they always cost
          costPerBottle: cost === "" ? undefined : Number(cost),
          // The day it arrived: a past day becomes its own FIFO batch from
          // that day, with this delivery's price
          date,
          note,
        }),
      });
      setMessage(
        `Added ${total} pcs of ${selected.name}${isPastDate ? ` (dated ${dayLabel(date)})` : ""}. Stock is now ${crateText(r.data.currentStock)}.`,
      );
      // Clear the form for the next delivery
      setSelected(null);
      setQuantity("");
      setCost("");
      setDate(todayKey());
      setScanned(0);
      setNote("");
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  // Deliveries grouped under their own day, newest day first
  const groups = useMemo(() => {
    const map = new Map<string, StockInRecord[]>();
    for (const r of rows ?? []) {
      const key = new Date(r.date).toLocaleDateString("en-CA");
      const list = map.get(key);
      if (list) list.push(r);
      else map.set(key, [r]);
    }
    return [...map.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [rows]);

  // The two tabs, same pill style as the Reports page
  const Tabs = (
    <div className="flex gap-2">
      {(
        [
          ["new", "New delivery"],
          ["history", "History"],
        ] as const
      ).map(([k, label]) => (
        <button
          key={k}
          onClick={() => setTab(k)}
          className={`rounded-full px-5 py-2 text-sm font-medium transition ${tab === k ? "bg-primary text-primary-foreground" : "glass !rounded-full"}`}
        >
          {label}
        </button>
      ))}
    </div>
  );

  if (tab === "history") {
    return (
      <div className="space-y-5">
        <div>
          <h1 className="text-2xl font-bold">Stock In</h1>
          <p className="text-sm text-muted-foreground">
            Every delivery already recorded, newest first.
          </p>
        </div>
        {Tabs}

        <div className="grid grid-cols-2 gap-3">
          <Field
            label="From"
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
          <Field
            label="To"
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
          />
        </div>

        {historyError && (
          <p className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">
            {historyError}
          </p>
        )}
        {rows && rows.length === 0 && (
          <p className="glass p-6 text-center text-sm text-muted-foreground">
            No deliveries{from || to ? " in that period" : " recorded yet"}
          </p>
        )}
        {rows && rows.length > 0 && (
          <p className="text-sm text-muted-foreground">
            {rows.length} {rows.length === 1 ? "delivery" : "deliveries"}
            {from || to
              ? ` from ${from ? dayLabel(from) : "the start"} to ${to ? dayLabel(to) : "today"}`
              : ""}
          </p>
        )}

        <div className="space-y-4">
          {groups.map(([day, list]) => (
            <div key={day} className="space-y-2">
              <h2 className="text-sm font-bold uppercase tracking-wide text-muted-foreground">
                {dayLabel(day)}
              </h2>
              <div className="space-y-2">
                {list.map((r) => (
                  <div
                    key={r._id}
                    className="glass flex items-center gap-3 p-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">
                        {r.product.name} {r.product.size}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {crateText(r.quantity)} at {money(r.costPerBottle)} each
                        {r.note ? ` · ${r.note}` : ""}
                      </p>
                    </div>
                    <p className="shrink-0 font-semibold">
                      {money(r.quantity * r.costPerBottle)}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold">Stock In</h1>
        <p className="text-sm text-muted-foreground">
          Record a delivery you received.
        </p>
      </div>
      {Tabs}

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
        <ProductSelect products={products} onPick={pick} />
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
            label="Date received"
            type="date"
            value={date}
            max={todayKey()}
            onChange={(e) => setDate(e.target.value || todayKey())}
          />
          {isPastDate && (
            <p className="rounded-xl bg-amber-100 p-3 text-center text-sm font-medium text-amber-800">
              Back-dated: these bottles join the shelf as their own batch from{" "}
              {dayLabel(date)}, keeping this delivery's price.
            </p>
          )}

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
            label="Cost per bottle (MK)"
            type="number"
            inputMode="decimal"
            min={0}
            step="any"
            value={cost}
            onChange={(e) => setCost(e.target.value)}
            placeholder="e.g. 30000"
          />
          <Field
            label="Note (optional)"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="e.g. supplier name"
          />

          <p className="rounded-xl bg-secondary p-3 text-center">
            Receiving <b>{total} pcs</b> at <b>{money(costEach)}</b> each =
            <b> {money(deliveryCost)}</b> → stock becomes{" "}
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

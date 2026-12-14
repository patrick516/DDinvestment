import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { api } from "@/lib/api";
import { crateText } from "@/lib/format";
import type { Product, StockCountRecord } from "@/types";
import CategoryChips from "@/components/CategoryChips";
import CountSheet from "@/components/CountSheet";
import Field from "@/components/Field";
import Thumb from "@/components/Thumb";

export default function StockTake() {
  const [products, setProducts] = useState<Product[] | null>(null);
  // The counts saved on the chosen day
  const [counts, setCounts] = useState<StockCountRecord[]>([]);
  // The item whose count window is open
  const [open, setOpen] = useState<Product | null>(null);
  // Which day is being counted / reviewed, as YYYY-MM-DD
  const [day, setDay] = useState(() => new Date().toLocaleDateString("en-CA"));
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const [error, setError] = useState("");

  const onError = (err: unknown) =>
    setError(err instanceof Error ? err.message : "Something went wrong");
  // Today as YYYY-MM-DD, so "counted today" survives closing the app and coming back
  const today = new Date().toLocaleDateString("en-CA");
  const isPast = day !== today;
  // "12 Dec 2026" for the headings
  const dayLabel = new Date(`${day}T12:00:00`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  const load = () => {
    api<{ data: Product[] }>("/products")
      .then((r) => setProducts(r.data))
      .catch(onError);
    // Only the chosen day's counts: today's progress, or yesterday's sheet
    // she is filling in after forgetting it
    api<{ data: StockCountRecord[] }>(
      `/stock-count?from=${day}&to=${day}`,
    )
      .then((r) => setCounts(r.data))
      .catch(onError);
  };

  useEffect(() => {
    load();
  }, [day]);

  // The newest count of each item on the chosen day (the list comes newest first)
  const latest = new Map<string, StockCountRecord>();
  for (const c of counts)
    if (!latest.has(c.product._id)) latest.set(c.product._id, c);

  const all = products ?? [];
  const done = all.filter((p) => latest.has(p._id)).length;
  const pct = all.length ? Math.round((done / all.length) * 100) : 0;
  const categories = [...new Set(all.map((p) => p.category))].sort();
  const shown = all
    .filter(
      (p) =>
        (!cat || p.category === cat) &&
        `${p.name} ${p.size} ${p.category}`
          .toLowerCase()
          .includes(q.toLowerCase()),
    )
    // Items not counted yet come first, so she always sees what is left
    .sort((a, b) => Number(latest.has(a._id)) - Number(latest.has(b._id)));

  // Colour of the small tag on a counted item
  const tag = (diff: number) =>
    diff === 0
      ? "bg-emerald-100 text-emerald-800"
      : diff > 0
        ? "bg-amber-100 text-amber-800"
        : "bg-destructive/10 text-destructive";

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold">Stock Take</h1>
        <p className="text-sm text-muted-foreground">
          Tap an item and enter what you see on the shelf. You can stop and
          continue later.
        </p>
      </div>

      {/* Which day is being counted. Back-date it if yesterday was forgotten */}
      <div className="glass space-y-3 p-4">
        <Field
          label="Count for"
          type="date"
          value={day}
          max={today}
          onChange={(e) => setDay(e.target.value || today)}
        />
        {isPast && (
          <p className="rounded-xl bg-amber-100 p-3 text-sm font-medium text-amber-800">
            Reviewing {dayLabel}. Counts saved here are compared against the
            stock the system had on that day, then applied to today's shelf.
          </p>
        )}
        <div className="flex justify-between text-sm">
          <span className="font-medium">
            {done} of {all.length} counted on {isPast ? dayLabel : "today"}
          </span>
          <span className="text-muted-foreground">{pct}%</span>
        </div>
        <div className="h-3 overflow-hidden rounded-full bg-secondary">
          <div
            className="h-full rounded-full bg-primary/60 transition-all"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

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

      {error && (
        <p className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">
          {error}
        </p>
      )}
      {products && shown.length === 0 && (
        <p className="glass p-6 text-center text-sm text-muted-foreground">
          No item found
        </p>
      )}

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {shown.map((p) => {
          const c = latest.get(p._id);
          return (
            <button
              key={p._id}
              onClick={() => setOpen(p)}
              className={`glass flex items-center gap-3 p-3 text-left transition active:scale-95 ${c ? "opacity-80" : ""}`}
            >
              <Thumb image={p.image} name={p.name} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">
                  {p.name} {p.size}
                </p>
                <p className="text-sm text-muted-foreground">
                  System says {crateText(p.currentStock)}
                </p>
                {/* Why the shelf was short, shown right on the card */}
                {c && c.difference < 0 && (
                  <p className="truncate text-xs font-medium text-destructive">
                    {-c.difference} pcs missing{c.note ? ` · ${c.note}` : ""}
                  </p>
                )}
              </div>
              {c ? (
                <span
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${tag(c.difference)}`}
                >
                  {c.difference === 0
                    ? "Matches"
                    : c.difference > 0
                      ? `+${c.difference}`
                      : c.difference}
                </span>
              ) : (
                <span className="text-xs text-muted-foreground">
                  Not counted
                </span>
              )}
            </button>
          );
        })}
      </div>

      {open && (
        <CountSheet
          product={open}
          initialDay={day}
          onClose={() => setOpen(null)}
          onSaved={() => {
            setOpen(null);
            load();
          }}
        />
      )}
    </div>
  );
}

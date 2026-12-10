import { crateText, money } from "@/lib/format";
import type { PurchaseBatch, ReportRow, StockRow } from "@/types";

// The words and colours of each stock status
const statusInfo: Record<StockRow["status"], { label: string; cls: string }> = {
  out: { label: "Out of stock", cls: "bg-red-100 text-red-700" },
  stuck: { label: "Not selling", cls: "bg-red-100 text-red-700" },
  slow: { label: "Slow seller", cls: "bg-amber-100 text-amber-800" },
  fast: { label: "Fast seller", cls: "bg-emerald-100 text-emerald-800" },
  steady: { label: "Steady", cls: "bg-slate-100 text-slate-700" },
};

// The top sellers, each with a gold bar as long as its share of the best one.
// Only real sales count here: missing pieces are a loss, not a sale.
export function BestSellers({ rows }: { rows: ReportRow[] }) {
  const top = rows[0]?.recorded || 1;
  return (
    <section className="glass space-y-3 p-4">
      <h2 className="text-lg font-bold">Best sellers</h2>
      <p className="text-sm text-muted-foreground">
        What customers buy most. Keep these well stocked.
      </p>
      {rows.length === 0 && (
        <p className="text-sm text-muted-foreground">
          Nothing was sold in this period.
        </p>
      )}
      {rows.map((r, i) => (
        <div key={r.productId} className="space-y-1">
          <div className="flex items-center justify-between gap-2 text-sm">
            <span className="flex min-w-0 items-center gap-2 font-medium">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-bold text-primary">
                {i + 1}
              </span>
              <span className="truncate">
                {r.name} {r.size}
              </span>
            </span>
            <span className="shrink-0 font-semibold">{r.recorded} pcs</span>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full bg-secondary">
            <div
              className="h-full rounded-full bg-primary/60"
              style={{ width: `${(r.recorded / top) * 100}%` }}
            />
          </div>
        </div>
      ))}
    </section>
  );
}

// Items on the shelf that are not selling, with the money tied up in them
export function SlowMovers({ rows }: { rows: StockRow[] }) {
  return (
    <section className="glass space-y-3 p-4">
      <h2 className="text-lg font-bold">Slow movers</h2>
      <p className="text-sm text-muted-foreground">
        Items sitting on the shelf, so your money is stuck. Think twice before
        buying more. Based on the period you picked: This month gives the
        fairest picture.
      </p>
      {rows.length === 0 && (
        <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">
          Nothing is stuck. Everything in stock is selling.
        </p>
      )}
      {rows.map((r) => (
        <div
          key={r.productId}
          className="flex items-center justify-between gap-3 rounded-2xl bg-red-50/70 p-3"
        >
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">
              {r.name} {r.size}
            </p>
            <p className="text-xs text-muted-foreground">
              {r.currentStock} pcs in stock ·{" "}
              {r.sold === 0
                ? "none sold in this period"
                : `would last about ${r.daysLeft} days`}
            </p>
          </div>
          <div className="shrink-0 text-right">
            <p className="text-sm font-bold text-red-700">{money(r.cost)}</p>
            <p className="text-xs text-muted-foreground">tied up</p>
          </div>
        </div>
      ))}
    </section>
  );
}

// Every item that sold: money received, profit and margin, with striped rows
export function SalesByItem({ rows }: { rows: ReportRow[] }) {
  return (
    <div className="glass overflow-hidden !rounded-2xl">
      {rows.length === 0 && (
        <p className="p-6 text-center text-muted-foreground">
          No sales or counts in this period.
        </p>
      )}
      {rows.map((r) => (
        <div
          key={r.productId}
          className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 p-4 odd:bg-amber-50/70"
        >
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">
              {r.name} {r.size}
            </p>
            <p className="text-xs text-muted-foreground">
              {r.recorded} pcs sold · cost {money(r.cost)}
            </p>
            {r.unrecorded > 0 && (
              <p className="text-xs font-medium text-destructive">
                {r.unrecorded} pcs missing · cost {money(r.missingCost)}
              </p>
            )}
          </div>
          <div className="text-right">
            <p className="text-sm text-muted-foreground">
              Received {money(r.revenue)}
            </p>
            <p
              className={`font-bold ${r.profit < 0 ? "text-red-700" : "text-emerald-700"}`}
            >
              Profit {money(r.profit)}
              <span className="ml-2 rounded-full bg-secondary px-2 py-0.5 text-xs font-semibold text-foreground">
                {r.margin}%
              </span>
            </p>
          </div>
        </div>
      ))}
    </div>
  );
}

// Every item in stock right now: what is left, what it cost, what it is worth, and its status
export function StockByItem({ rows }: { rows: StockRow[] }) {
  return (
    <div className="glass overflow-hidden !rounded-2xl">
      {rows.length === 0 && (
        <p className="p-6 text-center text-muted-foreground">No items yet.</p>
      )}
      {rows.map((r) => {
        const s = statusInfo[r.status];
        return (
          <div
            key={r.productId}
            className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 p-4 odd:bg-amber-50/70"
          >
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">
                {r.name} {r.size}
              </p>
              <p className="text-xs text-muted-foreground">
                {crateText(r.currentStock)}
                {r.openShots ? ` · ${r.openShots} shots open` : ""} · cost{" "}
                {money(r.cost)} · worth {money(r.value)}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {r.low && r.status !== "out" && (
                <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-700">
                  Low
                </span>
              )}
              <span
                className={`rounded-full px-3 py-1 text-xs font-semibold ${s.cls}`}
              >
                {s.label}
              </span>
              <p
                className={`w-28 text-right text-sm font-bold ${r.profit < 0 ? "text-red-700" : "text-emerald-700"}`}
              >
                {money(r.profit)}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
}

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

// What to call the batches that were not a normal delivery
const kindLabel: Record<PurchaseBatch["type"], string> = {
  purchase: "",
  opening: "Opening stock",
  adjustment: "Adjustment",
};

// Every delivery on its own, grouped under its item, oldest first.
// Answers "our first purchase made this profit".
export function PurchasesList({ rows }: { rows: PurchaseBatch[] }) {
  // Group the batches under the item they belong to
  const groups: {
    key: string;
    name: string;
    size: string;
    batches: PurchaseBatch[];
  }[] = [];
  for (const r of rows) {
    let g = groups.find((x) => x.key === r.productId);
    if (!g) {
      g = { key: r.productId, name: r.name, size: r.size, batches: [] };
      groups.push(g);
    }
    g.batches.push(r);
  }

  if (rows.length === 0) {
    return (
      <p className="glass p-6 text-center text-muted-foreground">
        No deliveries in this period.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      {groups.map((g) => (
        <section key={g.key} className="glass overflow-hidden !rounded-2xl">
          <h3 className="border-b border-border/60 p-4 font-bold">
            {g.name} {g.size}
          </h3>
          {g.batches.map((b) => {
            const done = b.remaining === 0;
            const sold = [
              `${b.soldBottles} sold`,
              b.soldShots > 0 ? `${b.soldShots} shots` : "",
            ]
              .filter(Boolean)
              .join(" + ");
            return (
              <div
                key={b._id}
                className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 p-4 odd:bg-amber-50/70"
              >
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 font-semibold">
                    Batch {b.batchNo}
                    {kindLabel[b.type] && (
                      <span className="rounded-full bg-secondary px-2 py-0.5 text-xs font-medium text-muted-foreground">
                        {kindLabel[b.type]}
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {fmtDate(b.date)} · {b.quantity} bottles at{" "}
                    {money(b.costPerBottle)} each
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {sold} · {done ? "nothing left" : `${b.remaining} left`}
                    {b.note ? ` · ${b.note}` : ""}
                  </p>
                </div>
                <div className="text-right">
                  <p
                    className={`font-bold ${b.profit < 0 ? "text-red-700" : "text-emerald-700"}`}
                  >
                    {money(b.profit)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {done ? "made in total" : "profit so far"}
                  </p>
                </div>
              </div>
            );
          })}
        </section>
      ))}
    </div>
  );
}

import { Link, useOutletContext } from "react-router-dom";
import { money, prettyPhone } from "@/lib/format";
import type { DashBest, DashShotSale, Dashboard, LayoutContext } from "@/types";
import MiniStat from "@/components/MiniStat";
import Thumb from "@/components/Thumb";

// "2026-12-06T08:15:00Z" becomes "10:15 AM" on her phone
const time = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-GB", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });

// Whose sale it was: the name when one exists, the number always
const whoOf = (b: { firstName: string; lastName: string; phone: string }) =>
  [b.firstName, b.lastName].filter(Boolean).join(" ") || prettyPhone(b.phone);

// The items customers bought most today, each with a gold bar
export function MostSold({ rows }: { rows: DashBest[] }) {
  const top = rows[0]?.pieces || 1;
  return (
    <section className="glass space-y-3 p-4">
      <h2 className="text-lg font-bold">Most sold today</h2>
      {rows.length === 0 && (
        <p className="text-sm text-muted-foreground">No sales yet today.</p>
      )}
      {rows.map((r, i) => (
        <div key={r.productId} className="flex items-center gap-3">
          <span className="w-4 text-center text-sm font-bold text-muted-foreground">
            {i + 1}
          </span>
          <Thumb image={r.image} name={r.name} size={44} />
          <div className="min-w-0 flex-1">
            <div className="flex justify-between gap-2 text-sm">
              <span className="truncate font-medium">
                {r.name} {r.size}
              </span>
              <span className="shrink-0 font-semibold">{r.pieces} pcs</span>
            </div>
            <div className="mt-1 h-2 overflow-hidden rounded-full bg-secondary">
              <div
                className="h-full rounded-full bg-primary"
                style={{ width: `${(r.pieces / top) * 100}%` }}
              />
            </div>
          </div>
        </div>
      ))}
    </section>
  );
}

// The drinks that earned most from shots today, and whether pouring beat
// selling those same bottles whole. The bottles cost the same either way,
// so the difference in money received is the difference in earnings.
export function ShotSales({ rows }: { rows: DashShotSale[] }) {
  const top = rows[0]?.shots || 1;
  return (
    <section className="glass space-y-3 p-4">
      <div>
        <h2 className="text-lg font-bold">Shots sold today</h2>
        <p className="text-xs text-muted-foreground">
          What pouring earned, compared with selling the same bottles whole.
        </p>
      </div>
      {rows.length === 0 && (
        <p className="text-sm text-muted-foreground">
          No shots sold yet today.
        </p>
      )}
      {rows.map((r) => {
        const diff = Math.round(r.difference);
        return (
          <div
            key={r.productId}
            className="space-y-2 rounded-2xl bg-amber-50/70 p-3"
          >
            <div className="flex items-center gap-3">
              <Thumb image={r.image} name={r.name} size={40} />
              <div className="min-w-0 flex-1">
                <div className="flex justify-between gap-2 text-sm">
                  <span className="truncate font-medium">
                    {r.name} {r.size}
                  </span>
                  <span className="shrink-0 font-semibold">
                    {r.shots} shots
                  </span>
                </div>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-secondary">
                  <div
                    className="h-full rounded-full bg-primary"
                    style={{ width: `${(r.shots / top) * 100}%` }}
                  />
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs">
              <span className="text-muted-foreground">
                Earned {money(r.earned)} · as bottles {money(r.asBottles)}
              </span>
              <span
                className={`font-semibold ${
                  diff > 0
                    ? "text-emerald-700"
                    : diff < 0
                      ? "text-red-700"
                      : "text-muted-foreground"
                }`}
              >
                {diff > 0
                  ? `${money(diff)} more by pouring`
                  : diff < 0
                    ? `${money(Math.abs(diff))} less by pouring`
                    : "Same as selling bottles"}
              </span>
            </div>
          </div>
        );
      })}
    </section>
  );
}

// The latest checkouts, with who made them and how the money stands:
// cash, still owing, settled or crossed out. Owners only
export function RecentSales({
  rows,
}: {
  rows: NonNullable<Dashboard["recent"]>;
}) {
  return (
    <section className="glass space-y-3 p-4">
      <h2 className="text-lg font-bold">Recent sales</h2>
      {rows.length === 0 && (
        <p className="text-sm text-muted-foreground">No sales yet today.</p>
      )}
      {rows.map((r, i) => (
        <div
          key={i}
          className="flex items-start justify-between gap-3 rounded-2xl bg-amber-50/70 p-3"
        >
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">
              {r.items.map((it) => `${it.qty}× ${it.name}`).join(", ")}
            </p>
            <p className="text-xs text-muted-foreground">
              {time(r.time)}
              {r.by ? ` · ${r.by}` : ""}
              {r.buyer ? ` · ${whoOf(r.buyer)}` : ""}
            </p>
          </div>
          <div className="shrink-0 text-right">
            <p className="font-bold">{money(r.total)}</p>
            {r.status === "cash" && (
              <p className="text-xs text-emerald-700">paid</p>
            )}
            {r.status === "paid" && (
              <p className="text-xs text-emerald-700">settled</p>
            )}
            {r.status === "waived" && (
              <p className="text-xs text-muted-foreground">waived</p>
            )}
            {r.balance > 0 && (
              <p className="text-xs font-semibold text-red-700">
                {money(r.balance)} owing
              </p>
            )}
          </div>
        </div>
      ))}
    </section>
  );
}

// The stock position and the items that need replenishing
export function StockPanel({
  s,
  owner,
}: {
  s: Dashboard["stock"];
  owner: boolean;
}) {
  const { lowStockThreshold } = useOutletContext<LayoutContext>();
  const stuck = s.stuckCost ?? 0;
  return (
    <section className="glass space-y-4 p-4">
      <h2 className="text-lg font-bold">Your stock</h2>
      {owner && (
        <div className="grid grid-cols-2 gap-2">
          <MiniStat
            label="Cost of all stock"
            value={money(s.cost ?? 0)}
            sub={`${(s.pieces ?? 0).toLocaleString()} pieces`}
          />
          <MiniStat label="Worth if all sold" value={money(s.value ?? 0)} />
          <MiniStat
            label="Profit if all sold"
            value={money(s.profit ?? 0)}
            tone="good"
          />
          <MiniStat
            label="Not sold in 30 days"
            value={money(stuck)}
            sub={`${s.stuckItems ?? 0} items`}
            tone={stuck > 0 ? "bad" : "plain"}
          />
        </div>
      )}
      <div className="flex flex-wrap gap-2 text-sm font-medium">
        <span
          className={`rounded-full px-3 py-1 ${s.low > 0 ? "bg-red-100 text-red-700" : "bg-emerald-100 text-emerald-800"}`}
        >
          {s.low} low
        </span>
        <span
          className={`rounded-full px-3 py-1 ${s.out > 0 ? "bg-red-100 text-red-700" : "bg-emerald-100 text-emerald-800"}`}
        >
          {s.out} out of stock
        </span>
      </div>
      {/* The emptiest items, each with a Replenish shortcut */}
      {s.lowList.map((p) => (
        <Link
          key={p.productId}
          to={`/stock-in?product=${p.productId}`}
          className="flex items-center gap-3 rounded-2xl bg-red-50/70 p-3"
        >
          <Thumb image={p.image} name={p.name} size={40} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold">
              {p.name} {p.size}
            </span>
            <span className="block text-xs text-muted-foreground">
              {p.currentStock} pcs left (warning at {lowStockThreshold})
            </span>
          </span>
          <span className="text-sm font-semibold text-primary">Replenish</span>
        </Link>
      ))}
    </section>
  );
}

import { useEffect, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import {
  Bell,
  Boxes,
  ClipboardCheck,
  PackagePlus,
  ShoppingCart,
  TrendingUp,
  Undo2,
} from "lucide-react";
import { api } from "@/lib/api";
import { money } from "@/lib/format";
import type { Dashboard, LayoutContext, LossSummary } from "@/types";
import BarChart, { type Bar } from "@/components/BarChart";
import {
  MostSold,
  RecentSales,
  StockPanel,
} from "@/components/DashboardPanels";
import MorningBrief from "@/components/MorningBrief";
import TodayCard from "@/components/TodayCard";
import InstallApp from "@/components/InstallApp";
import SalesBySeller from "@/components/SalesBySeller";

// The quick buttons. ownerOnly ones are hidden from attendants
const tiles = [
  { to: "/sell", label: "Sell", icon: ShoppingCart, ownerOnly: false },
  { to: "/stock-in", label: "Stock In", icon: PackagePlus, ownerOnly: true },
  {
    to: "/stock-take",
    label: "Stock Take",
    icon: ClipboardCheck,
    ownerOnly: true,
  },
  { to: "/products", label: "Products", icon: Boxes, ownerOnly: false },
  { to: "/reports", label: "Reports", icon: TrendingUp, ownerOnly: true },
];

// 6 becomes "6a", 13 becomes "1p"
const hourLabel = (h: number) => `${h % 12 || 12}${h < 12 ? "a" : "p"}`;

export default function Home() {
  const { user, lowCount } = useOutletContext<LayoutContext>();
  const owner = user?.role === "owner";
  const visible = tiles.filter((t) => !t.ownerOnly || owner);

  const [d, setD] = useState<Dashboard | null>(null);
  const [error, setError] = useState("");
  // How much is still owed back to the shop from missing stock
  const [owed, setOwed] = useState(0);

  const load = () =>
    api<Dashboard>("/dashboard")
      .then((r) => {
        setD(r);
        setError("");
      })
      .catch((err) =>
        setError(err instanceof Error ? err.message : "Something went wrong"),
      );

  // Load now, then again every 30 seconds while the page is open, so the numbers are live
  useEffect(() => {
    load();
    const timer = setInterval(load, 30000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!owner) return;
    api<LossSummary>("/losses")
      .then((r) => setOwed(r.totals.open))
      .catch(() => setOwed(0));
  }, [owner]);

  const hour = new Date().getHours();
  const hello =
    hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  // Bars for the day: one per open hour, plus one for anything after closing
  const hourBars: Bar[] = [];
  if (d?.hours) {
    const byHour = new Map(d.hours.map((h) => [h.hour, h.revenue]));
    const nowHour = new Date(d.now).getHours();
    for (let h = d.openHour; h < d.closeHour; h++) {
      hourBars.push({
        // 24-hour numbers are short enough for 17 bars on a phone
        label: String(h),
        value: byHour.get(h) ?? 0,
        tip: `${hourLabel(h)}: ${money(byHour.get(h) ?? 0)}`,
        highlight: h === nowHour,
      });
    }
    const late = d.hours
      .filter((h) => h.hour < d.openHour || h.hour >= d.closeHour)
      .reduce((s, h) => s + h.revenue, 0);
    if (late > 0)
      hourBars.push({
        label: "off",
        value: late,
        tip: `Outside opening hours: ${money(late)}`,
      });
  }
  // Bars for the last 7 days, today on the right
  const weekBars: Bar[] = (d?.week ?? []).map((w, i, all) => ({
    label: new Date(`${w.day}T12:00:00`).toLocaleDateString("en-GB", {
      weekday: "short",
    }),
    value: w.revenue,
    tip: `${w.day}: ${money(w.revenue)} received, ${money(w.profit)} profit`,
    highlight: i === all.length - 1,
  }));
  const weekRevenue = (d?.week ?? []).reduce((s, w) => s + w.revenue, 0);
  const weekProfit = (d?.week ?? []).reduce((s, w) => s + w.profit, 0);

  return (
    <div className="space-y-5">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">
            {hello}
            {user ? `, ${user.firstName}` : ""}
          </h1>
          <p className="text-sm text-muted-foreground">
            Here is how the shop is doing
          </p>
        </div>
        {d && (
          <p className="text-xs text-muted-foreground">
            Updated{" "}
            {new Date(d.now).toLocaleTimeString("en-GB", {
              hour: "numeric",
              minute: "2-digit",
              hour12: true,
            })}
          </p>
        )}
      </div>

      {error && (
        <p className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">
          {d ? "Could not refresh. Showing the last numbers. " : ""}
          {error}
        </p>
      )}
      <InstallApp dismissible />
      {owner && d?.brief && <MorningBrief brief={d.brief} onSaved={load} />}

      {lowCount > 0 && (
        <Link
          to="/low-stock"
          className="flex items-center gap-3 rounded-2xl border border-destructive/30 bg-destructive/10 p-4 text-destructive"
        >
          <Bell size={20} />
          <span className="font-medium">
            {lowCount} {lowCount === 1 ? "item is" : "items are"} running low.
            Tap to see.
          </span>
        </Link>
      )}
      {owed > 0 && (
        <Link
          to="/recovery"
          className="flex items-center gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-amber-900"
        >
          <Undo2 size={20} />
          <span className="font-medium">
            {money(owed)} of missing stock is still owed back to you. Tap to
            recover it.
          </span>
        </Link>
      )}

      {d && <TodayCard d={d} />}

      {/* Compact quick buttons: one row, so the numbers stay near the top */}
      <section
        className={`grid gap-2 ${visible.length > 4 ? "grid-cols-5" : "grid-cols-4"}`}
      >
        {visible.map((t) => (
          <Link
            key={t.to}
            to={t.to}
            className="glass flex flex-col items-center gap-2 !rounded-2xl p-3 text-center transition active:scale-95"
          >
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <t.icon size={22} />
            </span>
            <span className="text-xs font-semibold leading-tight">
              {t.label}
            </span>
          </Link>
        ))}
      </section>
      {d && owner && d.dayStart && (
        <SalesBySeller from={d.dayStart} tick={d.now} />
      )}

      {d && owner && (
        <section className="glass space-y-3 p-4">
          <div>
            <h2 className="text-lg font-bold">Sales by hour</h2>
            <p className="text-xs text-muted-foreground">
              Money received each hour today (24-hour clock). The gold bar is
              now.
            </p>
          </div>
          <BarChart bars={hourBars} />
        </section>
      )}

      {d && (
        <div className="grid gap-4 lg:grid-cols-2">
          <MostSold rows={d.best} />
          {owner ? (
            <RecentSales rows={d.recent ?? []} />
          ) : (
            <StockPanel s={d.stock} owner={false} />
          )}
        </div>
      )}

      {d && owner && (
        <div className="grid gap-4 lg:grid-cols-2">
          <StockPanel s={d.stock} owner />
          <section className="glass space-y-3 p-4">
            <div>
              <h2 className="text-lg font-bold">Last 7 days</h2>
              <p className="text-xs text-muted-foreground">
                {money(weekRevenue)} received · {money(weekProfit)} profit
              </p>
            </div>
            <BarChart bars={weekBars} />
          </section>
        </div>
      )}
    </div>
  );
}

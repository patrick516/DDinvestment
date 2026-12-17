import { Link } from "react-router-dom";
import { ClipboardCheck, TrendingDown, TrendingUp } from "lucide-react";
import { money } from "@/lib/format";
import type { Dashboard } from "@/types";
import MiniStat from "@/components/MiniStat";

// 6 becomes "6:00 AM", 20 becomes "8:00 PM"
const hourText = (h: number) => `${h % 12 || 12}:00 ${h < 12 ? "AM" : "PM"}`;

// The big live card: what the shop has made so far today
export default function TodayCard({ d }: { d: Dashboard }) {
  const t = d.today;
  const owner = d.role === "owner";
  const profit = t.profit ?? 0;
  const missing = t.missingCost ?? 0;
  const change = t.revenueVsYesterday ?? null;
  // The drawer count: cash sales plus every payment taken today
  const received = t.received ?? t.revenue;
  // What today's selling came to, and how much of it is still out on loan
  const loanOut = t.loanRevenue ?? 0;
  // Colour the profit only when something has happened today
  const active = t.revenue > 0 || missing > 0;

  return (
    <section className="space-y-4 rounded-3xl border border-white/70 bg-gradient-to-br from-amber-50 to-white p-5 shadow-lg shadow-amber-900/5">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-2 text-sm font-semibold">
          {/* The dot pulses while the shop is open */}
          <span
            className={`h-2.5 w-2.5 rounded-full ${d.open ? "animate-pulse bg-emerald-500" : d.reconciling ? "bg-amber-500" : "bg-slate-400"}`}
          />
          {d.open
            ? "Shop open"
            : d.reconciling
              ? "Reconciliation hour"
              : "Shop closed"}
        </span>
        <span className="text-xs text-muted-foreground">
          {d.open
            ? `Closes ${hourText(d.closeHour)}`
            : `Opens ${hourText(d.openHour)}`}
        </span>
      </div>
      {/* The hour before the day restarts: count the shelf, check the numbers, save the report */}
      {d.reconciling && (
        <Link
          to="/stock-take"
          className="flex items-center gap-3 rounded-2xl bg-amber-100 p-3 text-sm font-medium text-amber-900"
        >
          <ClipboardCheck size={20} className="shrink-0" />
          <span className="flex-1">
            Count the shelf now, then save today's report. The day closes at 6
            AM.
          </span>
          <span className="font-semibold underline">Start stock take</span>
        </Link>
      )}

      <div>
        <p className="text-sm text-muted-foreground">
          {d.reconciling
            ? "Money received (closing day)"
            : "Money received today"}
        </p>
        <p className="text-4xl font-bold">{money(received)}</p>
        {/* When the sales figure differs from the cash in hand, show it:
            part of today's selling is still out on loan, and payments on
            older debts add to the drawer without touching sales */}
        {(received !== t.revenue || loanOut > 0) && (
          <p className="mt-1 text-sm text-muted-foreground">
            Sales today {money(t.revenue)}
            {loanOut > 0 && <> · {money(loanOut)} on loan</>}
          </p>
        )}
        {owner && t.yesterdaySoFar && (
          <p
            className={`mt-1 flex items-center gap-1 text-sm font-medium ${change === null ? "text-muted-foreground" : change >= 0 ? "text-emerald-700" : "text-red-700"}`}
          >
            {change !== null &&
              (change >= 0 ? (
                <TrendingUp size={16} />
              ) : (
                <TrendingDown size={16} />
              ))}
            {change !== null
              ? `${Math.abs(change)}% ${change >= 0 ? "more" : "less"} than yesterday by this time`
              : `Yesterday by this time: ${money(t.yesterdaySoFar.revenue)}`}
          </p>
        )}
      </div>

      {/* Owners see cost and profit as well. Attendants only see pieces and sales */}
      <div
        className={`grid gap-2 ${owner ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-2"}`}
      >
        {owner && <MiniStat label="Cost of sales" value={money(t.cost ?? 0)} />}
        {owner && (
          <MiniStat
            label={profit < 0 ? "Loss" : "Profit"}
            value={money(Math.abs(profit))}
            tone={!active ? "plain" : profit < 0 ? "bad" : "good"}
            sub={missing > 0 ? `after ${money(missing)} missing` : undefined}
          />
        )}
        <MiniStat label="Pieces sold" value={t.pieces.toLocaleString()} />
        <MiniStat label="Sales made" value={t.sales.toLocaleString()} />
      </div>
    </section>
  );
}

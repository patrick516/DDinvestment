import { Link } from "react-router-dom";
import { ArrowRight, CreditCard } from "lucide-react";
import { money } from "@/lib/format";
import type { Dashboard } from "@/types";
import MiniStat from "@/components/MiniStat";

// Money on loan, and today's profit with the loans counted and without.
// Owners see both halves; attendants only see who owes what.
export default function LoansPanel({ d }: { d: Dashboard }) {
  const owner = d.role === "owner";
  const l = d.loans;
  if (!l) return null;
  const t = d.today;
  const cash = t.cashProfit ?? 0;
  const loan = t.loanProfit ?? 0;
  const total = t.profit ?? 0;

  return (
    <section className="glass space-y-3 p-4">
      {owner && (
        <>
          <div>
            <h2 className="text-lg font-bold">Profit today</h2>
            <p className="text-xs text-muted-foreground">
              What has arrived in cash, what is still on loan, and the two
              together
            </p>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <MiniStat
              label="Cash profit"
              value={money(cash)}
              tone={cash < 0 ? "bad" : "good"}
              sub="money in hand"
            />
            <MiniStat
              label="On loan"
              value={money(loan)}
              tone="plain"
              sub="still to collect"
            />
            <MiniStat
              label="Including loans"
              value={money(total)}
              tone={total < 0 ? "bad" : "good"}
              sub="profit with loans"
            />
          </div>
        </>
      )}
      {/* The credit book: tap through to the Debtors screen */}
      <Link
        to="/debtors"
        className="flex items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-3 transition active:scale-[0.99]"
      >
        <span className="flex min-w-0 items-center gap-2 text-sm font-semibold text-amber-900">
          <CreditCard size={18} className="shrink-0" />
          <span className="min-w-0 truncate">
            {l.owed > 0
              ? `${money(l.owed)} still owed · ${l.people} ${l.people === 1 ? "person" : "people"} · ${l.open} open ${l.open === 1 ? "loan" : "loans"}`
              : "Nobody owes anything right now"}
          </span>
        </span>
        <ArrowRight size={16} className="shrink-0 text-amber-700" />
      </Link>
    </section>
  );
}

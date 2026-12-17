import { useEffect, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import {
  Download,
  TrendingDown,
  TrendingUp,
  TriangleAlert,
} from "lucide-react";
import { api, apiBlob } from "@/lib/api";
import { money } from "@/lib/format";
import type {
  CreditReport,
  LayoutContext,
  Product,
  PurchaseBatch,
  ReportSummary,
} from "@/types";
import Field from "@/components/Field";
import StatCard from "@/components/StatCard";
import {
  BestSellers,
  PurchasesList,
  SalesByItem,
  SlowMovers,
  StockByItem,
} from "@/components/ReportLists";
import SavedReports, { ReportTabs } from "@/components/SavedReports";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

// The period buttons. key is what the backend understands
const periods = [
  { key: "day", label: "Today" },
  { key: "week", label: "This week" },
  { key: "month", label: "This month" },
  { key: "year", label: "This year" },
  { key: "custom", label: "Custom" },
];
const fmt = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

export default function Reports() {
  const { user } = useOutletContext<LayoutContext>();
  const [period, setPeriod] = useState("month");
  // Dates for the Custom period, as YYYY-MM-DD
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  // "" means all items
  const [productId, setProductId] = useState("");
  const [products, setProducts] = useState<Product[]>([]);
  const [data, setData] = useState<ReportSummary | null>(null);
  // Which list is open under the cards
  const [tab, setTab] = useState<"sales" | "stock" | "purchases" | "debts">(
    "sales",
  );
  // The Purchases list loads only when its tab is opened
  const [purchases, setPurchases] = useState<PurchaseBatch[] | null>(null);
  // The Debts book loads only when its tab is opened
  const [credit, setCredit] = useState<CreditReport | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState<"analysis" | "saved">("analysis");

  const onError = (err: unknown) =>
    setError(err instanceof Error ? err.message : "Something went wrong");

  // The options in the web address, built from her choices. Used for the screen and the PDF
  const query = () => {
    const p = new URLSearchParams();
    if (period === "custom") {
      p.set("from", from);
      if (to) p.set("to", to);
    } else {
      p.set("period", period);
    }
    if (productId) p.set("productId", productId);
    return p.toString();
  };

  // The item list for the dropdown, loaded once
  useEffect(() => {
    api<{ data: Product[] }>("/products")
      .then((r) => setProducts(r.data))
      .catch(onError);
  }, []);

  // Get the report again whenever a choice changes
  useEffect(() => {
    // A custom period needs at least a start date
    if (period === "custom" && !from) return;
    setError("");
    api<ReportSummary>(`/reports/summary?${query()}`)
      .then(setData)
      .catch(onError);
  }, [period, from, to, productId]);

  // Every delivery on its own, loaded when the Purchases tab is opened
  useEffect(() => {
    if (tab !== "purchases") return;
    if (period === "custom" && !from) return;
    setError("");
    api<{ data: PurchaseBatch[] }>(`/reports/purchases?${query()}`)
      .then((r) => setPurchases(r.data))
      .catch(onError);
  }, [tab, period, from, to, productId]);

  // The debtors book, loaded when the Debts tab is opened
  useEffect(() => {
    if (tab !== "debts") return;
    if (period === "custom" && !from) return;
    setError("");
    api<CreditReport>(`/reports/credit?${query()}`)
      .then(setCredit)
      .catch(onError);
  }, [tab, period, from, to, productId]);

  // Download the PDF: ask for it with the token, then save it on the phone
  const download = async () => {
    setError("");
    setBusy(true);
    try {
      const blob = await apiBlob(`/reports/pdf?${query()}`);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `DD-Investment-report-${new Date().toLocaleDateString("en-CA")}.pdf`;
      a.click();
      // Free the memory a little later, once the download has started
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch (err) {
      onError(err);
    } finally {
      setBusy(false);
    }
  };

  // Download the debtors report: who owes most, what loans earned
  const downloadCredit = async () => {
    setError("");
    setBusy(true);
    try {
      const blob = await apiBlob(`/reports/credit/pdf?${query()}`);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `DD-Investment-debtors-${new Date().toLocaleDateString("en-CA")}.pdf`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch (err) {
      onError(err);
    } finally {
      setBusy(false);
    }
  };

  if (user && user.role !== "owner") {
    return (
      <p className="glass p-6 text-center text-muted-foreground">
        Only the owner can see reports.
      </p>
    );
  }

  const t = data?.totals;
  const noSales = !t || t.revenue === 0;
  // Pieces the shelf was short by: a loss, never a sale
  const missing = t ? t.unrecorded : 0;
  const winning = !!t && t.profit >= 0;
  const change = data?.previous.profitChange ?? null;
  // Without sales the headline is neutral, unless something went missing
  const tone =
    !t || (noSales && missing === 0)
      ? ""
      : winning
        ? "text-emerald-700"
        : "text-red-700";

  // The saved daily reports have their own list
  if (view === "saved") {
    return (
      <div className="space-y-5">
        <ReportTabs view={view} onChange={setView} />
        <SavedReports />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <ReportTabs view={view} onChange={setView} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Reports</h1>
          <p className="text-sm text-muted-foreground">
            {data ? `${fmt(data.from)} to ${fmt(data.to)}` : "Loading..."}
          </p>
        </div>
        <button
          onClick={download}
          disabled={busy}
          className="flex h-12 items-center gap-2 rounded-2xl bg-primary px-5 font-semibold text-primary-foreground shadow-md shadow-primary/30 transition active:scale-95 disabled:opacity-60"
        >
          <Download size={20} /> {busy ? "Please wait..." : "Download PDF"}
        </button>
      </div>

      {/* Period buttons */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {periods.map((p) => (
          <button
            key={p.key}
            onClick={() => setPeriod(p.key)}
            className={`shrink-0 rounded-full px-4 py-2 text-sm font-medium transition ${period === p.key ? "bg-primary text-primary-foreground" : "glass !rounded-full"}`}
          >
            {p.label}
          </button>
        ))}
      </div>

      {period === "custom" && (
        <div className="grid grid-cols-2 gap-3">
          <Field
            label="From"
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
          <Field
            label="To (optional)"
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
          />
        </div>
      )}

      {/* One item or all items */}
      <div>
        <span className="mb-1 block text-sm font-medium text-muted-foreground">
          Item
        </span>
        <Select
          value={productId || "all"}
          onValueChange={(v) => setProductId(v === "all" ? "" : v)}
        >
          <SelectTrigger className="h-11 w-full rounded-xl border-input bg-white/80 px-3.5 focus:ring-primary/30">
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="max-h-72 rounded-xl border-border bg-white">
            <SelectItem value="all">All items</SelectItem>
            {products.map((p) => (
              <SelectItem key={p._id} value={p._id}>
                {p.name} {p.size}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {error && (
        <p className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">
          {error}
        </p>
      )}

      {data && t && (
        <>
          {/* The big answer: are we winning or losing, and by how much */}
          <section
            className={`rounded-3xl border p-5 shadow-lg shadow-amber-900/5 ${noSales ? "border-white/70 bg-white/70" : winning ? "border-emerald-200 bg-gradient-to-br from-emerald-50 to-amber-50" : "border-red-200 bg-gradient-to-br from-red-50 to-amber-50"}`}
          >
            <p className="text-sm text-muted-foreground">
              {noSales
                ? missing > 0
                  ? "Stock is missing at stock take"
                  : "No sales in this period"
                : winning
                  ? "You are making a profit"
                  : "You are making a loss"}
            </p>
            <p className={`text-4xl font-bold ${tone}`}>{money(t.profit)}</p>
            {!noSales && (
              <p className="mt-1 text-sm">
                Margin {t.margin}%. From every MK 100 you sell, you keep MK{" "}
                {t.margin}.
              </p>
            )}
            {missing > 0 && (
              <p className="mt-2 text-sm font-medium text-destructive">
                After losing {money(t.missingCost)} to missing stock.
              </p>
            )}
            {change !== null && (
              <p
                className={`mt-2 flex items-center gap-2 text-sm font-medium ${change >= 0 ? "text-emerald-700" : "text-red-700"}`}
              >
                {change >= 0 ? (
                  <TrendingUp size={18} />
                ) : (
                  <TrendingDown size={18} />
                )}
                {Math.abs(change)}% {change >= 0 ? "more" : "less"} profit than
                the previous period ({money(data.previous.profit)})
              </p>
            )}
          </section>

          {/* What the shelf was short by, and what it cost. Never counted as sales. */}
          {missing > 0 && (
            <div className="flex items-start gap-3 rounded-2xl border border-destructive/30 bg-destructive/10 p-4 text-destructive">
              <TriangleAlert size={20} className="mt-0.5 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">
                  {missing} pcs missing at stock take · cost{" "}
                  {money(t.missingCost)}. This is taken off your profit, it is
                  not counted as a sale.
                </p>
                <Link
                  to="/recovery"
                  className="mt-1 inline-block text-sm font-semibold underline"
                >
                  See how to get it back
                </Link>
              </div>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-3">
            <StatCard
              label="Pieces sold"
              value={t.recorded.toLocaleString()}
              sub={
                missing > 0
                  ? `${missing} missing at stock take`
                  : "all recorded at the till"
              }
            />
            <StatCard
              label="Money received"
              value={money(t.revenue)}
              sub="from recorded sales"
            />
            <StatCard
              label="Cost of what was sold"
              value={money(t.cost)}
              sub="what you paid for them"
            />
          </div>

          {/* The stock on the shelf right now, whatever the period */}
          <div>
            <h2 className="text-lg font-bold">Your stock right now</h2>
            <p className="text-sm text-muted-foreground">
              As of today. It does not change with the period above.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              tone="gold"
              label="Pieces in stock"
              value={data.stock.totals.pieces.toLocaleString()}
              sub={`${data.stock.totals.items} items`}
            />
            <StatCard
              tone="gold"
              label="Cost of this stock"
              value={money(data.stock.totals.cost)}
              sub="money you put into it"
            />
            <StatCard
              tone="gold"
              label="Worth if all sold"
              value={money(data.stock.totals.value)}
              sub="what you will receive"
            />
            <StatCard
              tone="good"
              label="Profit if all sold"
              value={money(data.stock.totals.profit)}
              sub="after selling everything"
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <BestSellers rows={data.best} />
            <SlowMovers rows={data.slow} />
          </div>

          {/* Three lists: what sold, what is left, and every delivery */}
          <div className="flex gap-2 overflow-x-auto pb-1">
            {(
              [
                ["sales", "Sales by item"],
                ["stock", "Stock by item"],
                ["purchases", "Purchases"],
                ["debts", "Debts & loans"],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                onClick={() => setTab(k)}
                className={`shrink-0 rounded-full px-5 py-2 text-sm font-medium transition ${tab === k ? "bg-primary text-primary-foreground" : "glass !rounded-full"}`}
              >
                {label}
              </button>
            ))}
          </div>
          {tab === "sales" && <SalesByItem rows={data.rows} />}
          {tab === "stock" && <StockByItem rows={data.stock.data} />}
          {tab === "purchases" && purchases && (
            <PurchasesList rows={purchases} />
          )}
          {tab === "debts" && credit && (
            <div className="space-y-4">
              {/* The credit book: what is out there, and what came back */}
              <div className="grid gap-3 sm:grid-cols-3">
                <StatCard
                  tone="gold"
                  label="Owed right now"
                  value={money(credit.totals.owed)}
                  sub={`${credit.totals.people} ${
                    credit.totals.people === 1 ? "person" : "people"
                  } · ${credit.totals.open} open ${credit.totals.open === 1 ? "loan" : "loans"}`}
                />
                <StatCard
                  label="Loan sales"
                  value={money(credit.period.revenue)}
                  sub={`${credit.period.loans} loans in this period`}
                />
                <StatCard
                  tone={credit.period.profit < 0 ? "bad" : "good"}
                  label="Profit on those loans"
                  value={money(credit.period.profit)}
                  sub={`cost ${money(credit.period.cost)}`}
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <StatCard
                  label="Money received back"
                  value={money(credit.period.paidInPeriod)}
                  sub={`${credit.period.payments} payments in this period`}
                />
                <StatCard
                  label="Lent out all time"
                  value={money(credit.allTime.lent)}
                  sub={`${credit.allTime.loans} loans · ${credit.allTime.settled} settled`}
                />
                <StatCard
                  label="Paid back all time"
                  value={money(credit.allTime.paid)}
                  sub="across every loan"
                />
              </div>

              {/* Biggest debt first, with a PDF of the whole report */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold">Who owes most</h2>
                  <p className="text-xs text-muted-foreground">
                    Biggest debt first. Open Debtors to record a payment.
                  </p>
                </div>
                <button
                  onClick={downloadCredit}
                  disabled={busy}
                  className="flex h-11 items-center gap-2 rounded-2xl bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-md shadow-primary/30 transition active:scale-95 disabled:opacity-60"
                >
                  <Download size={18} /> {busy ? "..." : "Download report"}
                </button>
              </div>
              {credit.debtors.length === 0 ? (
                <p className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
                  Nobody owes anything. Well done!
                </p>
              ) : (
                <ul className="space-y-2">
                  {credit.debtors.map((p, i) => (
                    <li
                      key={p.phone}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-white/70 bg-white/70 px-4 py-3"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">
                          {i + 1}.{" "}
                          {[p.firstName, p.lastName].filter(Boolean).join(" ")}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {p.phone} · {p.loans}{" "}
                          {p.loans === 1 ? "loan" : "loans"} · paid{" "}
                          {money(p.paid)}
                        </p>
                      </div>
                      <p className="shrink-0 text-base font-bold text-red-700">
                        {money(p.owed)}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

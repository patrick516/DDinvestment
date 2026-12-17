import { useEffect, useState } from "react";
import { ExternalLink } from "lucide-react";
import { api } from "@/lib/api";
import { money } from "@/lib/format";
import type { CreditDocument } from "@/types";

// The filter chips across the top
const KINDS = [
  { key: "all", label: "All" },
  { key: "quotation", label: "Quotations" },
  { key: "receipt", label: "Receipts" },
  { key: "invoice", label: "Invoices" },
] as const;

type Kind = (typeof KINDS)[number]["key"];

// Each document kind: its words and its colour
const KIND_INFO: Record<
  Exclude<Kind, "all">,
  { label: string; cls: string }
> = {
  quotation: { label: "Quotation", cls: "bg-amber-100 text-amber-800" },
  receipt: { label: "Receipt", cls: "bg-emerald-100 text-emerald-800" },
  invoice: { label: "Invoice", cls: "bg-blue-100 text-blue-800" },
};

const buyerName = (b: CreditDocument["buyer"]) =>
  [b.firstName, b.lastName].filter(Boolean).join(" ");

const fmt = (d: string) =>
  new Date(d).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

export default function Documents() {
  const [kind, setKind] = useState<Kind>("all");
  // null = still loading
  const [docs, setDocs] = useState<CreditDocument[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    api<{ data: CreditDocument[] }>(
      `/documents${kind === "all" ? "" : `?kind=${kind}`}`,
    )
      .then((r) => {
        if (!alive) return;
        setDocs(r.data);
        setError("");
      })
      .catch((err) => {
        if (!alive) return;
        setError(err instanceof Error ? err.message : "Something went wrong");
      });
    return () => {
      alive = false;
    };
  }, [kind]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold">Documents</h1>
        <p className="text-sm text-muted-foreground">
          Every quotation, receipt and invoice the shop has sent to buyers.
        </p>
      </div>

      {error && (
        <p className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">
          {error}
        </p>
      )}

      {/* Kind filter */}
      <div className="flex flex-wrap gap-2">
        {KINDS.map((k) => (
          <button
            key={k.key}
            onClick={() => setKind(k.key)}
            className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
              kind === k.key
                ? "bg-primary text-primary-foreground"
                : "bg-secondary text-muted-foreground"
            }`}
          >
            {k.label}
          </button>
        ))}
      </div>

      {!docs && !error && (
        <p className="text-muted-foreground">Loading documents...</p>
      )}

      {docs && docs.length === 0 && (
        <p className="rounded-2xl border border-border bg-white/60 p-4 text-sm text-muted-foreground">
          No documents yet. They appear here as soon as a loan sale or a
          payment is saved.
        </p>
      )}

      <section className="space-y-3">
        {docs?.map((d) => (
          <article
            key={d._id}
            className="glass flex flex-wrap items-center gap-3 p-4"
          >
            <span
              className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${KIND_INFO[d.kind].cls}`}
            >
              {KIND_INFO[d.kind].label}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{buyerName(d.buyer)}</p>
              <p className="text-sm text-muted-foreground">
                {money(d.amount)}
                {d.kind === "receipt" && d.balance > 0
                  ? ` · ${money(d.balance)} still owing`
                  : ""}
                {" · "}
                {fmt(d.date)}
              </p>
            </div>
            <a
              href={d.url}
              target="_blank"
              rel="noreferrer"
              className="flex h-11 shrink-0 items-center gap-2 rounded-xl bg-primary/15 px-4 text-sm font-semibold text-primary transition hover:bg-primary/25"
            >
              Open <ExternalLink size={16} />
            </a>
          </article>
        ))}
      </section>
    </div>
  );
}

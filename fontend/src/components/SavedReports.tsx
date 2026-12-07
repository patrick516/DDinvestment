import { useEffect, useState } from "react";
import { ExternalLink, FileText } from "lucide-react";
import { api } from "@/lib/api";
import { money } from "@/lib/format";
import type { SavedReport } from "@/types";
import MiniStat from "@/components/MiniStat";

type View = "analysis" | "saved";

// The two tabs at the top of the Reports page
export function ReportTabs({
  view,
  onChange,
}: {
  view: View;
  onChange: (v: View) => void;
}) {
  return (
    <div className="flex gap-2">
      {(["analysis", "saved"] as const).map((k) => (
        <button
          key={k}
          onClick={() => onChange(k)}
          className={`rounded-full px-5 py-2 text-sm font-medium transition ${view === k ? "bg-primary text-primary-foreground" : "glass !rounded-full"}`}
        >
          {k === "analysis" ? "Analysis" : "Saved reports"}
        </button>
      ))}
    </div>
  );
}

// The list of daily reports saved on Cloudinary
export default function SavedReports() {
  // null = still loading
  const [rows, setRows] = useState<SavedReport[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api<{ data: SavedReport[] }>("/reports/saved")
      .then((r) => setRows(r.data))
      .catch((err) =>
        setError(err instanceof Error ? err.message : "Something went wrong"),
      );
  }, []);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">Saved reports</h1>
        <p className="text-sm text-muted-foreground">
          Each morning, save yesterday's result from the Home page. It is kept
          here.
        </p>
      </div>
      {error && (
        <p className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">
          {error}
        </p>
      )}
      {rows && rows.length === 0 && (
        <p className="glass p-6 text-center text-muted-foreground">
          No saved reports yet.
        </p>
      )}
      <div className="grid gap-3 lg:grid-cols-2">
        {rows?.map((r) => {
          const win = r.profit >= 0;
          const label = new Date(`${r.day}T12:00:00`).toLocaleDateString(
            "en-GB",
            {
              weekday: "short",
              day: "numeric",
              month: "short",
              year: "numeric",
            },
          );
          return (
            <article key={r._id} className="glass space-y-3 p-4">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-primary/15 text-primary">
                  <FileText size={22} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-bold">{label}</p>
                  <p className="text-xs text-muted-foreground">
                    Saved{" "}
                    {new Date(r.createdAt).toLocaleString("en-GB", {
                      day: "numeric",
                      month: "short",
                      hour: "numeric",
                      minute: "2-digit",
                      hour12: true,
                    })}
                  </p>
                </div>
                <a
                  href={r.url}
                  target="_blank"
                  rel="noreferrer"
                  className="flex h-10 items-center gap-1 rounded-xl bg-primary px-3 text-sm font-semibold text-primary-foreground"
                >
                  <ExternalLink size={16} /> Open
                </a>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <MiniStat label="Received" value={money(r.revenue)} />
                <MiniStat label="Cost" value={money(r.cost)} />
                <MiniStat
                  label={win ? "Profit" : "Loss"}
                  value={money(Math.abs(r.profit))}
                  tone={win ? "good" : "bad"}
                />
              </div>
              {r.missingCost > 0 && (
                <p className="text-sm font-medium text-red-700">
                  After {money(r.missingCost)} of missing stock.
                </p>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { money } from "@/lib/format";

// One checkout recorded today: what was taken and what it came to
type SoldItem = { name: string; qty: number; unit: "bottle" | "shot" };
type RecordedSale = {
  id: string;
  time: string;
  soldBy: string;
  total: number;
  items: SoldItem[];
};

// 14:05
const hm = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-GB", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });

const itemsLine = (items: SoldItem[]) =>
  items.map((i) => `${i.qty} × ${i.name}`).join(", ");

// Everything recorded today, newest first — just the day's record of
// what went out. No balances, no payments, no filters: selling is
// selling.
export default function TodaySales({ refreshKey = 0 }: { refreshKey?: number }) {
  const [rows, setRows] = useState<RecordedSale[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api<{ data: RecordedSale[] }>("/sales/today")
      .then((r) => {
        setRows(r.data);
        setError("");
      })
      .catch((err) =>
        setError(err instanceof Error ? err.message : "Something went wrong"),
      );
  }, [refreshKey]);

  return (
    <section className="glass space-y-3 p-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">Recorded today</h2>
          <p className="text-xs text-muted-foreground">
            Everything that went out today, newest first.
          </p>
        </div>
        <span className="shrink-0 text-sm text-muted-foreground">
          {rows ? `${rows.length} ${rows.length === 1 ? "sale" : "sales"}` : ""}
        </span>
      </div>

      {error && (
        <p className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">
          {error}
        </p>
      )}
      {!rows && !error && (
        <p className="text-sm text-muted-foreground">
          Loading today's sales...
        </p>
      )}
      {rows && rows.length === 0 && (
        <p className="text-sm text-muted-foreground">
          Nothing recorded yet today.
        </p>
      )}

      {rows && rows.length > 0 && (
        <ul className="space-y-2">
          {rows.map((row) => (
            <li
              key={row.id}
              className="rounded-2xl border border-white/70 bg-white/70 p-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">
                    {hm(row.time)}
                    {row.soldBy && (
                      <span className="font-normal text-muted-foreground">
                        {" "}
                        · by {row.soldBy}
                      </span>
                    )}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {itemsLine(row.items)}
                  </p>
                </div>
                <p className="shrink-0 text-sm font-bold">
                  {money(row.total)}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

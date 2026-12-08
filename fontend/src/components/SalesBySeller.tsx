import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { money } from "@/lib/format";

type Row = {
  userId: string;
  name: string;
  revenue: number;
  pieces: number;
  sales: number;
};

// Owner only: how much each person has sold today
export default function SalesBySeller({
  from,
  tick,
}: {
  from: string;
  tick: string;
}) {
  const [rows, setRows] = useState<Row[] | null>(null);

  useEffect(() => {
    api<{ data: Row[] }>(`/sales/by-seller?from=${encodeURIComponent(from)}`)
      .then((r) => setRows(r.data))
      .catch(() => setRows([]));
  }, [from, tick]);

  return (
    <section className="glass space-y-3 p-4">
      <div>
        <h2 className="text-lg font-bold">Sales by person</h2>
        <p className="text-xs text-muted-foreground">Today, per shopkeeper</p>
      </div>
      {rows && rows.length === 0 && (
        <p className="text-sm text-muted-foreground">No sales yet today.</p>
      )}
      {(rows ?? []).map((r) => (
        <div
          key={r.userId}
          className="flex items-center justify-between rounded-xl bg-secondary p-3"
        >
          <div>
            <p className="font-semibold">{r.name}</p>
            <p className="text-xs text-muted-foreground">
              {r.sales} {r.sales === 1 ? "sale" : "sales"} · {r.pieces} pcs
            </p>
          </div>
          <p className="font-bold">{money(r.revenue)}</p>
        </div>
      ))}
    </section>
  );
}

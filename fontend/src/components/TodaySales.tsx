import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { money } from "@/lib/format";
import BigButton from "@/components/BigButton";
import Field from "@/components/Field";

// One checkout recorded today: what was taken, what arrived, what is left
type SoldItem = { name: string; qty: number; unit: "bottle" | "shot" };
type RecordedSale = {
  id: string;
  time: string;
  soldBy: string;
  total: number;
  paid: number;
  balance: number;
  status: "cash" | "unpaid" | "partial" | "paid" | "waived";
  buyer: { firstName: string; lastName: string; phone: string } | null;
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

// The number is the identity; the name is only shown when one exists
const whoOf = (row: RecordedSale) =>
  row.buyer
    ? [row.buyer.firstName, row.buyer.lastName].filter(Boolean).join(" ") ||
      row.buyer.phone
    : "Cash sale";

// Everything recorded today, newest first. The shopkeeper opens this
// when a person leaves and takes the final payment against the total
// that was written down earlier: the system works out the balance.
// onSettled reports the phone whose account just cleared, so Sell can
// return to the cash default.
export default function TodaySales({
  refreshKey = 0,
  onSettled,
}: {
  refreshKey?: number;
  onSettled?: (phone: string) => void;
}) {
  const [rows, setRows] = useState<RecordedSale[] | null>(null);
  const [error, setError] = useState("");
  // Whose payment form is open, and the amount typed into it
  const [payFor, setPayFor] = useState<string | null>(null);
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  // What the last payment did, shown at the top of the list
  const [note, setNote] = useState("");

  const load = () =>
    api<{ data: RecordedSale[] }>("/sales/today")
      .then((r) => {
        setRows(r.data);
        setError("");
      })
      .catch((err) =>
        setError(err instanceof Error ? err.message : "Something went wrong"),
      );

  useEffect(() => {
    load();
  }, [refreshKey]);

  // Take money off this person's balance. The server works out what is
  // left across every loan of theirs, so the list just reloads.
  const pay = async (row: RecordedSale) => {
    if (!row.buyer) return;
    setError("");
    setNote("");
    setBusy(true);
    try {
      const r = await api<{
        data: { balance: number; settled: boolean; name: string };
      }>("/credit-sales/payments", {
        method: "POST",
        body: JSON.stringify({ phone: row.buyer.phone, amount: Number(amount) }),
      });
      setNote(
        r.data.settled
          ? `Received ${money(Number(amount))} from ${r.data.name} — paid in full.`
          : `Received ${money(Number(amount))} from ${r.data.name} — ${money(r.data.balance)} still owing.`,
      );
      setAmount("");
      setPayFor(null);
      if (r.data.settled) onSettled?.(row.buyer.phone);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="glass space-y-3 p-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">Recorded today</h2>
          <p className="text-xs text-muted-foreground">
            Settle a person when they leave — the balance is worked out
            for you.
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
      {note && (
        <p className="rounded-xl bg-emerald-100 p-3 text-sm font-medium text-emerald-800">
          {note}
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
          {rows.map((row) => {
            const open = row.balance > 0;
            const paying = payFor === row.id;
            return (
              <li
                key={row.id}
                className="rounded-2xl border border-white/70 bg-white/70 p-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">
                      {hm(row.time)} · {whoOf(row)}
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
                  <div className="shrink-0 text-right">
                    <p className="text-sm font-bold">{money(row.total)}</p>
                    {row.status === "cash" && (
                      <p className="text-xs text-emerald-700">paid</p>
                    )}
                    {row.status === "paid" && (
                      <p className="text-xs text-emerald-700">settled</p>
                    )}
                    {row.status === "waived" && (
                      <p className="text-xs text-muted-foreground">waived</p>
                    )}
                    {open && (
                      <p className="text-xs font-semibold text-red-700">
                        {money(row.balance)} owing
                      </p>
                    )}
                  </div>
                </div>

                {/* Nothing owed: nothing to do. Something owed: take it */}
                {open && row.buyer && !paying && (
                  <div className="mt-2 flex justify-end">
                    <button
                      onClick={() => {
                        setPayFor(row.id);
                        setNote("");
                      }}
                      className="rounded-xl bg-[#25D366] px-4 py-2 text-sm font-semibold text-white transition active:scale-95"
                    >
                      Record payment
                    </button>
                  </div>
                )}
                {open && row.buyer && paying && (
                  <div className="mt-2 space-y-2">
                    <Field
                      label="Amount received"
                      type="number"
                      inputMode="numeric"
                      min="1"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      placeholder={`Up to ${money(row.balance)}`}
                      autoFocus
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <BigButton
                        variant="soft"
                        onClick={() => {
                          setPayFor(null);
                          setAmount("");
                        }}
                      >
                        Cancel
                      </BigButton>
                      <BigButton
                        loading={busy}
                        disabled={!Number(amount)}
                        onClick={() => pay(row)}
                      >
                        Save payment
                      </BigButton>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

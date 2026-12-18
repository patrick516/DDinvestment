import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { money, typeMoney, typedAmount } from "@/lib/format";
import BigButton from "@/components/BigButton";
import Field from "@/components/Field";
import Modal from "@/components/Modal";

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

// Three views of the same list. "Owes" is the working default: whoever
// still owes (fully or partially) is right there. Settling a person
// drops their rows out of it immediately — the "Paid" filter keeps the
// day's history one tap away.
type Filter = "owes" | "partial" | "paid";
const FILTERS: { id: Filter; label: string }[] = [
  { id: "owes", label: "Owes" },
  { id: "partial", label: "Partially paid" },
  { id: "paid", label: "Paid" },
];
const match = (r: RecordedSale, f: Filter) =>
  f === "owes"
    ? r.balance > 0
    : f === "partial"
      ? r.status === "partial" && r.balance > 0
      : r.balance === 0;
const emptyWord = (f: Filter) =>
  f === "owes"
    ? "Nobody owes anything right now."
    : f === "partial"
      ? "No partially paid sales."
      : "Nothing settled yet today.";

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
  // Which slice of the list is showing: whoever owes is the default
  const [filter, setFilter] = useState<Filter>("owes");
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
        body: JSON.stringify({
          phone: row.buyer.phone,
          amount: typedAmount(amount),
        }),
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

  // What the filter is showing right now
  const visible = (rows ?? []).filter((r) => match(r, filter));
  // Whose payment dialog is open right now
  const payRow = (rows ?? []).find((r) => r.id === payFor) ?? null;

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

      {/* Owes first: whoever still owes (fully or partially) is here.
          Settled rows drop out of it the moment the balance hits zero */}
      <div className="flex flex-wrap gap-2">
        {FILTERS.map((f) => {
          const count = rows ? rows.filter((r) => match(r, f.id)).length : null;
          const active = filter === f.id;
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`rounded-full px-3 py-1.5 text-sm font-semibold transition active:scale-95 ${
                active
                  ? "bg-primary text-primary-foreground shadow-md shadow-primary/30"
                  : "bg-secondary text-secondary-foreground"
              }`}
            >
              {f.label}
              {count !== null && ` (${count})`}
            </button>
          );
        })}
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
      {rows && rows.length > 0 && visible.length === 0 && (
        <p className="text-sm text-muted-foreground">{emptyWord(filter)}</p>
      )}

      {rows && visible.length > 0 && (
        <ul className="space-y-2">
          {visible.map((row) => {
            const open = row.balance > 0;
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

                {/* Nothing owed: nothing to do. Something owed: take it
                    in a dialog — the list itself never stretches */}
                {open && row.buyer && (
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
              </li>
            );
          })}
        </ul>
      )}

      {/* Taking money for one row: a dialog over the list */}
      {payRow && payRow.buyer && (
        <Modal
          open
          onClose={() => {
            setPayFor(null);
            setAmount("");
          }}
          title={`Record payment · ${whoOf(payRow)}`}
          footer={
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
                disabled={!typedAmount(amount)}
                onClick={() => pay(payRow)}
              >
                Save payment
              </BigButton>
            </div>
          }
        >
          <div className="space-y-2">
            <p className="text-sm text-muted-foreground">
              {whoOf(payRow)} owes {money(payRow.balance)} — type what
              they hand over. Anything left stays on their tab.
            </p>
            <Field
              label="Amount received"
              type="text"
              inputMode="numeric"
              value={amount}
              onChange={(e) =>
                setAmount(typeMoney(e.target.value, payRow.balance))
              }
              placeholder={`Up to ${money(payRow.balance)}`}
              autoFocus
            />
          </div>
        </Modal>
      )}
    </section>
  );
}

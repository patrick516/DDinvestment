import { useEffect, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import {
  ChevronDown,
  ChevronUp,
  MessageCircle,
  Plus,
  UserRound,
} from "lucide-react";
import { api } from "@/lib/api";
import { money, typeMoney, typedAmount } from "@/lib/format";
import { sendPdfOnWhatsApp } from "@/lib/waShare";
import type { Debtor, LayoutContext, PaymentResult } from "@/types";
import BigButton from "@/components/BigButton";
import Field from "@/components/Field";
import Modal from "@/components/Modal";

// "3 days ago" / "1 day ago" / "today"
const ago = (days: number) =>
  days <= 0 ? "today" : days === 1 ? "1 day ago" : `${days} days ago`;

const fmtDay = (d: string) =>
  new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

// The name only when one was written down — otherwise the number is
// shown as the person's identity
const personLabel = (p: Debtor) =>
  [p.firstName, p.lastName].filter(Boolean).join(" ");

export default function Debtors() {
  const { user } = useOutletContext<LayoutContext>();
  // Only the owner may cross a balance out instead of collecting it
  const owner = user?.role === "owner";
  // null = still loading
  const [people, setPeople] = useState<Debtor[] | null>(null);
  const [totals, setTotals] = useState({ owed: 0, people: 0 });
  const [error, setError] = useState("");
  // Whose payment dialog is open, whose loans are expanded, and which
  // balance is waiting to be crossed out
  const [payFor, setPayFor] = useState<string | null>(null);
  const [openFor, setOpenFor] = useState<string | null>(null);
  const [waiveFor, setWaiveFor] = useState<{
    id: string;
    balance: number;
  } | null>(null);
  const [waiveReason, setWaiveReason] = useState("");
  const [waiveBusy, setWaiveBusy] = useState(false);
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  // The last saved payment, shown on that person's card
  const [result, setResult] = useState<
    (PaymentResult & { phone: string }) | null
  >(null);

  const load = () =>
    api<{ data: Debtor[]; totals: { owed: number; people: number } }>(
      "/credit-sales",
    )
      .then((r) => {
        setPeople(r.data);
        setTotals(r.totals);
      })
      .catch((err) =>
        setError(err instanceof Error ? err.message : "Something went wrong"),
      );

  useEffect(() => {
    load();
  }, []);

  // Save a payment against this person's oldest loans, then offer the receipt
  const pay = async (phone: string) => {
    setError("");
    setBusy(true);
    try {
      const r = await api<PaymentResult>("/credit-sales/payments", {
        method: "POST",
        body: JSON.stringify({ phone, amount: typedAmount(amount) }),
      });
      setResult({ ...r, phone });
      setAmount("");
      setPayFor(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  };

  // The owner crosses out what is left: the money was never received,
  // so it disappears from every total without counting as a payment
  const waive = async (id: string) => {
    setError("");
    setWaiveBusy(true);
    try {
      await api(`/credit-sales/${id}/waive`, {
        method: "POST",
        body: JSON.stringify({ reason: waiveReason }),
      });
      setWaiveFor(null);
      setWaiveReason("");
      setResult(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setWaiveBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Owed</h1>
          <p className="text-sm text-muted-foreground">
            Who still owes money, how much, and for how long.
          </p>
        </div>
        {/* Every sale is recorded on the Sell screen: paid in full, part
            paid, or nothing yet — the rest lands here automatically */}
        <Link
          to="/sell"
          className="flex h-12 items-center gap-2 rounded-2xl bg-primary px-5 font-semibold text-primary-foreground shadow-md shadow-primary/30 transition active:scale-95"
        >
          <Plus size={20} /> New sale
        </Link>
      </div>

      {error && (
        <p className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">
          {error}
        </p>
      )}

      {!people && !error && (
        <p className="text-muted-foreground">Loading who owes money...</p>
      )}

      {people && (
        <>
          {/* The big numbers first: total out there, and how many people */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-3xl border border-red-200 bg-red-50 p-4">
              <p className="text-sm text-muted-foreground">Total owed</p>
              <p className="text-2xl font-bold">{money(totals.owed)}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                money on loan that has not arrived yet
              </p>
            </div>
            <div className="rounded-3xl border border-amber-200 bg-amber-50 p-4">
              <p className="text-sm text-muted-foreground">People owing</p>
              <p className="text-2xl font-bold">{totals.people}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {totals.people === 1 ? "one buyer" : "buyers with open loans"}
              </p>
            </div>
          </div>

          {people.length === 0 && (
            <p className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
              Nobody owes anything. Well done!
            </p>
          )}

          <section className="space-y-3">
            {people.map((p) => {
              const expanded = openFor === p.phone;
              const res = result?.phone === p.phone ? result : null;
              const label = personLabel(p);
              return (
                <article key={p.phone} className="glass space-y-3 p-4">
                  <div className="flex items-start gap-3">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary/15 font-bold text-primary">
                      <UserRound size={20} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{label || p.phone}</p>
                      <p className="text-sm text-muted-foreground">
                        {label && <>{p.phone} · </>}
                        {p.loanCount}{" "}
                        {p.loanCount === 1 ? "loan" : "loans"} · taken{" "}
                        {ago(p.daysOwed)}
                      </p>
                    </div>
                    <p className="shrink-0 text-lg font-bold text-red-700">
                      {money(p.totalOwed)}
                    </p>
                  </div>

                  {/* The receipt of the payment just saved, with send buttons */}
                  {res && (
                    <div className="space-y-2 rounded-xl bg-emerald-100 p-3">
                      <p className="font-medium text-emerald-800">
                        {res.settled
                          ? `Payment saved. ${res.name} is fully settled — invoice ready.`
                          : `Payment saved. ${money(res.balance)} still owing.`}
                      </p>
                      {res.whatsappUrl && (
                        <button
                          onClick={() =>
                            sendPdfOnWhatsApp(
                              res.invoiceUrl || res.receiptUrl,
                              res.whatsappUrl,
                              res.settled ? "invoice.pdf" : "receipt.pdf",
                            )
                          }
                          className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#25D366] font-semibold text-white transition active:scale-95"
                        >
                          <MessageCircle size={20} /> Send on WhatsApp
                        </button>
                      )}
                      {res.invoiceUrl && (
                        <a
                          href={res.invoiceUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="block text-center text-sm font-medium text-emerald-800 underline"
                        >
                          View invoice (PDF)
                        </a>
                      )}
                      {res.receiptUrl && !res.invoiceUrl && (
                        <a
                          href={res.receiptUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="block text-center text-sm font-medium text-emerald-800 underline"
                        >
                          View receipt (PDF)
                        </a>
                      )}
                    </div>
                  )}

                  {/* Record payment opens a dialog; the card itself stays
                      as it was */}
                  <div className="grid grid-cols-2 gap-2">
                    <BigButton
                      variant="soft"
                      onClick={() => {
                        setPayFor(p.phone);
                        setResult(null);
                      }}
                    >
                      Record payment
                    </BigButton>
                    <a
                      href={p.reminderUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-[#25D366] text-lg font-semibold text-white transition active:scale-95"
                    >
                      <MessageCircle size={20} /> Remind
                    </a>
                  </div>

                  {/* Taking money for this person: a dialog over the page */}
                  {payFor === p.phone && (
                    <Modal
                      open
                      onClose={() => {
                        setPayFor(null);
                        setAmount("");
                      }}
                      title={`Record payment · ${label || p.phone}`}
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
                            onClick={() => pay(p.phone)}
                            disabled={!typedAmount(amount)}
                          >
                            Save payment
                          </BigButton>
                        </div>
                      }
                    >
                      <div className="space-y-2">
                        <p className="text-sm text-muted-foreground">
                          {label || p.phone} owes {money(p.totalOwed)} — type
                          what they hand over. Anything left stays on their
                          tab.
                        </p>
                        <Field
                          label="Amount received"
                          type="text"
                          inputMode="numeric"
                          value={amount}
                          onChange={(e) =>
                            setAmount(typeMoney(e.target.value, p.totalOwed))
                          }
                          placeholder={`Up to ${money(p.totalOwed)}`}
                          autoFocus
                        />
                      </div>
                    </Modal>
                  )}

                  {/* Every open loan of this person, oldest first */}
                  <button
                    onClick={() => setOpenFor(expanded ? null : p.phone)}
                    className="flex w-full items-center justify-between rounded-xl px-1 py-1 text-sm font-medium text-muted-foreground"
                  >
                    {expanded ? "Hide loans" : `See ${p.loanCount} loan${p.loanCount === 1 ? "" : "s"}`}
                    {expanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                  </button>
                  {expanded && (
                    <ul className="space-y-2">
                      {p.loans.map((l) => (
                        <li
                          key={l._id}
                          className="rounded-xl bg-secondary/60 px-3 py-2 text-sm"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-muted-foreground">
                              {fmtDay(l.date)} ·{" "}
                              {l.items
                                .map((i) => `${i.quantity} × ${i.name}`)
                                .join(", ")}
                            </span>
                            <span className="shrink-0 pl-2 font-semibold">
                              {l.balance > 0 ? money(l.balance) : "paid"}
                            </span>
                          </div>

                          {/* Owner only: stop chasing what will not come */}
                          {owner && l.balance > 0 && (
                            <div className="mt-1 flex justify-end">
                              <button
                                onClick={() => {
                                  setWaiveFor({
                                    id: l._id,
                                    balance: l.balance,
                                  });
                                  setWaiveReason("");
                                }}
                                className="text-xs font-semibold text-muted-foreground underline"
                              >
                                Waive the rest
                              </button>
                            </div>
                          )}
                          {/* Crossing a balance out: a dialog, with the
                              amount it will strike out */}
                          {waiveFor?.id === l._id && (
                            <Modal
                              open
                              onClose={() => {
                                setWaiveFor(null);
                                setWaiveReason("");
                              }}
                              title="Waive the rest?"
                              footer={
                                <div className="grid grid-cols-2 gap-2">
                                  <BigButton
                                    variant="soft"
                                    onClick={() => {
                                      setWaiveFor(null);
                                      setWaiveReason("");
                                    }}
                                  >
                                    Cancel
                                  </BigButton>
                                  <BigButton
                                    loading={waiveBusy}
                                    onClick={() => waive(l._id)}
                                  >
                                    Waive it
                                  </BigButton>
                                </div>
                              }
                            >
                              <div className="space-y-3">
                                <p className="font-medium text-amber-900">
                                  Cross out {money(l.balance)}? It will not
                                  count as money received — every total
                                  drops by that much.
                                </p>
                                <input
                                  value={waiveReason}
                                  onChange={(e) =>
                                    setWaiveReason(e.target.value)
                                  }
                                  placeholder="Reason (optional)"
                                  maxLength={200}
                                  className="h-11 w-full rounded-xl border border-input bg-white px-3 text-sm outline-none focus:border-primary"
                                />
                              </div>
                            </Modal>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </article>
              );
            })}
          </section>
        </>
      )}
    </div>
  );
}

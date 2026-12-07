import { useEffect, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { HandCoins, Tag } from "lucide-react";
import { api } from "@/lib/api";
import { money } from "@/lib/format";
import type { LayoutContext, LossEntry, LossSummary } from "@/types";
import BigButton from "@/components/BigButton";
import Field from "@/components/Field";
import Thumb from "@/components/Thumb";

const fmt = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

const errText = (e: unknown) =>
  e instanceof Error ? e.message : "Something went wrong";

// Cómo se cerró cada pérdida, en palabras de la app
const closedBy = (via?: string) =>
  via === "price uplift"
    ? "Earned back"
    : via === "supplier claim"
      ? "Paid back"
      : "Written off";

// El recargo sugerido: cubre la deuda en unas 100 piezas, en múltiplos de 10
const suggestUplift = (e: LossEntry) => {
  const left = Math.max(0, e.amount - e.recovered);
  return Math.max(10, Math.ceil(left / 1000) * 10);
};

export default function Recovery() {
  const { user } = useOutletContext<LayoutContext>();
  const [data, setData] = useState<LossSummary | null>(null);
  const [error, setError] = useState("");
  // Qué fila está abierta y con qué formulario: precio o dinero que volvió
  const [rowId, setRowId] = useState<string | null>(null);
  const [mode, setMode] = useState<"uplift" | "credit">("uplift");
  const [uplift, setUplift] = useState("");
  const [endDate, setEndDate] = useState("");
  const [moneyBack, setMoneyBack] = useState("");
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [busy, setBusy] = useState("");

  const load = () =>
    api<LossSummary>("/losses")
      .then((d) => {
        setData(d);
        setError("");
      })
      .catch((e) => setError(errText(e)));

  useEffect(() => {
    load();
  }, []);

  if (user && user.role !== "owner") {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-bold">Recover losses</h1>
        <p className="text-muted-foreground">
          Only the owner can open the recovery book.
        </p>
        <Link to="/" className="font-semibold text-primary">
          Back to home
        </Link>
      </div>
    );
  }

  // Guarda la acción de una fila y vuelve a leer el libro
  const run = async (key: string, request: () => Promise<unknown>) => {
    setBusy(key);
    setError("");
    try {
      await request();
      await load();
      return true;
    } catch (e) {
      setError(errText(e));
      return false;
    } finally {
      setBusy("");
    }
  };

  const openForm = (id: string, next: "uplift" | "credit", e: LossEntry) => {
    setRowId(id);
    setMode(next);
    setConfirmId(null);
    setEndDate("");
    setMoneyBack("");
    // El campo del recargo arranca ya con la sugerencia
    setUplift(String(next === "uplift" ? suggestUplift(e) : ""));
  };

  const cancelForm = () => {
    setRowId(null);
    setError("");
  };

  const savePlan = async (e: LossEntry) => {
    const ok = await run(e._id, () =>
      api(`/losses/${e._id}/recovery`, {
        method: "POST",
        body: JSON.stringify({
          uplift: Number(uplift),
          endDate: endDate || undefined,
        }),
      }),
    );
    if (ok) cancelForm();
  };

  const saveCredit = async (e: LossEntry) => {
    const ok = await run(e._id, () =>
      api(`/losses/${e._id}/credit`, {
        method: "POST",
        body: JSON.stringify({ amount: Number(moneyBack) }),
      }),
    );
    if (ok) cancelForm();
  };

  // Escribir a pérdida se acepta con dos toques, para no perderla sin querer
  const accept = async (e: LossEntry) => {
    if (confirmId !== e._id) {
      setConfirmId(e._id);
      setRowId(null);
      return;
    }
    setConfirmId(null);
    await run(e._id, () =>
      api(`/losses/${e._id}/close`, { method: "POST", body: "{}" }),
    );
  };

  const revert = (productId: string) =>
    run(productId, () =>
      api(`/losses/revert/${productId}`, { method: "POST", body: "{}" }),
    );

  const open = data
    ? data.entries.filter((e) => e.status === "open")
    : [];
  const closed = data
    ? data.entries.filter((e) => e.status === "closed").slice(0, 10)
    : [];
  const t = data ? data.totals : { open: 0, recovered: 0, closed: 0, openCount: 0 };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Recover losses</h1>
        <p className="text-muted-foreground">
          Turn missing stock back into money, one piece at a time.
        </p>
      </div>

      {error && (
        <p className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">
          {error}
        </p>
      )}

      {!data && !error && (
        <p className="text-muted-foreground">Loading the book...</p>
      )}

      {data && (
        <>
          {/* Lo que se debe, lo que ya se recuperó y los planes corriendo */}
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-3xl border border-red-200 bg-red-50 p-4">
              <p className="text-sm text-muted-foreground">Still to recover</p>
              <p className="text-2xl font-bold">{money(t.open)}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {t.openCount} open {t.openCount === 1 ? "loss" : "losses"}
              </p>
            </div>
            <div className="rounded-3xl border border-emerald-200 bg-emerald-50 p-4">
              <p className="text-sm text-muted-foreground">Recovered so far</p>
              <p className="text-2xl font-bold">{money(t.recovered)}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                earned back from sales and refunds
              </p>
            </div>
            <div className="rounded-3xl border border-amber-200 bg-amber-50 p-4">
              <p className="text-sm text-muted-foreground">Plans running</p>
              <p className="text-2xl font-bold">{data.plans.length}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                prices held a little higher
              </p>
            </div>
          </div>

          {/* Los precios que están subidos ahora mismo */}
          {data.plans.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-lg font-bold">
                Prices raised to earn the money back
              </h2>
              {data.plans.map((p) => (
                <article key={p.productId} className="glass space-y-3 p-4">
                  <div className="flex items-center gap-3">
                    <Thumb image={p.image} name={p.name} size={48} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">
                        {p.name} {p.size}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {money(p.basePrice)} →{" "}
                        <span className="font-semibold text-primary">
                          {money(p.sellingPrice)}
                        </span>{" "}
                        · +{money(p.uplift)} per piece
                      </p>
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Since {fmt(p.startedAt)}
                    {p.endsAt
                      ? ` · back to normal on ${fmt(p.endsAt)}`
                      : " · runs until the loss is covered"}
                  </p>
                  <BigButton
                    variant="soft"
                    loading={busy === p.productId}
                    onClick={() => revert(p.productId)}
                  >
                    Return to normal price
                  </BigButton>
                </article>
              ))}
            </section>
          )}

          {/* Cada hueco en el estante, con lo que falta por ganar */}
          <section className="space-y-3">
            <h2 className="text-lg font-bold">Open losses</h2>
            {open.length === 0 && (
              <p className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
                Nothing is missing. Your shelf matches your records.
              </p>
            )}
            {open.map((e) => {
              const left = Math.max(0, e.amount - e.recovered);
              const pct = e.amount
                ? Math.min(100, Math.round((e.recovered / e.amount) * 100))
                : 0;
              const each = Number(uplift) || 0;
              const pieces =
                each > 0 ? Math.ceil(left / each) : 0;

              return (
                <article key={e._id} className="glass space-y-3 p-4">
                  <div className="flex items-start gap-3">
                    <Thumb
                      image={
                        typeof e.product === "string"
                          ? undefined
                          : e.product.image
                      }
                      name={typeof e.product === "string" ? "" : e.product.name}
                      size={48}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">
                        {typeof e.product === "string"
                          ? "A drink"
                          : `${e.product.name} ${e.product.size}`.trim()}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {e.quantity} pcs missing · {e.reason || "no reason"} ·{" "}
                        {fmt(e.date)}
                      </p>
                    </div>
                    <p className="shrink-0 font-bold">{money(left)}</p>
                  </div>

                  <div>
                    <div className="h-2 rounded-full bg-primary/15">
                      <div
                        className="h-2 rounded-full bg-primary/60"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {e.recovered > 0
                        ? `${money(e.recovered)} of ${money(e.amount)} recovered`
                        : `${money(e.amount)} to recover`}
                    </p>
                  </div>

                  {rowId === e._id && mode === "uplift" ? (
                    <form
                      onSubmit={(ev) => {
                        ev.preventDefault();
                        savePlan(e);
                      }}
                      className="space-y-3 rounded-2xl border border-border bg-white/80 p-3"
                    >
                      <Field
                        label={`How much to add to this drink?`}
                        type="number"
                        min="1"
                        step="1"
                        value={uplift}
                        onChange={(ev) => setUplift(ev.target.value)}
                        required
                        autoFocus
                      />
                      <p className="text-xs text-muted-foreground">
                        Every piece sold gives back {money(each)}. You need{" "}
                        <strong>{pieces || 0}</strong> pieces to cover{" "}
                        {money(left)}.
                      </p>
                      <Field
                        label="End on (optional)"
                        type="date"
                        value={endDate}
                        onChange={(ev) => setEndDate(ev.target.value)}
                      />
                      <p className="text-xs text-muted-foreground">
                        Leave it empty and it stops by itself the moment the
                        money is covered.
                      </p>
                      <div className="flex gap-2">
                        <BigButton type="submit" loading={busy === e._id}>
                          Start recovery
                        </BigButton>
                        <button
                          type="button"
                          onClick={cancelForm}
                          className="h-14 shrink-0 rounded-2xl px-4 font-semibold text-muted-foreground"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  ) : rowId === e._id && mode === "credit" ? (
                    <form
                      onSubmit={(ev) => {
                        ev.preventDefault();
                        saveCredit(e);
                      }}
                      className="space-y-3 rounded-2xl border border-border bg-white/80 p-3"
                    >
                      <Field
                        label="How much came back to the shop?"
                        type="number"
                        min="1"
                        step="1"
                        value={moneyBack}
                        onChange={(ev) => setMoneyBack(ev.target.value)}
                        required
                        autoFocus
                      />
                      <p className="text-xs text-muted-foreground">
                        A supplier refund, money found, an insurance payout, or
                        anything else that covers it.
                      </p>
                      <div className="flex gap-2">
                        <BigButton type="submit" loading={busy === e._id}>
                          Save it
                        </BigButton>
                        <button
                          type="button"
                          onClick={cancelForm}
                          className="h-14 shrink-0 rounded-2xl px-4 font-semibold text-muted-foreground"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => openForm(e._id, "uplift", e)}
                        className="flex h-11 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground"
                      >
                        <Tag size={16} />
                        Raise price
                      </button>
                      <button
                        type="button"
                        onClick={() => openForm(e._id, "credit", e)}
                        className="flex h-11 items-center gap-2 rounded-xl border border-border bg-white/70 px-4 text-sm font-semibold"
                      >
                        <HandCoins size={16} />
                        Money came back
                      </button>
                      <button
                        type="button"
                        onClick={() => accept(e)}
                        className={`h-11 rounded-xl px-4 text-sm font-semibold ${
                          confirmId === e._id
                            ? "bg-destructive/10 text-destructive"
                            : "text-muted-foreground"
                        }`}
                      >
                        {confirmId === e._id
                          ? "Tap again to write off"
                          : "Write off"}
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </section>

          {/* Lo que ya se saldó, para poder revisarlo */}
          {closed.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-lg font-bold">Closed</h2>
              {closed.map((e) => (
                <article
                  key={e._id}
                  className="flex items-center gap-3 rounded-2xl border border-white/70 bg-white/70 p-4 opacity-70"
                >
                  <Thumb
                    image={
                      typeof e.product === "string"
                        ? undefined
                        : e.product.image
                    }
                    name={typeof e.product === "string" ? "" : e.product.name}
                    size={40}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">
                      {typeof e.product === "string"
                        ? "A drink"
                        : `${e.product.name} ${e.product.size}`.trim()}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {money(e.recovered)} of {money(e.amount)} · {fmt(e.date)}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-primary/15 px-3 py-1 text-xs font-semibold text-primary">
                    {closedBy(e.closedVia)}
                  </span>
                </article>
              ))}
            </section>
          )}
        </>
      )}
    </div>
  );
}

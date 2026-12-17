import { useEffect, useRef, useState } from "react";
import {
  useLocation,
  useOutletContext,
  useSearchParams,
} from "react-router-dom";
import {
  ChevronDown,
  Minus,
  Plus,
  ShoppingCart,
  Trash2,
  MessageCircle,
} from "lucide-react";
import { api } from "@/lib/api";
import { unitCost } from "@/lib/format";
import { sendPdfOnWhatsApp } from "@/lib/waShare";
import type { Debtor, LayoutContext, Product, SaleCredit } from "@/types";
import BigButton from "@/components/BigButton";
import Field from "@/components/Field";
import ProductSelect from "@/components/ProductSelect";
import Thumb from "@/components/Thumb";
import TodaySales from "@/components/TodaySales";

// One item in the basket: the unit it is counted in, and how many
type Unit = "bottle" | "shot";
type Line = { product: Product; qty: number; unit: Unit };
const mk = (n: number) => `MK ${n.toLocaleString()}`;

// How many shots can be sold right now: finish the open pool first, then
// whole bottles (the server opens them as needed)
const shotCap = (p: Product) =>
  (p.openShots || 0) + Math.max(0, p.currentStock) * (p.shotsPerBottle || 24);

// The price of one piece in the line's unit
const linePrice = (l: Line) =>
  l.unit === "shot" ? l.product.shotPrice || 0 : l.product.sellingPrice;

// What one piece in this unit costs the shop. Owners only: attendants
// never receive the cost, so their estimate quietly reads zero
const lineCost = (l: Line) =>
  l.unit === "shot"
    ? unitCost(l.product) / (l.product.shotsPerBottle || 24)
    : unitCost(l.product);

// The most a line can reach in its own unit
const capOf = (l: Line) =>
  l.unit === "shot" ? shotCap(l.product) : l.product.currentStock;

// One screen for every sale. The "Paid now" field under the total
// decides what happens: left at the total it is a plain cash sale,
// lowered below it (or set to 0) the rest becomes a debt the person
// can settle later from the "Recorded today" list on this same page.
export default function Sell() {
  const { user } = useOutletContext<LayoutContext>();
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const [products, setProducts] = useState<Product[] | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const [error, setError] = useState("");
  // The total of the sale that was just completed
  const [doneTotal, setDoneTotal] = useState<number | null>(null);
  // How much of it was handed over at once (0 = fully on loan)
  const [donePaid, setDonePaid] = useState(0);
  // The quotation link to send on WhatsApp when something is still owed
  const [doneCredit, setDoneCredit] = useState<SaleCredit | null>(null);
  // "Paid now": null = untouched = the full total. Once edited the
  // value is pinned, so adding another item keeps what they handed over.
  const [paidStr, setPaidStr] = useState<string | null>(null);
  // Who is taking the rest — shown only when money is short of the total
  const [buyer, setBuyer] = useState({
    firstName: "",
    lastName: "",
    phone: "",
  });
  // People who already owe something: one tap fills their details, so
  // the usual "pay later" ending takes two taps instead of typing
  const [known, setKnown] = useState<
    { firstName: string; lastName: string; phone: string }[] | null
  >(null);
  const [loading, setLoading] = useState(false);
  // Bumped after every sale so the list below shows it straight away
  const [saleKey, setSaleKey] = useState(0);
  // Remembers which scan we already added, so it is never added twice
  const handled = useRef("");

  const load = () =>
    api<{ data: Product[] }>("/products")
      .then((r) => setProducts(r.data))
      .catch((err) =>
        setError(err instanceof Error ? err.message : "Something went wrong"),
      );

  useEffect(() => {
    load();
  }, []);

  // Add one piece of an item to the basket, in the unit it sells in
  const add = (p: Product) => {
    setDoneTotal(null);
    setDoneCredit(null);
    setError("");
    const unit: Unit = p.sellByShots ? "shot" : "bottle";
    if ((unit === "shot" ? shotCap(p) : p.currentStock) < 1)
      return setError(`${p.name} is out of stock`);
    setLines((prev) => {
      const i = prev.findIndex((l) => l.product._id === p._id);
      // New item: start at 1 in its own unit. Already there: add 1, but
      // never more than that unit's cap
      if (i < 0) return [...prev, { product: p, qty: 1, unit }];
      return prev.map((l, j) =>
        j === i
          ? { ...l, qty: Math.min(l.qty + 1, Math.max(1, capOf(l))) }
          : l,
      );
    });
  };

  // When the Scan button sends us here with ?product=..., add that item once
  useEffect(() => {
    const id = params.get("product");
    if (!id || !products || handled.current === location.key) return;
    handled.current = location.key;
    const p = products.find((x) => x._id === id);
    if (p) add(p);
    setParams({}, { replace: true });
  }, [products, params, location.key]);

  // Set a quantity, kept between 1 and the line's own unit cap
  const setQty = (id: string, value: number) =>
    setLines((prev) =>
      prev.map((l) =>
        l.product._id === id
          ? { ...l, qty: Math.max(1, Math.min(capOf(l), value)) }
          : l,
      ),
    );

  // Switch a line between bottles and shots, keeping the quantity sane
  const setUnit = (id: string, unit: Unit) =>
    setLines((prev) =>
      prev.map((l) => {
        if (l.product._id !== id) return l;
        const next: Line = { ...l, unit };
        return { ...next, qty: Math.max(1, Math.min(capOf(next), l.qty)) };
      }),
    );

  const remove = (id: string) =>
    setLines((prev) => prev.filter((l) => l.product._id !== id));

  // The maths: everything is worked out from the basket.
  // Cost per piece is the real shelf cost, batch by batch (owners only:
  // attendants never receive it). The exact profit always comes from the
  // server, from the batches themselves.
  const pieces = lines.reduce((s, l) => s + l.qty, 0);
  const shots = lines
    .filter((l) => l.unit === "shot")
    .reduce((s, l) => s + l.qty, 0);
  const bottles = pieces - shots;
  const total = lines.reduce((s, l) => s + l.qty * linePrice(l), 0);
  const profit = lines.reduce(
    (s, l) => s + l.qty * (linePrice(l) - lineCost(l)),
    0,
  );
  // What they actually hand over right now. An untouched field means
  // the full total arrived; anything lower leaves a balance behind.
  const paid = paidStr === null ? total : Math.max(0, Number(paidStr) || 0);
  const owed = total - paid;
  const short = paid < total;

  // The moment money falls short of the total, have the regulars ready
  useEffect(() => {
    if (!short || known) return;
    api<{ data: Debtor[] }>("/credit-sales")
      .then((r) =>
        setKnown(
          r.data.slice(0, 8).map((d) => ({
            firstName: d.firstName,
            lastName: d.lastName,
            phone: d.phone,
          })),
        ),
      )
      .catch(() => setKnown([]));
  }, [short, known]);

  const complete = async () => {
    setError("");
    // Money short of the total leaves a balance: the buyer must be known
    if (short && !buyer.firstName.trim()) {
      setError("Enter the buyer's first name");
      return;
    }
    if (short && buyer.phone.replace(/\D/g, "").length < 7) {
      setError("Enter a valid phone number for the buyer");
      return;
    }
    setLoading(true);
    try {
      const r = await api<{ credit?: SaleCredit }>("/sales", {
        method: "POST",
        body: JSON.stringify({
          items: lines.map((l) => ({
            productId: l.product._id,
            quantity: l.qty,
            unit: l.unit,
          })),
          received: paid,
          // Only a balance needs the buyer's details
          ...(short ? { buyer } : {}),
        }),
      });
      setDoneCredit(r.credit ?? null);
      setDonePaid(paid);
      setBuyer({ firstName: "", lastName: "", phone: "" });
      setPaidStr(null);
      setDoneTotal(total);
      setLines([]);
      setSaleKey((k) => k + 1);
      // Back to the top: the confirmation and its send buttons wait there
      window.scrollTo({ top: 0, behavior: "smooth" });
      // Stock changed, so get the fresh numbers
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold">Sell</h1>
        <p className="text-sm text-muted-foreground">
          Tap an item to add it. They paid everything? Tap Complete sale.
          Paying later or less? Tap Pay later — the rest is written down
          as owed and settled from the list below.
        </p>
      </div>

      {/* Phone only: a strip that stays at the top and jumps to the basket */}
      {lines.length > 0 && (
        <button
          onClick={() =>
            document
              .getElementById("basket")
              ?.scrollIntoView({ behavior: "smooth" })
          }
          className="sticky top-16 z-10 flex w-full items-center justify-between rounded-2xl bg-primary px-4 py-3 font-semibold text-primary-foreground shadow-lg shadow-primary/30 xl:hidden"
        >
          <span className="flex items-center gap-2">
            <ShoppingCart size={20} /> {bottles} pcs
            {shots > 0 && <> · {shots} shots</>} · {mk(total)}
          </span>
          <span className="flex items-center gap-1 text-sm">
            Review <ChevronDown size={18} />
          </span>
        </button>
      )}

      {error && (
        <p className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">
          {error}
        </p>
      )}
      {doneTotal !== null && !doneCredit && (
        <p className="rounded-xl bg-emerald-100 p-3 font-medium text-emerald-800">
          Sale saved. Total {mk(doneTotal)}.
        </p>
      )}
      {doneCredit && (
        <div className="space-y-2 rounded-xl bg-emerald-100 p-3">
          <p className="font-medium text-emerald-800">
            {donePaid > 0
              ? `Sale saved. Received ${mk(donePaid)} · ${mk((doneTotal ?? 0) - donePaid)} still owed.`
              : `Sale saved on loan. ${mk(doneTotal ?? 0)} owed.`}
          </p>
          {doneCredit.whatsappUrl && (
            <button
              onClick={() =>
                sendPdfOnWhatsApp(
                  doneCredit.pdfUrl,
                  doneCredit.whatsappUrl,
                  "quotation.pdf",
                )
              }
              className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#25D366] font-semibold text-white transition active:scale-95"
            >
              <MessageCircle size={20} /> Send quotation on WhatsApp
            </button>
          )}
          {doneCredit.pdfUrl && (
            <a
              href={doneCredit.pdfUrl}
              target="_blank"
              rel="noreferrer"
              className="block text-center text-sm font-medium text-emerald-800 underline"
            >
              View quotation (PDF)
            </a>
          )}
        </div>
      )}

      {/* Very wide screens: items on the left, basket on the right */}
      <div className="space-y-5 xl:grid xl:grid-cols-[1fr_360px] xl:items-start xl:gap-6 xl:space-y-0">
        <div>
          {products && (
            <ProductSelect
              products={products}
              onPick={add}
              gridClass="sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-2 2xl:grid-cols-3"
            />
          )}
        </div>

        <aside id="basket" className="space-y-3 xl:sticky xl:top-24">
          <h2 className="text-lg font-bold">
            Basket{" "}
            {lines.length > 0 && (
              <span className="text-muted-foreground">
                ({bottles} pcs{shots > 0 && ` · ${shots} shots`})
              </span>
            )}
          </h2>
          {lines.length === 0 && (
            <p className="glass p-6 text-center text-sm text-muted-foreground">
              Tap an item to add it to the sale.
            </p>
          )}

          {lines.map((line) => {
            const { product: p, qty, unit } = line;
            return (
              <article key={p._id} className="glass space-y-3 p-3">
                <div className="flex items-center gap-3">
                  <Thumb image={p.image} name={p.name} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">
                      {p.name} {p.size}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {mk(linePrice(line))} per {unit === "shot" ? "shot" : "bottle"}
                      {" · "}
                      {p.sellByShots
                        ? `${p.openShots || 0} shots open · ${p.currentStock} bottles`
                        : `${p.currentStock} in stock`}
                    </p>
                  </div>
                  <button
                    onClick={() => remove(p._id)}
                    aria-label="Remove"
                    className="flex h-10 w-10 items-center justify-center rounded-xl text-destructive hover:bg-destructive/10"
                  >
                    <Trash2 size={18} />
                  </button>
                </div>

                {/* Items sold both ways choose their unit per line. The
                    server opens bottles as needed when shots run past the
                    open pool, so the shot cap counts whole bottles too */}
                {p.sellByShots && (
                  <div className="flex gap-2">
                    <button
                      onClick={() => setUnit(p._id, "bottle")}
                      disabled={unit === "bottle" || p.currentStock < 1}
                      className={`flex-1 rounded-xl py-2 text-sm font-semibold transition ${
                        unit === "bottle"
                          ? "bg-primary text-primary-foreground"
                          : "bg-secondary disabled:opacity-40"
                      }`}
                    >
                      Bottle
                    </button>
                    <button
                      onClick={() => setUnit(p._id, "shot")}
                      disabled={unit === "shot" || shotCap(p) < 1}
                      className={`flex-1 rounded-xl py-2 text-sm font-semibold transition ${
                        unit === "shot"
                          ? "bg-primary text-primary-foreground"
                          : "bg-secondary disabled:opacity-40"
                      }`}
                    >
                      Shot
                    </button>
                  </div>
                )}

                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setQty(p._id, qty - 1)}
                      aria-label="Less"
                      className="flex h-11 w-11 items-center justify-center rounded-xl bg-secondary"
                    >
                      <Minus size={18} />
                    </button>
                    <input
                      type="number"
                      inputMode="numeric"
                      value={qty}
                      onChange={(e) =>
                        setQty(p._id, Math.floor(Number(e.target.value)) || 1)
                      }
                      className="h-11 w-16 rounded-xl border border-input bg-white/80 text-center font-semibold outline-none focus:border-primary"
                    />
                    <button
                      onClick={() => setQty(p._id, qty + 1)}
                      aria-label="More"
                      className="flex h-11 w-11 items-center justify-center rounded-xl bg-secondary"
                    >
                      <Plus size={18} />
                    </button>
                    <span className="text-sm text-muted-foreground">
                      {unit === "shot" ? "shots" : "pcs"}
                    </span>
                  </div>
                  <p className="text-lg font-bold">
                    {mk(qty * linePrice(line))}
                  </p>
                </div>
              </article>
            );
          })}

          {/* Total, what they hand over, and the button */}
          {lines.length > 0 && (
            <div className="glass space-y-3 p-4">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Total</span>
                <span className="text-2xl font-bold">{mk(total)}</span>
              </div>

              {/* What they actually hand over right now. Left at the
                  total it is a plain cash sale; lowered below it the
                  rest is written down as owed against the buyer */}
              <div className="space-y-2">
                <Field
                  label="Paid now (MK)"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  value={paidStr ?? total}
                  onChange={(e) => setPaidStr(e.target.value)}
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setPaidStr(String(total))}
                    className="rounded-full bg-secondary px-3 py-1.5 text-xs font-semibold text-secondary-foreground transition active:scale-95"
                  >
                    Full {mk(total)}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaidStr("0")}
                    className="rounded-full bg-secondary px-3 py-1.5 text-xs font-semibold text-secondary-foreground transition active:scale-95"
                  >
                    Pay later
                  </button>
                </div>
                {short && (
                  <p className="text-sm font-semibold text-red-700">
                    {mk(owed)} still owed
                  </p>
                )}
              </div>

              {user?.role === "owner" && (
                <p className="text-right text-sm text-muted-foreground">
                  Profit on this sale: {mk(profit)}
                </p>
              )}

              {/* Money short of the total: who is taking the rest?
                  One tap on a regular fills everything in */}
              {short && (
                <div className="space-y-2">
                  <p className="text-xs text-muted-foreground">
                    Who is taking the rest? A quotation is made to send on
                    WhatsApp.
                  </p>
                  {known && known.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {known.map((k) => {
                        const active =
                          buyer.phone.replace(/\D/g, "").slice(-9) ===
                          k.phone.replace(/\D/g, "").slice(-9);
                        return (
                          <button
                            key={k.phone}
                            type="button"
                            onClick={() =>
                              setBuyer({
                                firstName: k.firstName,
                                lastName: k.lastName,
                                phone: k.phone,
                              })
                            }
                            className={`rounded-full px-3 py-1.5 text-xs font-semibold transition active:scale-95 ${
                              active
                                ? "bg-primary text-primary-foreground"
                                : "bg-secondary text-secondary-foreground"
                            }`}
                          >
                            {[k.firstName, k.lastName]
                              .filter(Boolean)
                              .join(" ")}
                          </button>
                        );
                      })}
                    </div>
                  )}
                  <Field
                    label="First name"
                    value={buyer.firstName}
                    onChange={(e) =>
                      setBuyer({ ...buyer, firstName: e.target.value })
                    }
                    placeholder="e.g. Jane"
                    autoComplete="off"
                  />
                  <Field
                    label="Last name (optional)"
                    value={buyer.lastName}
                    onChange={(e) =>
                      setBuyer({ ...buyer, lastName: e.target.value })
                    }
                    placeholder="e.g. Banda"
                    autoComplete="off"
                  />
                  <Field
                    label="Phone"
                    type="tel"
                    inputMode="tel"
                    value={buyer.phone}
                    onChange={(e) =>
                      setBuyer({ ...buyer, phone: e.target.value })
                    }
                    placeholder="e.g. 0991 234 567"
                    autoComplete="off"
                  />
                </div>
              )}

              <BigButton onClick={complete} loading={loading}>
                {short ? `Save · ${mk(owed)} still owed` : "Complete sale"}
              </BigButton>
            </div>
          )}
        </aside>
      </div>

      {/* Everything recorded today: settle a person when they leave */}
      <TodaySales refreshKey={saleKey} />
    </div>
  );
}

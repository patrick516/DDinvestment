import { useEffect, useRef, useState } from "react";
import {
  useLocation,
  useOutletContext,
  useSearchParams,
} from "react-router-dom";
import {
  Banknote,
  ChevronDown,
  Minus,
  Plus,
  ShoppingCart,
  Trash2,
} from "lucide-react";
import { api } from "@/lib/api";
import { unitCost } from "@/lib/format";
import type {
  KnownPerson,
  LayoutContext,
  Product,
} from "@/types";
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

// The last 9 digits of a phone, so "0991..." matches "265991..."
const last9 = (s: string) => s.replace(/\D/g, "").slice(-9);

// "265991234567" shown as "0991 234 567" — the number is the identity
const pretty = (raw: string) => {
  const d = raw.replace(/\D/g, "");
  const local = d.startsWith("265") ? "0" + d.slice(3) : d;
  return local.replace(/^(\d{4})(\d{3})(\d{3})$/, "$1 $2 $3");
};

const emptyBuyer = { name: "", phone: "" };
// A chip's person: their name only when one happens to be known
const personName = (k: { firstName: string; lastName: string }) =>
  [k.firstName, k.lastName].filter(Boolean).join(" ");

// One screen for every sale. Recording is only writing down what was
// taken and to whom — no money questions here. Cash is the default for
// walk-ins; for drinkers the phone number is the identity (tap their
// number, it stays selected; the name is optional decoration). Money is
// entered whenever it actually comes, from the list below or the Owed
// page: whatever is not paid stays a debt.
export default function Sell() {
  const { user } = useOutletContext<LayoutContext>();
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const [products, setProducts] = useState<Product[] | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const [error, setError] = useState("");
  // The last recorded sale: its total, and who it was recorded for
  // (null = a cash sale)
  const [doneTotal, setDoneTotal] = useState<number | null>(null);
  const [doneName, setDoneName] = useState<string | null>(null);
  // "Recording for": cash (the default) or one person's tab
  const [who, setWho] = useState<"cash" | "person">("cash");
  // The selected person: number first, name only if it was written down
  const [buyer, setBuyer] = useState({ ...emptyBuyer });
  // True while the "New person" fields are open under the chips
  const [addingNew, setAddingNew] = useState(false);
  // Everyone who ever had a tab: one tap selects them again
  const [known, setKnown] = useState<KnownPerson[] | null>(null);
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

  // The name chips: everyone who ever had a tab, most recent first
  const loadKnown = () =>
    api<{ known: KnownPerson[] }>("/credit-sales")
      .then((r) => setKnown(r.known ?? []))
      .catch(() => setKnown((k) => k ?? []));

  useEffect(() => {
    load();
    loadKnown();
  }, []);

  // Pick who this sale is recorded for
  const pickCash = () => {
    setWho("cash");
    setBuyer({ ...emptyBuyer });
    setAddingNew(false);
    setError("");
  };
  const pickPerson = (k: KnownPerson) => {
    setWho("person");
    setAddingNew(false);
    setBuyer({ name: personName(k), phone: k.phone });
    setError("");
  };
  const pickNew = () => {
    setWho("person");
    setAddingNew(true);
    setBuyer({ ...emptyBuyer });
    setError("");
  };

  // Add one piece of an item to the basket, in the unit it sells in
  const add = (p: Product) => {
    setDoneTotal(null);
    setDoneName(null);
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

  const complete = async () => {
    setError("");
    // A person's tab is found by their number — it is required. The name
    // is optional; payments and WhatsApp fall back to the phone.
    if (who === "person" && last9(buyer.phone).length < 7) {
      setError("Enter their phone number");
      return;
    }
    setLoading(true);
    try {
      // Writing it down only: no money is asked for here. A person's
      // sale lands as an open debt by itself; cash is simply paid.
      await api("/sales", {
        method: "POST",
        body: JSON.stringify({
          items: lines.map((l) => ({
            productId: l.product._id,
            quantity: l.qty,
            unit: l.unit,
          })),
          ...(who === "person"
            ? { buyer: { firstName: buyer.name.trim(), phone: buyer.phone } }
            : {}),
        }),
      });
      setDoneTotal(total);
      setDoneName(
        who === "person" ? buyer.name.trim() || pretty(buyer.phone) : null,
      );
      setLines([]);
      // The person stays selected for their next round; a fresh number
      // joins the chips straight away
      if (who === "person") {
        setAddingNew(false);
        loadKnown();
      }
      setSaleKey((k) => k + 1);
      // Back to the top: the confirmation waits there
      window.scrollTo({ top: 0, behavior: "smooth" });
      // Stock changed, so get the fresh numbers
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  // The selected person's tab is fully settled: back to the cash default
  const onSettled = (phone: string) => {
    if (who === "person" && last9(buyer.phone) === last9(phone)) pickCash();
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold">Sell</h1>
        <p className="text-sm text-muted-foreground">
          Tap what they take, then Record. Walk-ins record as cash. For
          drinkers tap their number up top — the number is what matters,
          the name is optional. Money is entered whenever it comes, from
          the list below or Owed.
        </p>
      </div>

      {/* Who this sale is written down for. Cash is the default; a
          drinker's number stays selected for their whole session */}
      <div className="glass space-y-2 p-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Recording for
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={pickCash}
            className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold transition active:scale-95 ${
              who === "cash"
                ? "bg-primary text-primary-foreground shadow-md shadow-primary/30"
                : "bg-secondary text-secondary-foreground"
            }`}
          >
            <Banknote size={15} /> Cash sale
          </button>
          {known?.map((k) => {
            const active =
              who === "person" &&
              !addingNew &&
              last9(buyer.phone) === last9(k.phone);
            const label = personName(k);
            return (
              <button
                key={k.phone}
                type="button"
                onClick={() => pickPerson(k)}
                className={`rounded-full px-3 py-1.5 text-sm font-semibold transition active:scale-95 ${
                  active
                    ? "bg-primary text-primary-foreground shadow-md shadow-primary/30"
                    : "bg-secondary text-secondary-foreground"
                }`}
              >
                {pretty(k.phone)}
                {label && (
                  <span className="font-normal opacity-70"> · {label}</span>
                )}
              </button>
            );
          })}
          <button
            type="button"
            onClick={pickNew}
            className={`flex items-center gap-1 rounded-full px-3 py-1.5 text-sm font-semibold transition active:scale-95 ${
              who === "person" && addingNew
                ? "bg-primary text-primary-foreground shadow-md shadow-primary/30"
                : "bg-secondary text-secondary-foreground"
            }`}
          >
            <Plus size={15} /> New
          </button>
        </div>
      </div>

      {/* Typing a number in for the first time. Phone first and required,
          one optional name field — never a name for every walk-in */}
      {who === "person" && addingNew && (
        <div className="glass space-y-2 p-4">
          <p className="text-sm font-semibold">New number</p>
          <Field
            label="Phone"
            type="tel"
            inputMode="tel"
            value={buyer.phone}
            onChange={(e) => setBuyer({ ...buyer, phone: e.target.value })}
            placeholder="e.g. 0991 234 567"
            autoComplete="off"
            autoFocus
          />
          <Field
            label="Name (optional)"
            value={buyer.name}
            onChange={(e) => setBuyer({ ...buyer, name: e.target.value })}
            placeholder="Only if you know it"
            autoComplete="off"
          />
        </div>
      )}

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
      {doneTotal !== null && (
        <p className="rounded-xl bg-emerald-100 p-3 font-medium text-emerald-800">
          {doneName
            ? `Recorded for ${doneName} · ${mk(doneTotal)}`
            : `Recorded · ${mk(doneTotal)} cash`}
        </p>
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

          {/* Total and the Record button */}
          {lines.length > 0 && (
            <div className="glass space-y-3 p-4">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Total</span>
                <span className="text-2xl font-bold">{mk(total)}</span>
              </div>

              {user?.role === "owner" && (
                <p className="text-right text-sm text-muted-foreground">
                  Profit on this sale: {mk(profit)}
                </p>
              )}

              {/* Writing it down: no money is asked for here. Whatever
                  is not paid later stays on that person's debt */}
              <BigButton onClick={complete} loading={loading}>
                {who === "person"
                  ? `Record for ${buyer.name.trim() || (buyer.phone ? pretty(buyer.phone) : "new number")} · ${mk(total)}`
                  : `Record sale · ${mk(total)}`}
              </BigButton>
            </div>
          )}
        </aside>
      </div>

      {/* Everything recorded today: settle a person when they leave */}
      <TodaySales refreshKey={saleKey} onSettled={onSettled} />
    </div>
  );
}

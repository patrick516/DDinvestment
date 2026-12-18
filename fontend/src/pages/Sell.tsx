import { useEffect, useRef, useState } from "react";
import {
  useLocation,
  useOutletContext,
  useSearchParams,
} from "react-router-dom";
import { Banknote, Minus, Plus, Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import { prettyPhone, unitCost } from "@/lib/format";
import type {
  KnownPerson,
  LayoutContext,
  Product,
} from "@/types";
import BigButton from "@/components/BigButton";
import Field from "@/components/Field";
import Modal from "@/components/Modal";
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

const emptyBuyer = { name: "", phone: "" };
// A chip's person: their name only when one happens to be known
const personName = (k: { firstName: string; lastName: string }) =>
  [k.firstName, k.lastName].filter(Boolean).join(" ");

// One screen for every sale. Picking items, typing a number and paying
// each open as dialogs — the page itself never scrolls sideways into
// another view. Recording is only writing down what was taken and to
// whom: no money questions here. Cash is the default for walk-ins; for
// drinkers the phone number is the identity. Money is entered whenever
// it actually comes, from the list below or the Owed page.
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
  // True while the "New number" dialog is open
  const [addingNew, setAddingNew] = useState(false);
  // True while the item picker dialog is open
  const [pickerOpen, setPickerOpen] = useState(false);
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

  // The "New number" dialog: keep what was typed when it is closed for
  // editing; a Cancel with nothing typed goes back to the cash default
  const closeNew = () => {
    setAddingNew(false);
    if (!last9(buyer.phone)) pickCash();
    else setError("");
  };
  const useNew = () => {
    if (last9(buyer.phone).length < 7) return;
    setAddingNew(false);
    setWho("person");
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
        who === "person" ? buyer.name.trim() || prettyPhone(buyer.phone) : null,
      );
      setLines([]);
      // Back to the page: the confirmation banner waits there
      setPickerOpen(false);
      // The person stays selected for their next round; a fresh number
      // joins the chips straight away
      if (who === "person") {
        setAddingNew(false);
        loadKnown();
      }
      setSaleKey((k) => k + 1);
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

  // A typed number that is not in the chips yet still shows as selected
  const typedUnknown =
    who === "person" &&
    !addingNew &&
    !!buyer.phone &&
    !known?.some((k) => last9(k.phone) === last9(buyer.phone));

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold">Sell</h1>
        <p className="text-sm text-muted-foreground">
          Tap Add items, pick what they take, then Record. Walk-ins record
          as cash. For drinkers tap their number up top — the number is
          what matters, the name is optional. Money is entered whenever
          it comes, from the list below or Owed.
        </p>
      </div>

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
                {prettyPhone(k.phone)}
                {label && (
                  <span className="font-normal opacity-70"> · {label}</span>
                )}
              </button>
            );
          })}
          {typedUnknown && (
            <button
              type="button"
              onClick={() => setAddingNew(true)}
              className="rounded-full bg-primary px-3 py-1.5 text-sm font-semibold text-primary-foreground shadow-md shadow-primary/30 transition active:scale-95"
            >
              {prettyPhone(buyer.phone)}
            </button>
          )}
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

      {/* Typing a number for the first time. Phone first and required,
          one optional name field — never a name for every walk-in */}
      <Modal
        open={addingNew}
        onClose={closeNew}
        title="New number"
        footer={
          <div className="grid grid-cols-2 gap-2">
            <BigButton variant="soft" onClick={closeNew}>
              Cancel
            </BigButton>
            <BigButton onClick={useNew} disabled={last9(buyer.phone).length < 7}>
              Use this number
            </BigButton>
          </div>
        }
      >
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">
            The number is what matters — the name is only there if you
            know it.
          </p>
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
      </Modal>

      {/* The basket: a card on the page, with the picker opening over it */}
      <div className="space-y-3">
        <div className="flex items-baseline justify-between">
          <h2 className="text-lg font-bold">
            Basket{" "}
            {lines.length > 0 && (
              <span className="text-muted-foreground">
                ({bottles} pcs{shots > 0 && ` · ${shots} shots`})
              </span>
            )}
          </h2>
          <button
            type="button"
            onClick={() => {
              setError("");
              setPickerOpen(true);
            }}
            className="flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1.5 text-sm font-semibold transition active:scale-95"
          >
            <Plus size={15} /> Add items
          </button>
        </div>

        {lines.length === 0 && (
          <button
            type="button"
            onClick={() => {
              setError("");
              setPickerOpen(true);
            }}
            className="flex w-full flex-col items-center gap-2 rounded-3xl border-2 border-dashed border-primary/40 bg-white/60 px-6 py-10 text-center transition active:scale-95"
          >
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-md shadow-primary/30">
              <Plus size={26} />
            </span>
            <span className="font-semibold">Add items</span>
            <span className="text-sm text-muted-foreground">
              Search or browse — tap to fill the basket. Nothing on this
              page scrolls away.
            </span>
          </button>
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
                ? `Record for ${buyer.name.trim() || (buyer.phone ? prettyPhone(buyer.phone) : "new number")} · ${mk(total)}`
                : `Record sale · ${mk(total)}`}
            </BigButton>
          </div>
        )}
      </div>

      {/* The item picker: a dialog over the page, so nothing on the
          page itself has to scroll to reach the products */}
      <Modal
        open={pickerOpen}
        onClose={() => {
          setPickerOpen(false);
          setError("");
        }}
        title="Add items"
        footer={
          <div className="space-y-2">
            {error && (
              <p className="text-sm text-destructive">{error}</p>
            )}
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm text-muted-foreground">
                {pieces > 0
                  ? `${pieces} ${pieces === 1 ? "piece" : "pieces"} · ${mk(total)}`
                  : "Nothing added yet"}
              </span>
              <div className="flex gap-2">
                <div className="w-28">
                  <BigButton
                    variant="soft"
                    onClick={() => {
                      setPickerOpen(false);
                      setError("");
                    }}
                  >
                    Done
                  </BigButton>
                </div>
                {lines.length > 0 && (
                  <div className="min-w-[11rem] flex-1">
                    <BigButton onClick={complete} loading={loading}>
                      Record · {mk(total)}
                    </BigButton>
                  </div>
                )}
              </div>
            </div>
          </div>
        }
      >
        {products ? (
          <ProductSelect
            products={products}
            onPick={add}
            gridClass="sm:grid-cols-2"
          />
        ) : (
          <p className="py-8 text-center text-sm text-muted-foreground">
            Loading the shelf...
          </p>
        )}
      </Modal>

      {/* Everything recorded today: settle a person when they leave */}
      <TodaySales refreshKey={saleKey} onSettled={onSettled} />
    </div>
  );
}

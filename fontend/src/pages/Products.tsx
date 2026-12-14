import { useEffect, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { Pencil, Plus, ScanBarcode, Search, Trash2, Wine } from "lucide-react";
import { api, imageUrl } from "@/lib/api";
import { crateText, unitCost } from "@/lib/format";
import type { LayoutContext, Product } from "@/types";
import BarcodeScanner from "@/components/BarcodeScanner";
import ProductForm from "@/components/ProductForm";

// The open form: editing an item, or adding one (maybe with a scanned barcode)
type FormState = { product?: Product; barcode?: string } | null;

export default function Products() {
  // The layout knows who is logged in. Only the owner sees costs and can edit
  const { user, lowStockThreshold } = useOutletContext<LayoutContext>();
  const isOwner = user?.role === "owner";

  // null = still loading
  const [products, setProducts] = useState<Product[] | null>(null);
  const [q, setQ] = useState("");
  const [form, setForm] = useState<FormState>(null);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState("");
  // The drink waiting in the delete confirmation sheet
  const [confirm, setConfirm] = useState<Product | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  // Get the whole item list from the backend
  const load = () =>
    api<{ data: Product[] }>("/products")
      .then((r) => setProducts(r.data))
      .catch((err) =>
        setError(err instanceof Error ? err.message : "Something went wrong"),
      );

  useEffect(() => {
    load();
  }, []);

  // A barcode was scanned or typed
  const onScan = async (code: string) => {
    setScanning(false);
    try {
      // Known item: show only that item in the list
      const r = await api<{ data: Product }>(
        `/products/barcode/${encodeURIComponent(code)}`,
      );
      setQ(r.data.name);
    } catch {
      // Not linked to any item yet: open the add form with the barcode filled in
      if (isOwner) setForm({ barcode: code });
    }
  };

  // Search by name, size or category
  const shown = (products ?? []).filter((p) =>
    `${p.name} ${p.size} ${p.category}`.toLowerCase().includes(q.toLowerCase()),
  );
  // Category names already used, for the suggestions in the form
  const categories = [...new Set((products ?? []).map((p) => p.category))];

  // Take the wrongly added drink off the system, then refresh the list
  const doDelete = async () => {
    if (!confirm) return;
    setDeleting(true);
    setDeleteError("");
    try {
      await api(`/products/${confirm._id}`, { method: "DELETE" });
      setConfirm(null);
      load();
    } catch (err) {
      setDeleteError(
        err instanceof Error ? err.message : "Something went wrong",
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Products</h1>
          <p className="text-sm text-muted-foreground">
            {products ? `${products.length} items` : "Loading..."}
          </p>
        </div>
        {isOwner && (
          <button
            onClick={() => setForm({})}
            className="flex h-12 items-center gap-2 rounded-2xl bg-primary px-5 font-semibold text-primary-foreground shadow-md shadow-primary/30 transition active:scale-95"
          >
            <Plus size={20} /> Add item
          </button>
        )}
      </div>

      {/* Search box and the optional scan button */}
      <div className="flex gap-2">
        <label className="glass flex h-14 flex-1 items-center gap-3 px-4 !rounded-2xl">
          <Search size={20} className="text-muted-foreground" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search by name or category"
            className="w-full bg-transparent outline-none"
          />
        </label>
        <button
          onClick={() => setScanning(true)}
          aria-label="Scan barcode"
          className="glass flex h-14 w-14 shrink-0 items-center justify-center !rounded-2xl"
        >
          <ScanBarcode size={24} />
        </button>
      </div>

      {error && (
        <p className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">
          {error}
        </p>
      )}

      {products && shown.length === 0 && (
        <div className="glass p-6 text-center text-muted-foreground">
          {products.length === 0
            ? "No items yet. Tap Add item to add your first one."
            : "No item matches your search."}
        </div>
      )}

      <div className="grid gap-3  md:grid-cols-2 xl:grid-cols-3">
        {shown.map((p) => {
          const low = p.currentStock <= lowStockThreshold;
          return (
            <article key={p._id} className="glass flex items-center gap-4 p-4">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-secondary">
                {p.image ? (
                  <img
                    src={imageUrl(p.image)}
                    alt={p.name}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <Wine className="text-muted-foreground" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate font-bold">
                  {p.name} {p.size}
                </p>
                <p className="text-sm text-muted-foreground">
                  {p.category} · MK {p.sellingPrice.toLocaleString()}
                </p>
                {/* Red when the stock is low */}
                <p
                  className={`text-sm font-medium ${low ? "text-destructive" : ""}`}
                >
                  {crateText(p.currentStock)}
                </p>
                {isOwner && (
                  <p className="text-xs text-muted-foreground">
                    Profit per piece: MK{" "}
                    {Math.round(
                      p.sellingPrice - unitCost(p),
                    ).toLocaleString()}
                  </p>
                )}
              </div>
              {isOwner && (
                <div className="flex shrink-0 gap-1">
                  <button
                    onClick={() => setForm({ product: p })}
                    aria-label="Edit"
                    className="flex h-10 w-10 items-center justify-center rounded-xl hover:bg-accent"
                  >
                    <Pencil size={18} />
                  </button>
                  <button
                    onClick={() => {
                      setDeleteError("");
                      setConfirm(p);
                    }}
                    aria-label="Delete"
                    className="flex h-10 w-10 items-center justify-center rounded-xl text-destructive hover:bg-destructive/10"
                  >
                    <Trash2 size={18} />
                  </button>
                </div>
              )}
            </article>
          );
        })}
      </div>

      {scanning && (
        <BarcodeScanner onClose={() => setScanning(false)} onScan={onScan} />
      )}
      {form && (
        <ProductForm
          product={form.product}
          initialBarcode={form.barcode}
          categories={categories}
          onClose={() => setForm(null)}
          onSaved={() => {
            setForm(null);
            load();
          }}
        />
      )}

      {/* Delete confirmation: slides up from the bottom on a phone,
          centres itself on a bigger screen */}
      {confirm && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-3 sm:items-center"
          onClick={() => {
            if (!deleting) setConfirm(null);
          }}
        >
          <div
            role="dialog"
            aria-label={`Delete ${confirm.name}`}
            className="glass w-full max-w-md space-y-4 !bg-white/95 p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-destructive/10 text-destructive">
                <Trash2 size={22} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-lg font-bold">
                  Delete {confirm.name} {confirm.size}?
                </p>
                <p className="text-sm text-muted-foreground">
                  Added by mistake? Take it off the system.
                </p>
              </div>
            </div>

            <ul className="space-y-2 text-sm text-muted-foreground">
              <li>It disappears from your lists, search and the scanner.</li>
              <li>
                Sales and deliveries already recorded stay in your reports.
              </li>
              {confirm.currentStock > 0 && (
                <li className="font-medium text-destructive">
                  The {crateText(confirm.currentStock)} on the shelf will stop
                  counting as stock.
                </li>
              )}
            </ul>

            {deleteError && (
              <p className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">
                {deleteError}
              </p>
            )}

            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setConfirm(null)}
                disabled={deleting}
                className="h-12 flex-1 rounded-2xl border border-border bg-white/70 font-semibold transition active:scale-95 disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={doDelete}
                disabled={deleting}
                className="h-12 flex-1 rounded-2xl bg-destructive font-semibold text-white transition active:scale-95 disabled:opacity-60"
              >
                {deleting ? "Deleting..." : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

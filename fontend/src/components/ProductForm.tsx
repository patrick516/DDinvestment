import { useState, type ChangeEvent, type FormEvent } from "react";
import { Camera, ScanBarcode, X } from "lucide-react";
import { api, imageUrl } from "@/lib/api";
import { shrinkImage } from "@/lib/image";
import type { Product } from "@/types";
import BarcodeScanner from "@/components/BarcodeScanner";
import BigButton from "@/components/BigButton";
import Field from "@/components/Field";

type Props = {
  // Given = editing this item. Missing = adding a new one
  product?: Product;
  // A barcode that was just scanned, to fill in for a new item
  initialBarcode?: string;
  // Category names already used, offered as suggestions
  categories: string[];
  onSaved: () => void;
  onClose: () => void;
};

export default function ProductForm({
  product,
  initialBarcode,
  categories,
  onSaved,
  onClose,
}: Props) {
  // All the typed values live in one object, as text
  const [form, setForm] = useState({
    name: product?.name ?? "",
    size: product?.size ?? "",
    category: product?.category ?? "",
    barcode: product?.barcode ?? initialBarcode ?? "",
    bottlesPerCrate: String(product?.bottlesPerCrate ?? 1),
    costPrice: product ? String(product.costPrice) : "",
    sellingPrice: product ? String(product.sellingPrice) : "",
    lowStockLevel: String(product?.lowStockLevel ?? 10),
  });
  const [photo, setPhoto] = useState<File | null>(null);
  // The picture shown in the photo box: the existing photo, or the one just picked
  const [preview, setPreview] = useState(imageUrl(product?.image));
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  // Update one field without touching the others
  const set = (key: keyof typeof form) => (e: ChangeEvent<HTMLInputElement>) =>
    setForm({ ...form, [key]: e.target.value });

  // She picked a photo from the camera or the gallery
  const pickPhoto = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhoto(file);
    setPreview(URL.createObjectURL(file));
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      // FormData can carry the photo together with the text values
      const body = new FormData();
      Object.entries(form).forEach(([key, value]) =>
        body.append(key, value.trim()),
      );
      if (photo) body.append("image", await shrinkImage(photo));
      await api(product ? `/products/${product._id}` : "/products", {
        method: product ? "PUT" : "POST",
        body,
      });
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-40 overflow-y-auto bg-black/60 p-3">
      <form
        onSubmit={submit}
        className="glass mx-auto my-4 w-full max-w-md space-y-4 !bg-white/95 p-5"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold">
            {product ? "Edit item" : "Add item"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-10 w-10 items-center justify-center rounded-xl hover:bg-accent"
          >
            <X size={20} />
          </button>
        </div>

        {/* Photo box: tap to take a photo or pick one from the gallery */}
        <label className="flex h-36 cursor-pointer items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed border-input bg-white/60 text-muted-foreground">
          {preview ? (
            <img src={preview} alt="" className="h-full w-full object-cover" />
          ) : (
            <span className="flex flex-col items-center gap-1">
              <Camera size={28} />
              <span className="text-sm">Add a photo</span>
            </span>
          )}
          <input
            type="file"
            accept="image/*"
            onChange={pickPhoto}
            className="hidden"
          />
        </label>

        <Field
          label="Name"
          value={form.name}
          onChange={set("name")}
          required
          placeholder="e.g. Carlsberg Green"
        />
        <Field
          label="Size (optional)"
          value={form.size}
          onChange={set("size")}
          placeholder="e.g. 375ml"
        />
        <Field
          label="Category"
          value={form.category}
          onChange={set("category")}
          required
          list="categories"
          placeholder="e.g. Beer, Soft drink, Snacks"
        />
        <datalist id="categories">
          {categories.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>

        {/* Barcode is optional: type it, or tap the scan button */}
        <div className="flex items-end gap-2">
          <div className="flex-1">
            <Field
              label="Barcode (optional)"
              value={form.barcode}
              onChange={set("barcode")}
              inputMode="numeric"
            />
          </div>
          <button
            type="button"
            onClick={() => setScanning(true)}
            aria-label="Scan barcode"
            className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-primary text-primary-foreground"
          >
            <ScanBarcode size={24} />
          </button>
        </div>

        <Field
          label="Pieces in one crate or pack (1 if none)"
          type="number"
          inputMode="numeric"
          min={1}
          value={form.bottlesPerCrate}
          onChange={set("bottlesPerCrate")}
          required
        />
        <div className="grid grid-cols-2 gap-3">
          <Field
            label="Cost price (MK)"
            type="number"
            inputMode="decimal"
            min={0}
            step="any"
            value={form.costPrice}
            onChange={set("costPrice")}
            required
          />
          <Field
            label="Selling price (MK)"
            type="number"
            inputMode="decimal"
            min={0}
            step="any"
            value={form.sellingPrice}
            onChange={set("sellingPrice")}
            required
          />
        </div>
        <Field
          label="Warn me when stock falls to (pieces)"
          type="number"
          inputMode="numeric"
          min={0}
          value={form.lowStockLevel}
          onChange={set("lowStockLevel")}
          required
        />

        {error && (
          <p className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">
            {error}
          </p>
        )}
        <BigButton type="submit" loading={loading}>
          {product ? "Save changes" : "Add item"}
        </BigButton>
      </form>

      {/* The scanner opens on top of the form and fills in the barcode */}
      {scanning && (
        <BarcodeScanner
          onClose={() => setScanning(false)}
          onScan={(code) => {
            setForm({ ...form, barcode: code });
            setScanning(false);
          }}
        />
      )}
    </div>
  );
}

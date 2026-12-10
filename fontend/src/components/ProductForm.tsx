import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { Camera, ImagePlus, ScanBarcode, X } from "lucide-react";
import { api, imageUrl } from "@/lib/api";
import { uploadImage } from "@/lib/upload";
import type { Product } from "@/types";
import BarcodeScanner from "@/components/BarcodeScanner";
import CameraCapture from "@/components/CameraCapture";
import ScanCounter from "@/components/ScanCounter";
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
    costPrice: product ? String(product.costPrice) : "",
    sellingPrice: product ? String(product.sellingPrice) : "",
    // Selling by the shot: the shot price is an ordinary field like the rest
    sellByShots: product?.sellByShots ?? false,
    shotsPerBottle: String(product?.shotsPerBottle ?? 24),
    shotPrice: product ? String(product.shotPrice ?? "") : "",
  });
  const [photo, setPhoto] = useState<File | null>(null);
  // Opening stock, only used when creating a new item
  const [quantity, setQuantity] = useState("");
  // Units counted by the optional scanner (never overwrites quantity on Done)
  const [scanned, setScanned] = useState(0);
  // The picture shown in the photo box: the existing photo, or the one just picked
  const [preview, setPreview] = useState(imageUrl(product?.image));
  const [scanning, setScanning] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  // Free the old preview blob when the photo changes or the form closes
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  // Update one field without touching the others. The shots switch is the
  // only checkbox, so it reads its value from checked instead of value.
  const set =
    (key: keyof typeof form) => (e: ChangeEvent<HTMLInputElement>) =>
      setForm({
        ...form,
        [key]:
          typeof form[key] === "boolean" ? e.target.checked : e.target.value,
      } as typeof form);

  // The maths for the live "shots earn more" line, worked out as she types
  const shotsPerBottle = Number(form.shotsPerBottle) || 0;
  const shotPrice = Number(form.shotPrice) || 0;
  const bottlePrice = Number(form.sellingPrice) || 0;
  const costPrice = Number(form.costPrice) || 0;
  const shotsPerBottleValue = shotsPerBottle * shotPrice;
  const shotDifference = shotsPerBottleValue - bottlePrice;

  // Show a freshly picked photo (from the camera overlay or the gallery)
  const showPhoto = (file: File) => {
    setPhoto(file);
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    setPreview(url);
  };

  const pickPhoto = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    showPhoto(file);
    // Clear the field, so choosing the same photo again still works
    e.target.value = "";
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      // The typed values, with extra spaces removed
      const body: Record<string, string | number | boolean> = {};
      Object.entries(form).forEach(([key, value]) => {
        body[key] = typeof value === "string" ? value.trim() : value;
      });
      // Empty shot fields fall back to the sensible defaults
      if (!body.shotsPerBottle) body.shotsPerBottle = "24";
      if (body.shotPrice === "") body.shotPrice = "0";
      // New items start with the opening quantity as their stock
      if (!product) body.quantity = quantity.trim();
      // The photo goes straight to Cloudinary, and we only keep its address
      if (photo) body.image = await uploadImage(photo);
      await api(product ? `/products/${product._id}` : "/products", {
        method: product ? "PUT" : "POST",
        body: JSON.stringify(body),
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

        {/* Photo: a preview, and two ways to add one */}
        <div className="space-y-2">
          <div className="flex h-36 items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed border-input bg-white/60 text-muted-foreground">
            {preview ? (
              <img
                src={preview}
                alt=""
                className="h-full w-full object-cover"
              />
            ) : (
              <span className="flex flex-col items-center gap-1">
                <Camera size={28} />
                <span className="text-sm">No photo yet</span>
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2">
            {/* Opens the camera inside the app, so the form never closes */}
            <button
              type="button"
              onClick={() => setCameraOpen(true)}
              className="flex h-12 cursor-pointer items-center justify-center gap-2 rounded-2xl bg-primary font-semibold text-primary-foreground shadow-md shadow-primary/30 transition active:scale-95"
            >
              <Camera size={20} /> Take photo
            </button>
            {/* No capture here, so the phone opens its gallery */}
            <label className="flex h-12 cursor-pointer items-center justify-center gap-2 rounded-2xl border border-input bg-white/70 font-semibold transition active:scale-95">
              <ImagePlus size={20} /> From gallery
              <input
                type="file"
                accept="image/*"
                onChange={pickPhoto}
                className="hidden"
              />
            </label>
          </div>
        </div>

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

        {/* Selling by the shot: an ordinary switch with two ordinary fields */}
        <label className="flex cursor-pointer items-center justify-between rounded-2xl border border-input bg-white/70 px-4 py-3">
          <span className="text-sm font-medium">Sell by shots</span>
          <input
            type="checkbox"
            checked={form.sellByShots}
            onChange={set("sellByShots")}
            className="h-5 w-5 accent-primary"
          />
        </label>
        {form.sellByShots && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <Field
                label="Shots per bottle"
                type="number"
                inputMode="numeric"
                min={1}
                value={form.shotsPerBottle}
                onChange={set("shotsPerBottle")}
                required
              />
              <Field
                label="Shot price (MK)"
                type="number"
                inputMode="decimal"
                min={0}
                step="any"
                value={form.shotPrice}
                onChange={set("shotPrice")}
                required
              />
            </div>
            {/* The two lines she reads before deciding: what one shot costs,
                and whether pouring sells the bottle for more */}
            {costPrice > 0 && shotsPerBottle > 0 && (
              <p className="rounded-xl bg-secondary p-3 text-sm">
                Cost per shot: MK{" "}
                {Math.round((costPrice / shotsPerBottle) * 100) / 100}
              </p>
            )}
            {shotPrice > 0 && bottlePrice > 0 && (
              <p
                className={`rounded-xl p-3 text-sm ${
                  shotDifference > 0
                    ? "bg-emerald-100 text-emerald-800"
                    : shotDifference < 0
                      ? "bg-amber-100 text-amber-800"
                      : "bg-secondary"
                }`}
              >
                {shotDifference > 0
                  ? `Selling by shots earns MK ${shotDifference} more per bottle.`
                  : shotDifference < 0
                    ? `Selling by shots earns MK ${Math.abs(shotDifference)} less per bottle.`
                    : "Selling by shots earns the same per bottle."}
              </p>
            )}
          </>
        )}

        {/* Barcode sits near the end with the scan-count, so nothing important
            is left below while counting units. Optional, but recommended */}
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
        {!product && !form.barcode.trim() && (
          <p className="rounded-xl bg-amber-100 p-3 text-sm text-amber-800">
            Recommended: add a barcode — when selling you just scan the item
            instead of searching for it.
          </p>
        )}

        {/* Opening stock: type it, or count the units by scanning. Edit mode
            leaves stock to Stock In / Stock Take, so both stay hidden there */}
        {!product && (
          <>
            <Field
              label="Opening quantity (pcs)"
              type="number"
              inputMode="numeric"
              min={0}
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              placeholder="e.g. 40"
            />
            <ScanCounter
              barcode={form.barcode}
              target={Number(quantity) || 0}
              count={scanned}
              onCount={setScanned}
            />
            {scanned > 0 && scanned !== (Number(quantity) || 0) && (
              <p className="rounded-xl bg-secondary p-3 text-center text-sm">
                Scanned {scanned} but quantity is {Number(quantity) || 0}
              </p>
            )}
          </>
        )}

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

      {/* The in-page camera opens on top of the form and returns the photo */}
      {cameraOpen && (
        <CameraCapture
          onClose={() => setCameraOpen(false)}
          onCapture={(file) => {
            showPhoto(file);
            setCameraOpen(false);
          }}
        />
      )}
    </div>
  );
}

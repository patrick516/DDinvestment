import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ScanBarcode } from "lucide-react";
import { api } from "@/lib/api";
import { crateText } from "@/lib/format";
import type { Product } from "@/types";
import BarcodeScanner from "@/components/BarcodeScanner";
import BigButton from "@/components/BigButton";
import ProductForm from "@/components/ProductForm";
import Thumb from "@/components/Thumb";

export default function ScanAction() {
  const navigate = useNavigate();
  const [scanning, setScanning] = useState(false);
  // The item that was found, waiting for her choice
  const [found, setFound] = useState<Product | null>(null);
  // A barcode with no item yet: the add form opens with it filled in
  const [newCode, setNewCode] = useState<string | null>(null);
  const [categories, setCategories] = useState<string[]>([]);

  // Look for the item that has this barcode. null = none
  const lookup = async (code: string) => {
    try {
      const r = await api<{ data: Product }>(
        `/products/barcode/${encodeURIComponent(code)}`,
      );
      return r.data;
    } catch {
      return null;
    }
  };

  const onScan = async (code: string) => {
    setScanning(false);
    const product = await lookup(code);
    if (product) return setFound(product);
    // Unknown barcode: get the category names for the form, then open it
    api<{ data: Product[] }>("/products")
      .then((r) => setCategories([...new Set(r.data.map((p) => p.category))]))
      .catch(() => {});
    setNewCode(code);
  };

  // Close the choice window and open Sell or Stock In with this item ready
  const go = (path: string, p: Product) => {
    setFound(null);
    navigate(`${path}?product=${p._id}`);
  };

  return (
    <>
      {/* The gold scan button, floating above every screen */}
      <button
        onClick={() => setScanning(true)}
        aria-label="Scan an item"
        className="fixed bottom-24 right-4 z-30 flex h-14 items-center gap-2 rounded-full bg-primary px-5 font-semibold text-primary-foreground shadow-lg shadow-primary/40 transition active:scale-95 lg:bottom-8 lg:right-8"
      >
        <ScanBarcode size={22} />
        <span className="hidden sm:inline">Scan</span>
      </button>

      {scanning && (
        <BarcodeScanner onClose={() => setScanning(false)} onScan={onScan} />
      )}

      {/* Known item: sell it or replenish it */}
      {found && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-3 sm:items-center">
          <div className="glass w-full max-w-sm space-y-4 !bg-white/95 p-5 text-center">
            <div className="flex justify-center">
              <Thumb image={found.image} name={found.name} size={96} />
            </div>
            <div>
              <h2 className="text-xl font-bold">
                {found.name} {found.size}
              </h2>
              <p className="text-muted-foreground">
                MK {found.sellingPrice.toLocaleString()} ·{" "}
                {crateText(found.currentStock, found.bottlesPerCrate)} in stock
              </p>
            </div>
            <BigButton onClick={() => go("/sell", found)}>Sell</BigButton>
            <BigButton variant="soft" onClick={() => go("/stock-in", found)}>
              Replenish
            </BigButton>
            <button
              onClick={() => setFound(null)}
              className="py-1 text-sm text-muted-foreground"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Unknown barcode: add it as a new item. After saving, ask sell or replenish */}
      {newCode !== null && (
        <ProductForm
          initialBarcode={newCode}
          categories={categories}
          onClose={() => setNewCode(null)}
          onSaved={async () => {
            const code = newCode;
            setNewCode(null);
            const product = await lookup(code);
            if (product) setFound(product);
          }}
        />
      )}
    </>
  );
}

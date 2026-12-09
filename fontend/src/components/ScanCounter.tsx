import { useState } from "react";
import { ScanBarcode } from "lucide-react";
import BarcodeScanner from "@/components/BarcodeScanner";

type Props = {
  // The product's barcode — only this code may be counted
  barcode?: string;
  // Expected number of units (from the quantity field)
  target: number;
  // Current scanned count, owned by the parent form
  count: number;
  onCount: (n: number) => void;
};

// Optional scan-to-count: each unit's barcode adds 1 until the target.
// The panel shows the target as soon as a quantity is typed.
// Closing the scanner never changes the quantity field — only this counter
export default function ScanCounter({ barcode, target, count, onCount }: Props) {
  const [scanning, setScanning] = useState(false);
  const [wrong, setWrong] = useState(false);

  const flashWrong = () => {
    setWrong(true);
    setTimeout(() => setWrong(false), 1500);
  };

  const handleScan = (code: string) => {
    if (code !== barcode) {
      flashWrong();
      return;
    }
    const next = count + 1;
    onCount(next);
    navigator.vibrate?.(50);
    // Reached the target: stop counting
    if (next >= target) setScanning(false);
  };

  const done = target > 0 && count >= target;

  return (
    <div className="space-y-2 rounded-2xl border border-input p-3">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium">Scan to count (optional)</p>
        {count > 0 && (
          <button
            type="button"
            onClick={() => onCount(0)}
            className="text-xs text-muted-foreground underline"
          >
            Clear
          </button>
        )}
      </div>

      {/* Shows the target the moment a quantity is typed, e.g. 40 scans needed */}
      <p
        className={`text-center text-2xl font-bold ${
          done ? "text-emerald-600" : ""
        }`}
      >
        {target < 1
          ? "Enter a quantity first"
          : count === 0
            ? `${target} scans needed`
            : done
              ? `All ${target} scanned!`
              : `Scanned ${count} of ${target}`}
      </p>

      {wrong && (
        <p className="rounded-xl bg-destructive/10 p-2 text-center text-sm text-destructive">
          Wrong code
        </p>
      )}

      {barcode ? (
        <div className="grid grid-cols-[1fr_auto_auto] gap-2">
          <button
            type="button"
            onClick={() => setScanning(true)}
            disabled={target < 1}
            className="flex h-12 cursor-pointer items-center justify-center gap-2 rounded-2xl bg-primary font-semibold text-primary-foreground shadow-md shadow-primary/30 transition active:scale-95 disabled:opacity-50"
          >
            <ScanBarcode size={18} />
            {count > 0 ? "Keep scanning" : "Start scanning"}
          </button>
          <button
            type="button"
            onClick={() => onCount(Math.max(0, count - 1))}
            disabled={count < 1}
            aria-label="One less"
            className="h-12 w-12 rounded-2xl border border-input bg-white/70 text-xl font-bold transition active:scale-95 disabled:opacity-40"
          >
            −
          </button>
          <button
            type="button"
            onClick={() => onCount(count + 1)}
            aria-label="One more"
            className="h-12 w-12 rounded-2xl border border-input bg-white/70 text-xl font-bold transition active:scale-95"
          >
            +
          </button>
        </div>
      ) : (
        <p className="rounded-xl bg-secondary p-3 text-center text-sm text-muted-foreground">
          Add a barcode to enable scan counting.
        </p>
      )}

      {scanning && (
        <BarcodeScanner
          continuous
          onClose={() => setScanning(false)}
          onScan={handleScan}
        />
      )}
    </div>
  );
}

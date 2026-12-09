import { useEffect, useRef, useState } from "react";
import { Html5Qrcode } from "html5-qrcode";
import { X } from "lucide-react";
import BigButton from "@/components/BigButton";
import Field from "@/components/Field";

// The id of the box the camera picture is drawn into
const READER_ID = "barcode-reader";

type Props = {
  // Called with the barcode number. Single-shot by default; continuous
  // mode calls it once per counted unit (gap-rearm, see below)
  onScan: (code: string) => void;
  onClose: () => void;
  // true = stay open and count every unit scanned (same code on each item)
  continuous?: boolean;
};

// How long the code must be out of frame before the next unit can count.
// Stops one bottle held in front of the camera from counting many times
const REARM_MS = 600;

export default function BarcodeScanner({
  onScan,
  onClose,
  continuous = false,
}: Props) {
  const [error, setError] = useState("");
  const [typed, setTyped] = useState("");
  // Keeps the newest onScan, so the camera never has to restart
  const onScanRef = useRef(onScan);
  useEffect(() => {
    onScanRef.current = onScan;
  });

  useEffect(() => {
    let scanner: Html5Qrcode | undefined;
    let started: Promise<unknown> | undefined;
    // Single-shot: make sure one barcode is reported only once
    let handled = false;
    // Continuous: only count a unit after the code left the frame (rearm)
    let armed = true;
    let rearmTimer: ReturnType<typeof setTimeout> | undefined;
    // A short delay avoids a double start while developing
    const timer = setTimeout(() => {
      scanner = new Html5Qrcode(READER_ID);
      started = scanner
        .start(
          // The back camera of the phone
          { facingMode: "environment" },
          // 10 pictures a second, looking inside a wide, short box
          { fps: 10, qrbox: { width: 260, height: 160 } },
          (text) => {
            if (continuous) {
              // Code is in frame: hold off rearming until it leaves
              if (rearmTimer) {
                clearTimeout(rearmTimer);
                rearmTimer = undefined;
              }
              if (!armed) return;
              armed = false;
              onScanRef.current(text);
              return;
            }
            if (handled) return;
            handled = true;
            onScanRef.current(text);
          },
          // Called for every picture with no barcode in it
          () => {
            if (!continuous || armed || rearmTimer) return;
            // Code is gone: after a short gap the next unit may count
            rearmTimer = setTimeout(() => {
              armed = true;
              rearmTimer = undefined;
            }, REARM_MS);
          },
        )
        .catch(() =>
          setError(
            "The camera could not be opened. Allow camera access (it needs https), or type the number below.",
          ),
        );
    }, 200);

    // When the window closes: stop the camera and free it
    return () => {
      clearTimeout(timer);
      if (rearmTimer) clearTimeout(rearmTimer);
      started
        ?.then(() => scanner?.stop())
        .then(() => scanner?.clear())
        .catch(() => {});
    };
  }, [continuous]);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-3 sm:items-center">
      <div className="glass w-full max-w-md space-y-4 !bg-white/95 p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">
            {continuous ? "Scan to count" : "Scan barcode"}
          </h2>
          <button
            onClick={onClose}
            aria-label="Close"
            className="flex h-10 w-10 items-center justify-center rounded-xl hover:bg-accent"
          >
            <X size={20} />
          </button>
        </div>
        {/* The camera picture appears here */}
        <div
          id={READER_ID}
          className="min-h-40 overflow-hidden rounded-2xl bg-secondary"
        />
        {error && (
          <p className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">
            {error}
          </p>
        )}
        <p className="text-center text-sm text-muted-foreground">
          Cannot scan it? Type the number instead.
        </p>
        <Field
          label="Barcode number"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          inputMode="numeric"
        />
        <BigButton
          variant="soft"
          disabled={!typed.trim()}
          onClick={() => onScanRef.current(typed.trim())}
        >
          Use this number
        </BigButton>
      </div>
    </div>
  );
}

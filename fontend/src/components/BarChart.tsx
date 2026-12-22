import { useEffect, useState } from "react";

export type Bar = {
  label: string;
  value: number;
  // The words shown when you press a bar
  tip: string;
  // The bar for "now" is drawn in full gold
  highlight?: boolean;
};

// The tallest bar is this many pixels high
const HEIGHT = 108;

// A simple bar chart made of plain boxes, so it works on any phone.
// Pressing a bar shows its tip above it — a phone has no hover, so the
// tip opens on tap and closes when you tap anywhere else.
export default function BarChart({ bars }: { bars: Bar[] }) {
  const [open, setOpen] = useState<string | null>(null);
  // The biggest value decides how tall the others are. At least 1, to never divide by zero
  const max = Math.max(...bars.map((b) => b.value), 1);

  // Tapping anywhere else dismisses the tip
  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(null);
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, [open]);

  return (
    <div className="flex items-end gap-1">
      {bars.map((b) => (
        <div
          key={b.label}
          className="relative flex flex-1 flex-col items-center gap-1"
        >
          {/* The tip itself: a small card floating over the chart */}
          {open === b.label && (
            <div
              role="status"
              onClick={(e) => e.stopPropagation()}
              className="absolute bottom-full left-1/2 z-20 mb-1 w-44 -translate-x-1/2 rounded-xl bg-zinc-900 px-3 py-2 text-left text-xs leading-snug text-white shadow-lg"
            >
              {b.tip}
            </div>
          )}
          <button
            type="button"
            title={b.tip}
            aria-label={b.tip}
            onClick={(e) => {
              e.stopPropagation();
              setOpen(open === b.label ? null : b.label);
            }}
            className="flex w-full flex-col items-center gap-1"
          >
            <div className="flex items-end" style={{ height: HEIGHT }}>
              <div
                className={`w-full min-w-2 rounded-t-lg ${b.highlight ? "bg-primary" : "bg-primary/40"}`}
                // A bar with money in it is always at least 4 pixels tall, so it is visible
                style={{
                  height:
                    b.value > 0
                      ? Math.max(Math.round((b.value / max) * HEIGHT), 4)
                      : 0,
                }}
              />
            </div>
            <span className="text-[10px] text-muted-foreground">
              {b.label}
            </span>
          </button>
        </div>
      ))}
    </div>
  );
}

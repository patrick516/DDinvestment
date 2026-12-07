export type Bar = {
  label: string;
  value: number;
  // The words shown when you press and hold a bar
  tip: string;
  // The bar for "now" is drawn in full gold
  highlight?: boolean;
};

// The tallest bar is this many pixels high
const HEIGHT = 108;

// A simple bar chart made of plain boxes, so it works on any phone
export default function BarChart({ bars }: { bars: Bar[] }) {
  // The biggest value decides how tall the others are. At least 1, to never divide by zero
  const max = Math.max(...bars.map((b) => b.value), 1);
  return (
    <div className="flex items-end gap-1">
      {bars.map((b) => (
        <div
          key={b.label}
          title={b.tip}
          className="flex flex-1 flex-col items-center gap-1"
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
          <span className="text-[10px] text-muted-foreground">{b.label}</span>
        </div>
      ))}
    </div>
  );
}

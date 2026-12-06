type Tone = "plain" | "good" | "bad" | "gold";

// The colours of each kind of card
const tones: Record<Tone, string> = {
  plain: "border-white/70 bg-white/70",
  good: "border-emerald-200 bg-emerald-50",
  bad: "border-red-200 bg-red-50",
  gold: "border-amber-200 bg-amber-50",
};

type Props = { label: string; value: string; sub?: string; tone?: Tone };

// A small card with a label, a big number and an optional small line
export default function StatCard({ label, value, sub, tone = "plain" }: Props) {
  return (
    <div
      className={`rounded-3xl border p-4 shadow-lg shadow-amber-900/5 ${tones[tone]}`}
    >
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="text-2xl font-bold">{value}</p>
      {sub && <p className="mt-1 text-xs text-muted-foreground">{sub}</p>}
    </div>
  );
}

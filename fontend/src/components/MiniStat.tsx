type Tone = "plain" | "good" | "bad";

// The colours of each kind of small box
const tones: Record<Tone, string> = {
  plain: "bg-white/70",
  good: "bg-emerald-50 text-emerald-800",
  bad: "bg-red-50 text-red-700",
};

type Props = { label: string; value: string; sub?: string; tone?: Tone };

// A small box with a label and a number, used all over the dashboard
export default function MiniStat({ label, value, sub, tone = "plain" }: Props) {
  return (
    <div className={`rounded-2xl p-3 ${tones[tone]}`}>
      <p className="text-xs opacity-70">{label}</p>
      <p className="text-lg font-bold leading-tight">{value}</p>
      {sub && <p className="mt-0.5 text-xs opacity-70">{sub}</p>}
    </div>
  );
}

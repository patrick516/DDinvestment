import { useState } from "react";
import { CircleCheck, Sun } from "lucide-react";
import { api } from "@/lib/api";
import { money } from "@/lib/format";
import type { DashBrief } from "@/types";
import BigButton from "@/components/BigButton";
import MiniStat from "@/components/MiniStat";

type Props = {
  brief: DashBrief;
  // Called after saving, so the dashboard loads again
  onSaved: () => void;
};

// The morning card: yesterday's result, with a button to save it as a report
export default function MorningBrief({ brief, onSaved }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [hidden, setHidden] = useState(false);

  // Nothing happened yesterday, so there is nothing to report
  if (!brief.hasActivity && !brief.saved) return null;

  // "Sunday, 6 December"
  const label = new Date(`${brief.day}T12:00:00`).toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });

  if (brief.saved && !brief.saved.outdated) {
    return (
      <div className="flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-900">
        <CircleCheck size={20} className="shrink-0" />
        <p className="min-w-0 flex-1 text-sm font-medium">
          The report for {label} is saved.
        </p>
        <a
          href={brief.saved.url}
          target="_blank"
          rel="noreferrer"
          className="text-sm font-semibold underline"
        >
          Open
        </a>
      </div>
    );
  }

  if (hidden) return null;
  const win = brief.profit >= 0;

  const save = async () => {
    setError("");
    setBusy(true);
    try {
      await api("/reports/save-day", { method: "POST" });
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="space-y-4 rounded-3xl border border-amber-200 bg-gradient-to-br from-amber-50 to-white p-5 shadow-lg shadow-amber-900/5">
      <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
          <Sun size={22} />
        </span>
        <div>
          <h2 className="text-lg font-bold">
            {brief.closing ? "Closing the day" : "Yesterday at a glance"}
          </h2>
          <p className="text-sm text-muted-foreground">{label}, 6 AM to 6 AM</p>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <MiniStat label="Received" value={money(brief.revenue)} />
        <MiniStat label="Cost" value={money(brief.cost)} />
        <MiniStat
          label={win ? "Profit" : "Loss"}
          value={money(Math.abs(brief.profit))}
          tone={win ? "good" : "bad"}
        />
      </div>
      {brief.missingCost > 0 && (
        <p className="text-sm font-medium text-red-700">
          After {money(brief.missingCost)} of stock that went missing.
        </p>
      )}
      {error && (
        <p className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">
          {error}
        </p>
      )}
      {brief.saved && (
        <p className="rounded-xl bg-amber-100 p-3 text-sm font-medium text-amber-900">
          The numbers changed after you saved this report. Save it again to
          update the file.
        </p>
      )}
      <div className="grid grid-cols-2 gap-2">
        <BigButton loading={busy} onClick={save} className="!text-base">
          {brief.saved ? "Save again" : "Save as report"}
        </BigButton>
        <BigButton
          variant="soft"
          onClick={() => setHidden(true)}
          className="!text-base"
        >
          Not now
        </BigButton>
      </div>
    </section>
  );
}

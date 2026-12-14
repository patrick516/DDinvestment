import { useEffect, useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { api } from "@/lib/api";
import { crateText } from "@/lib/format";
import type { Product } from "@/types";
import BigButton from "@/components/BigButton";
import Field from "@/components/Field";
import Thumb from "@/components/Thumb";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

// The reasons a shelf can hold less than the system thinks
const reasons = ["Sold without record", "Broken", "Stolen", "Counted wrong"];

// Today as YYYY-MM-DD, the format input[type=date] speaks
const todayKey = () => new Date().toLocaleDateString("en-CA");
// "12 Dec" for a YYYY-MM-DD day, so the message reads naturally
const shortDay = (day: string) =>
  new Date(`${day}T12:00:00`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
  });

type Props = {
  product: Product;
  // The day the page is counting for, so a past day carries into the sheet
  initialDay?: string;
  onClose: () => void;
  onSaved: () => void;
};

export default function CountSheet({
  product,
  initialDay,
  onClose,
  onSaved,
}: Props) {
  const [quantity, setQuantity] = useState("");
  // Which day the count was actually taken. Defaults to today; a past day
  // compares against the stock the system had on THAT day, not the live one
  const [date, setDate] = useState(initialDay || todayKey());
  // What the system said on the chosen past day, null while checking
  const [pastExpected, setPastExpected] = useState<number | null>(null);
  const [checking, setChecking] = useState(false);
  // Why is the shelf short? "" = not chosen yet, "Other" = she types it herself
  const [reason, setReason] = useState("");
  const [otherDetail, setOtherDetail] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const isPast = date !== todayKey();

  // A past day's expected stock is not on screen anywhere: ask the server,
  // which rebuilds it by undoing everything that happened after that day
  useEffect(() => {
    if (!isPast) {
      setPastExpected(null);
      setChecking(false);
      return;
    }
    let cancelled = false;
    setChecking(true);
    setPastExpected(null);
    api<{ data: { expected: number } }>(
      `/stock-count/expected?productId=${product._id}&date=${date}`,
    )
      .then((r) => {
        if (!cancelled) setPastExpected(r.data.expected);
      })
      .catch(() => {
        if (!cancelled) setPastExpected(null);
      })
      .finally(() => {
        if (!cancelled) setChecking(false);
      });
    return () => {
      cancelled = true;
    };
  }, [date, isPast, product._id]);

  // Has she typed anything yet? A typed 0 is a real count: nothing left
  const typed = quantity !== "";
  // What she counted, and how far it is from what the system expected
  const counted = Number(quantity) || 0;
  // For today that is the live stock; for a past day it is the rebuilt number
  const expected = isPast ? pastExpected : product.currentStock;
  // Never score a difference against a number we do not have yet
  const known = !isPast || pastExpected !== null;
  const diff = typed && known ? counted - (expected ?? 0) : null;
  // A shortage: less on the shelf than the system expected
  const short = diff !== null && diff < 0;
  // The free text behind "Other"
  const reasonText =
    reason === "Other" ? otherDetail.trim() : reason || "";
  // She cannot save a shortage until she has said why
  const reasonReady = !short || (reason !== "" && reasonText !== "");

  // The message under the inputs, with its colour
  let result = {
    text: "Enter how many you see on the shelf.",
    color: "bg-secondary text-muted-foreground",
  };
  if (isPast && checking)
    result = {
      text: `Checking what the system said on ${shortDay(date)}...`,
      color: "bg-secondary text-muted-foreground",
    };
  if (isPast && !checking && !known)
    result = {
      text: "Could not read that day's stock. Check the date and try again.",
      color: "bg-destructive/10 text-destructive",
    };
  if (typed && known && diff === 0)
    result = {
      text: "Matches the system. Nothing missing.",
      color: "bg-emerald-100 text-emerald-800",
    };
  if (short && diff !== null)
    result = {
      text: `${-diff} pcs missing. Tell us why below.`,
      color: "bg-destructive/10 text-destructive",
    };
  if (typed && known && diff !== null && diff > 0)
    result = {
      text: `${diff} pcs more than the system expected.`,
      color: "bg-amber-100 text-amber-800",
    };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    if (!reasonReady)
      return setError("Choose why the pieces are missing");
    if (isPast && !known)
      return setError("Could not read that day's stock. Try again.");
    setLoading(true);
    try {
      await api("/stock-count", {
        method: "POST",
        body: JSON.stringify({
          productId: product._id,
          quantity: counted,
          // The day the count was taken. The server compares it against
          // the stock of that day and corrects today's shelf by the difference
          date,
          // Only a shortage carries a reason; an exact count needs none
          ...(short ? { note: reasonText } : {}),
        }),
      });
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-3 sm:items-center">
      <form
        onSubmit={submit}
        className="glass max-h-[92vh] w-full max-w-md space-y-4 overflow-y-auto !bg-white/95 p-5"
      >
        <div className="flex items-center gap-3">
          <Thumb image={product.image} name={product.name} size={64} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-lg font-bold">
              {product.name} {product.size}
            </p>
            <p className="text-sm text-muted-foreground">
              {isPast && known
                ? `On ${shortDay(date)} the system said: ${crateText(expected ?? 0)}`
                : `System says: ${crateText(product.currentStock)}`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-10 w-10 items-center justify-center rounded-xl hover:bg-accent"
          >
            <X size={20} />
          </button>
        </div>

        <Field
          label="Counted on"
          type="date"
          value={date}
          max={todayKey()}
          onChange={(e) => setDate(e.target.value)}
        />
        {isPast && (
          <p className="rounded-xl bg-amber-100 p-3 text-center text-sm font-medium text-amber-800">
            Past day: this count corrects the shelf as of {shortDay(date)}.
            Stock sold since then stays sold.
          </p>
        )}

        <Field
          label="Quantity counted (pcs)"
          type="number"
          inputMode="numeric"
          min={0}
          value={quantity}
          onChange={(e) => setQuantity(e.target.value)}
          placeholder="e.g. 12"
          autoFocus
        />

        {typed && (
          <p className="text-center font-medium">
            Counted: {crateText(counted)}
          </p>
        )}
        <p className={`rounded-xl p-3 text-center font-medium ${result.color}`}>
          {result.text}
        </p>

        {/* The reason is asked only when the shelf is short. An exact match needs none */}
        {short && (
          <div className="space-y-3 text-left">
            <span className="block text-sm font-medium text-muted-foreground">
              Why is it missing?
            </span>
            <Select value={reason} onValueChange={setReason}>
              <SelectTrigger aria-label="Why is it missing?">
                <SelectValue placeholder="Choose a reason" />
              </SelectTrigger>
              <SelectContent position="popper" align="start">
                {reasons.map((r) => (
                  <SelectItem key={r} value={r}>
                    {r}
                  </SelectItem>
                ))}
                <SelectItem value="Other">Other (I'll type it)</SelectItem>
              </SelectContent>
            </Select>
            {reason === "Other" && (
              <Field
                label="What happened?"
                value={otherDetail}
                onChange={(e) => setOtherDetail(e.target.value)}
                placeholder="e.g. fell and broke in the store room"
                autoFocus
              />
            )}
          </div>
        )}

        {error && (
          <p className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">
            {error}
          </p>
        )}
        <BigButton
          type="submit"
          loading={loading}
          disabled={!typed || !reasonReady || (isPast && !known)}
        >
          Save count
        </BigButton>
      </form>
    </div>
  );
}

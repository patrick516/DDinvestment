import { useState, type FormEvent } from "react";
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

type Props = {
  product: Product;
  onClose: () => void;
  onSaved: () => void;
};

export default function CountSheet({ product, onClose, onSaved }: Props) {
  // Pieces in one crate (1 for items not sold in crates)
  const per = product.bottlesPerCrate;
  const [crates, setCrates] = useState("");
  const [pieces, setPieces] = useState("");
  // Why is the shelf short? "" = not chosen yet, "Other" = she types it herself
  const [reason, setReason] = useState("");
  const [otherDetail, setOtherDetail] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  // Has she typed anything yet? A typed 0 is a real count: nothing left
  const typed = crates !== "" || pieces !== "";
  // What she counted, in single pieces, and how far it is from what the system expected
  const counted = (Number(crates) || 0) * per + (Number(pieces) || 0);
  const diff = counted - product.currentStock;
  // A shortage: less on the shelf than the system expects
  const short = typed && diff < 0;
  // The free text behind "Other"
  const reasonText =
    reason === "Other" ? otherDetail.trim() : reason || "";
  // She cannot save a shortage until she has said why
  const reasonReady = !short || (reason !== "" && reasonText !== "");

  // The message under the inputs, with its colour
  let result = {
    text: "Enter what you see on the shelf.",
    color: "bg-secondary text-muted-foreground",
  };
  if (typed && diff === 0)
    result = {
      text: "Matches the system. Nothing missing.",
      color: "bg-emerald-100 text-emerald-800",
    };
  if (short)
    result = {
      text: `${-diff} pcs missing. Tell us why below.`,
      color: "bg-destructive/10 text-destructive",
    };
  if (typed && diff > 0)
    result = {
      text: `${diff} pcs more than the system expected.`,
      color: "bg-amber-100 text-amber-800",
    };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    if (!reasonReady)
      return setError("Choose why the pieces are missing");
    setLoading(true);
    try {
      await api("/stock-count", {
        method: "POST",
        body: JSON.stringify({
          productId: product._id,
          crates: Number(crates) || 0,
          bottles: Number(pieces) || 0,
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
        className="glass w-full max-w-md space-y-4 !bg-white/95 p-5"
      >
        <div className="flex items-center gap-3">
          <Thumb image={product.image} name={product.name} size={64} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-lg font-bold">
              {product.name} {product.size}
            </p>
            <p className="text-sm text-muted-foreground">
              System says: {crateText(product.currentStock, per)} (
              {product.currentStock} pcs)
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

        {/* Crates are asked only for items sold in crates or packs */}
        <div className="grid grid-cols-2 gap-3">
          {per > 1 && (
            <Field
              label={`Crates (${per} each)`}
              type="number"
              inputMode="numeric"
              min={0}
              value={crates}
              onChange={(e) => setCrates(e.target.value)}
              autoFocus
            />
          )}
          <Field
            label="Loose pieces"
            type="number"
            inputMode="numeric"
            min={0}
            value={pieces}
            onChange={(e) => setPieces(e.target.value)}
            autoFocus={per <= 1}
          />
        </div>

        {typed && (
          <p className="text-center font-medium">
            Counted: {crateText(counted, per)} ({counted} pcs)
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
          disabled={!typed || !reasonReady}
        >
          Save count
        </BigButton>
      </form>
    </div>
  );
}

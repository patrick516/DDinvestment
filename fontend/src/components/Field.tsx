import type { InputHTMLAttributes } from "react";

// A normal input's options, plus a label shown above it
type Props = InputHTMLAttributes<HTMLInputElement> & { label: string };

export default function Field({ label, ...rest }: Props) {
  return (
    <label className="block text-left">
      <span className="mb-1 block text-sm font-medium text-muted-foreground">
        {label}
      </span>
      <input
        {...rest}
        // Tall, rounded field with a gold glow when selected
        className="h-14 w-full rounded-2xl border border-input bg-white/80 px-4 outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/20"
      />
    </label>
  );
}

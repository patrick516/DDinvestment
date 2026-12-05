import type { ButtonHTMLAttributes } from "react";

// A normal button's options, plus "loading" and a color choice
type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  loading?: boolean;
  variant?: "gold" | "soft";
};

export default function BigButton({
  loading,
  variant = "gold",
  className = "",
  children,
  disabled,
  ...rest
}: Props) {
  // gold = main action, soft = secondary action
  const colors =
    variant === "gold"
      ? "bg-primary text-primary-foreground shadow-md shadow-primary/30"
      : "border border-border bg-white/70 text-foreground";
  return (
    <button
      {...rest}
      // Cannot be tapped again while saving
      disabled={disabled || loading}
      className={`h-14 w-full rounded-2xl text-lg font-semibold transition active:scale-95 disabled:opacity-60 ${colors} ${className}`}
    >
      {loading ? "Please wait..." : children}
    </button>
  );
}

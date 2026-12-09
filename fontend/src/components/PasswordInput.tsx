import { useId, useState, type InputHTMLAttributes } from "react";
import { Eye, EyeOff } from "lucide-react";

// A normal input's options, plus a label shown above it
type Props = InputHTMLAttributes<HTMLInputElement> & { label: string };

// A password field with an eye button to show or hide what was typed
export default function PasswordInput({ label, ...rest }: Props) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  return (
    <label className="block text-left">
      <span className="mb-1 block text-sm font-medium text-muted-foreground">
        {label}
      </span>
      <div className="relative">
        <input
          {...rest}
          id={id}
          type={visible ? "text" : "password"}
          className="h-14 w-full rounded-2xl border border-input bg-white/80 px-4 pr-12 outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/20"
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? "Hide password" : "Show password"}
          className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-r-2xl text-muted-foreground transition hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
        >
          {visible ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </div>
    </label>
  );
}

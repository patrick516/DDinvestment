import { useEffect, useId, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { Eye, EyeOff } from "lucide-react";
import Logo from "@/components/Logo";
import { api, setToken } from "@/lib/api";
import BigButton from "@/components/BigButton";

const inputClass =
  "h-11 w-full rounded-xl border border-input bg-white/80 px-3.5 text-base " +
  "text-foreground placeholder:text-muted-foreground/60 outline-none transition " +
  "focus:border-primary focus:ring-2 focus:ring-primary/30";

type InputProps = Omit<React.ComponentProps<"input">, "className"> & {
  label: string;
};

// A normal labelled input
function TextInput({ label, ...props }: InputProps) {
  const id = useId();
  return (
    <div className="space-y-1.5 text-left">
      <label htmlFor={id} className="text-sm font-medium text-foreground/80">
        {label}
      </label>
      <input id={id} className={inputClass} {...props} />
    </div>
  );
}

// A labelled password input with an eye button to show or hide the text
function PasswordInput({ label, ...props }: Omit<InputProps, "type">) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  return (
    <div className="space-y-1.5 text-left">
      <label htmlFor={id} className="text-sm font-medium text-foreground/80">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type={visible ? "text" : "password"}
          className={`${inputClass} pr-11`}
          {...props}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? "Hide password" : "Show password"}
          className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-xl text-muted-foreground transition hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
        >
          {visible ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </div>
    </div>
  );
}

export default function Login() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  // First time ever? If nobody is registered yet, go to the register screen instead
  useEffect(() => {
    api<{ setupRequired: boolean }>("/auth/status")
      .then((r) => r.setupRequired && navigate("/register", { replace: true }))
      .catch((err) => {
        console.error("Could not read /auth/status:", err);
        setError("Cannot reach the server. Please try again.");
      });
  }, [navigate]);

  // Runs when she taps Log in (or presses Enter)
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const r = await api<{ token: string }>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      // Keep the token so she stays logged in, then go home
      setToken(r.token);
      navigate("/", { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-6">
      <form
        onSubmit={submit}
        className="glass w-full max-w-md space-y-3.5 p-5 sm:p-7"
      >
        <header className="space-y-2 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center overflow-hidden rounded-2xl bg-primary text-primary-foreground shadow-md shadow-primary/30">
            <Logo size={56} className="mx-auto" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight sm:text-2xl">
              DD Investment
            </h1>
            <p className="text-sm text-muted-foreground">Log in to continue</p>
          </div>
        </header>

        <TextInput
          label="Email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          autoComplete="email"
          inputMode="email"
        />

        <PasswordInput
          label="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          autoComplete="current-password"
        />

        {/* The error message, shown only when there is one */}
        {error && (
          <p
            role="alert"
            className="rounded-xl bg-destructive/10 px-3 py-2 text-center text-sm text-destructive"
          >
            {error}
          </p>
        )}

        <BigButton type="submit" loading={loading}>
          Log in
        </BigButton>
      </form>
    </main>
  );
}

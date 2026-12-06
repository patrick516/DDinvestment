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

export default function Register() {
  const navigate = useNavigate();
  // One object holds all the typed values
  const [form, setForm] = useState({
    firstName: "",
    lastName: "",
    email: "",
    password: "",
    confirm: "",
  });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  // Registration is only for the very first owner. If someone exists, go to login
  useEffect(() => {
    api<{ setupRequired: boolean }>("/auth/status")
      .then((r) => !r.setupRequired && navigate("/login", { replace: true }))
      .catch((err) => {
        console.error("Could not read /auth/status:", err);
        setError("Cannot reach the server. Please try again.");
      });
  }, [navigate]);

  // Update one field without touching the others
  const set =
    (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
      setForm((f) => ({ ...f, [key]: e.target.value }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    // Check the two passwords match before bothering the server
    if (form.password !== form.confirm)
      return setError("The two passwords do not match");
    setLoading(true);
    try {
      const { confirm: _confirm, ...data } = form;
      const r = await api<{ token: string }>("/auth/setup", {
        method: "POST",
        body: JSON.stringify(data),
      });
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
              Set up your shop
            </h1>
            <p className="text-sm text-muted-foreground">
              Create the owner account. This is done only once.
            </p>
          </div>
        </header>

        <div className="grid grid-cols-2 gap-3">
          <TextInput
            label="First name"
            value={form.firstName}
            onChange={set("firstName")}
            required
            autoComplete="given-name"
          />
          <TextInput
            label="Last name"
            value={form.lastName}
            onChange={set("lastName")}
            required
            autoComplete="family-name"
          />
        </div>

        <TextInput
          label="Email"
          type="email"
          value={form.email}
          onChange={set("email")}
          required
          autoComplete="email"
          inputMode="email"
        />

        <PasswordInput
          label="Password (6+ characters)"
          value={form.password}
          onChange={set("password")}
          required
          minLength={6}
          autoComplete="new-password"
        />

        <PasswordInput
          label="Confirm password"
          value={form.confirm}
          onChange={set("confirm")}
          required
          autoComplete="new-password"
        />

        {error && (
          <p
            role="alert"
            className="rounded-xl bg-destructive/10 px-3 py-2 text-center text-sm text-destructive"
          >
            {error}
          </p>
        )}

        <BigButton type="submit" loading={loading}>
          Create account
        </BigButton>
      </form>
    </main>
  );
}

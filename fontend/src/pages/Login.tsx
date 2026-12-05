import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import Logo from "@/components/Logo";
import { api, setToken } from "@/lib/api";
import BigButton from "@/components/BigButton";
import Field from "@/components/Field";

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
      .catch(() => {});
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
    <main className="flex min-h-dvh items-center justify-center p-5">
      <form
        onSubmit={submit}
        className="glass w-full max-w-sm space-y-4 p-6 text-center"
      >
        <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-3xl bg-primary text-primary-foreground shadow-lg shadow-primary/30">
          <Logo size={80} className="mx-auto" />
        </div>
        <div>
          <h1 className="text-2xl font-bold">DD Investment</h1>
          <p className="text-muted-foreground">Log in to continue</p>
        </div>
        <Field
          label="Email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          autoComplete="email"
        />
        <Field
          label="Password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          autoComplete="current-password"
        />
        {/* The error message, shown only when there is one */}
        {error && (
          <p className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">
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

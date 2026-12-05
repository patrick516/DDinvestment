import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import Logo from "@/components/Logo";
import { api, setToken } from "@/lib/api";
import BigButton from "@/components/BigButton";
import Field from "@/components/Field";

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
      .catch(() => {});
  }, [navigate]);

  // Update one field without touching the others
  const set =
    (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
      setForm({ ...form, [key]: e.target.value });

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
    <main className="flex min-h-dvh items-center justify-center p-5">
      <form
        onSubmit={submit}
        className="glass w-full max-w-sm space-y-4 p-6 text-center"
      >
        <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-3xl bg-primary text-primary-foreground shadow-lg shadow-primary/30">
          <Logo size={80} className="mx-auto" />
        </div>
        <div>
          <h1 className="text-2xl font-bold">Set up your shop</h1>
          <p className="text-muted-foreground">
            Create the owner account. This is done only once.
          </p>
        </div>
        <Field
          label="First name"
          value={form.firstName}
          onChange={set("firstName")}
          required
          autoComplete="given-name"
        />
        <Field
          label="Last name"
          value={form.lastName}
          onChange={set("lastName")}
          required
          autoComplete="family-name"
        />
        <Field
          label="Email"
          type="email"
          value={form.email}
          onChange={set("email")}
          required
          autoComplete="email"
        />
        <Field
          label="Password (6 or more characters)"
          type="password"
          value={form.password}
          onChange={set("password")}
          required
          minLength={6}
          autoComplete="new-password"
        />
        <Field
          label="Confirm password"
          type="password"
          value={form.confirm}
          onChange={set("confirm")}
          required
          autoComplete="new-password"
        />
        {error && (
          <p className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">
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

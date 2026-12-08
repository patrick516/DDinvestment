import { useState, type FormEvent } from "react";
import { api, clearToken } from "@/lib/api";
import type { User } from "@/types";
import BigButton from "@/components/BigButton";
import Field from "@/components/Field";
import Logo from "@/components/Logo";

// Shown instead of the app until a new person chooses their own password
export default function ForcePasswordChange({
  user,
  onDone,
}: {
  user: User;
  onDone: () => void;
}) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    if (password !== confirm) return setError("The two passwords do not match");
    setLoading(true);
    try {
      await api("/auth/password", {
        method: "PUT",
        body: JSON.stringify({ newPassword: password }),
      });
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  const logout = () => {
    clearToken();
    window.location.href = "/login";
  };

  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-6">
      <form
        onSubmit={submit}
        className="glass w-full max-w-md space-y-4 p-5 sm:p-7"
      >
        <header className="space-y-2 text-center">
          <Logo size={56} className="mx-auto" />
          <h1 className="text-xl font-bold">Welcome, {user.firstName}</h1>
          <p className="text-sm text-muted-foreground">
            Choose your own password before you start. You will use it every
            time you log in.
          </p>
        </header>
        <Field
          label="New password (6 or more characters)"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          minLength={6}
          autoComplete="new-password"
        />
        <Field
          label="Confirm new password"
          type="password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          required
          autoComplete="new-password"
        />
        {error && (
          <p
            role="alert"
            className="rounded-xl bg-destructive/10 p-3 text-center text-sm text-destructive"
          >
            {error}
          </p>
        )}
        <BigButton type="submit" loading={loading}>
          Save password
        </BigButton>
        <button
          type="button"
          onClick={logout}
          className="w-full text-center text-sm text-muted-foreground underline"
        >
          Log out
        </button>
      </form>
    </main>
  );
}

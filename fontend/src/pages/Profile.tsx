import { useState, type ChangeEvent, type FormEvent } from "react";
import { useOutletContext } from "react-router-dom";
import { Bell } from "lucide-react";
import { api } from "@/lib/api";
import type { LayoutContext, User } from "@/types";
import BigButton from "@/components/BigButton";
import Field from "@/components/Field";
import InstallApp from "@/components/InstallApp";
import PasswordInput from "@/components/PasswordInput";

// The form for name and email. It starts with her current details
function DetailsForm({ user, onSaved }: { user: User; onSaved: () => void }) {
  const [form, setForm] = useState({
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
  });
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  // Update one field without touching the others
  const set = (key: keyof typeof form) => (e: ChangeEvent<HTMLInputElement>) =>
    setForm({ ...form, [key]: e.target.value });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setMessage("");
    setLoading(true);
    try {
      await api("/auth/me", { method: "PUT", body: JSON.stringify(form) });
      setMessage("Your details were saved.");
      // Reload her details, so the name at the top of the app updates too
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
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
      </div>
      <Field
        label="Email (used to log in)"
        type="email"
        value={form.email}
        onChange={set("email")}
        required
        autoComplete="email"
      />
      {message && (
        <p className="rounded-xl bg-emerald-100 p-3 font-medium text-emerald-800">
          {message}
        </p>
      )}
      {error && (
        <p className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">
          {error}
        </p>
      )}
      <BigButton type="submit" loading={loading}>
        Save changes
      </BigButton>
    </form>
  );
}

// The form for the shop-wide low stock alert level
function AlertsForm({
  threshold,
  onSaved,
}: {
  threshold: number;
  onSaved: () => void;
}) {
  const [value, setValue] = useState(String(threshold));
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setMessage("");
    setLoading(true);
    try {
      await api("/settings", {
        method: "PUT",
        body: JSON.stringify({ lowStockThreshold: Number(value) }),
      });
      setMessage("Low stock alert saved.");
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="flex items-start gap-3 rounded-2xl bg-primary/10 p-4">
        <Bell size={20} className="mt-0.5 shrink-0 text-primary" />
        <p className="text-sm text-muted-foreground">
          The bell, the low stock list, and the red marks on items all use this
          number. An item is flagged when its stock falls to this many pieces or
          fewer.
        </p>
      </div>
      <Field
        label="Warn me when stock falls to (pieces)"
        type="number"
        inputMode="numeric"
        min={0}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        required
      />
      {message && (
        <p className="rounded-xl bg-emerald-100 p-3 font-medium text-emerald-800">
          {message}
        </p>
      )}
      {error && (
        <p className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">
          {error}
        </p>
      )}
      <BigButton type="submit" loading={loading}>
        Save alert level
      </BigButton>
    </form>
  );
}

// The form for changing the password
function PasswordForm() {
  const [form, setForm] = useState({
    currentPassword: "",
    newPassword: "",
    confirm: "",
  });
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const set = (key: keyof typeof form) => (e: ChangeEvent<HTMLInputElement>) =>
    setForm({ ...form, [key]: e.target.value });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setMessage("");
    // Check the two new passwords match before bothering the server
    if (form.newPassword !== form.confirm)
      return setError("The two new passwords do not match");
    setLoading(true);
    try {
      await api("/auth/password", {
        method: "PUT",
        body: JSON.stringify({
          currentPassword: form.currentPassword,
          newPassword: form.newPassword,
        }),
      });
      setMessage("Your password was changed.");
      setForm({ currentPassword: "", newPassword: "", confirm: "" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <PasswordInput
        label="Current password"
        value={form.currentPassword}
        onChange={set("currentPassword")}
        required
        autoComplete="current-password"
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <PasswordInput
          label="New password (6 or more)"
          value={form.newPassword}
          onChange={set("newPassword")}
          required
          minLength={6}
          autoComplete="new-password"
        />
        <PasswordInput
          label="Confirm new password"
          value={form.confirm}
          onChange={set("confirm")}
          required
          autoComplete="new-password"
        />
      </div>
      {message && (
        <p className="rounded-xl bg-emerald-100 p-3 font-medium text-emerald-800">
          {message}
        </p>
      )}
      {error && (
        <p className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">
          {error}
        </p>
      )}
      <BigButton type="submit" loading={loading}>
        Change password
      </BigButton>
    </form>
  );
}

export default function Profile() {
  const { user, refreshUser, lowStockThreshold, refreshSettings } =
    useOutletContext<LayoutContext>();

  // Which tab is open. The alert level sits between details and password
  const [tab, setTab] = useState<"details" | "alerts" | "password">("details");

  if (!user) return <p className="text-muted-foreground">Loading...</p>;

  // Only the owner may change the alert level
  const tabs: { key: typeof tab; label: string }[] =
    user.role === "owner"
      ? [
          { key: "details", label: "My details" },
          { key: "alerts", label: "Low stock" },
          { key: "password", label: "Password" },
        ]
      : [
          { key: "details", label: "My details" },
          { key: "password", label: "Password" },
        ];

  return (
    // On a big screen: a small summary card on the left, the editing area on the right
    <div className="mx-auto max-w-4xl space-y-5 lg:grid lg:grid-cols-[280px_1fr] lg:items-start lg:gap-6 lg:space-y-0">
      <aside className="glass flex items-center gap-4 p-5 lg:flex-col lg:text-center">
        <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-primary/15 text-2xl font-bold text-primary lg:h-24 lg:w-24 lg:text-4xl">
          {user.firstName[0]}
          {user.lastName[0]}
        </span>
        <div className="min-w-0">
          <h1 className="truncate text-xl font-bold">{user.fullName}</h1>
          <p className="truncate text-sm text-muted-foreground">{user.email}</p>
          <div className="mt-2 flex flex-wrap gap-2 lg:justify-center">
            <span
              className={`rounded-full px-3 py-1 text-xs font-semibold ${user.role === "owner" ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-700"}`}
            >
              {user.role === "owner" ? "Owner" : "Attendant"}
            </span>
            <span
              className={`rounded-full px-3 py-1 text-xs font-semibold ${user.isActive ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-700"}`}
            >
              {user.isActive ? "Active" : "Switched off"}
            </span>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Member since{" "}
            {new Date(user.createdAt).toLocaleDateString("en-GB", {
              day: "numeric",
              month: "long",
              year: "numeric",
            })}
          </p>
        </div>
      </aside>

      <section className="glass space-y-5 p-5">
        <div className="flex gap-2">
          {tabs.map(({ key, label }) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`min-w-0 flex-1 whitespace-nowrap rounded-full px-2 py-2 text-center text-xs font-medium transition sm:px-4 sm:text-sm ${tab === key ? "bg-primary text-primary-foreground" : "bg-secondary"}`}
            >
              {label}
            </button>
          ))}
        </div>
        {tab === "details" && <DetailsForm user={user} onSaved={refreshUser} />}
        {tab === "alerts" && (
          <AlertsForm
            key={lowStockThreshold}
            threshold={lowStockThreshold}
            onSaved={refreshSettings}
          />
        )}
        {tab === "password" && <PasswordForm />}
        <InstallApp className="rounded-2xl bg-secondary p-4" />
      </section>
    </div>
  );
}

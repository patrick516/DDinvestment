import { useState, type ChangeEvent, type FormEvent } from "react";
import { X } from "lucide-react";
import { api } from "@/lib/api";
import BigButton from "@/components/BigButton";
import Field from "@/components/Field";

type Props = {
  onSaved: () => void;
  onClose: () => void;
};

// The window where the owner adds a new person
export default function AddUserSheet({ onSaved, onClose }: Props) {
  const [form, setForm] = useState({
    firstName: "",
    lastName: "",
    email: "",
    password: "",
    role: "attendant",
  });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  // Update one field without touching the others
  const set = (key: keyof typeof form) => (e: ChangeEvent<HTMLInputElement>) =>
    setForm({ ...form, [key]: e.target.value });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await api("/auth/users", { method: "POST", body: JSON.stringify(form) });
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 p-3">
      <form
        onSubmit={submit}
        className="glass mx-auto my-4 w-full max-w-md space-y-4 !bg-white/95 p-5"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold">Add a person</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-10 w-10 items-center justify-center rounded-xl hover:bg-accent"
          >
            <X size={20} />
          </button>
        </div>
        <Field
          label="First name"
          value={form.firstName}
          onChange={set("firstName")}
          required
          autoComplete="off"
        />
        <Field
          label="Last name"
          value={form.lastName}
          onChange={set("lastName")}
          required
          autoComplete="off"
        />
        <Field
          label="Email (used to log in)"
          type="email"
          value={form.email}
          onChange={set("email")}
          required
          autoComplete="off"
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
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-muted-foreground">
            Role
          </span>
          <select
            value={form.role}
            onChange={(e) => setForm({ ...form, role: e.target.value })}
            className="h-14 w-full rounded-2xl border border-input bg-white/80 px-4 outline-none focus:border-primary"
          >
            <option value="attendant">Attendant</option>
            <option value="owner">Owner</option>
          </select>
        </label>
        <p className="rounded-xl bg-secondary p-3 text-sm text-muted-foreground">
          An attendant can sell, record deliveries and count stock. Only an
          owner sees reports, costs and profit, edits prices and manages people.
        </p>
        {error && (
          <p className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">
            {error}
          </p>
        )}
        <BigButton type="submit" loading={loading}>
          Add person
        </BigButton>
      </form>
    </div>
  );
}

import { useState, type ChangeEvent, type FormEvent } from "react";
import { X } from "lucide-react";
import { api } from "@/lib/api";
import BigButton from "@/components/BigButton";
import Field from "@/components/Field";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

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
    <div className="fixed inset-0 z-50 flex overflow-y-auto bg-black/60 p-3">
      <form
        onSubmit={submit}
        className="glass m-auto w-full max-w-md space-y-3 !bg-white/95 p-5 lg:max-w-2xl lg:p-6 [&_input]:h-11 [&_input]:rounded-xl"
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
        <div className="grid gap-3 lg:grid-cols-2">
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

          <div>
            <span className="mb-1 block text-sm font-medium text-muted-foreground">
              Role
            </span>
            <Select
              value={form.role}
              onValueChange={(v) => setForm({ ...form, role: v })}
            >
              <SelectTrigger className="h-11 w-full rounded-xl border-input bg-white/80 px-3.5 focus:ring-primary/30">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="z-[60] rounded-xl border-border bg-white">
                <SelectItem value="attendant">Attendant</SelectItem>
                <SelectItem value="owner">Owner</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <p className="rounded-xl bg-secondary p-3 text-sm text-muted-foreground lg:col-span-2">
            The new person logs in with the password 12345678 and must choose
            their own at first login. An attendant can only sell and see what is
            in stock. Only an owner adds products and stock, counts stock, and
            sees reports, costs and profit.
          </p>
        </div>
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

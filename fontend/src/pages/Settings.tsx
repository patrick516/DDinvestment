import { useEffect, useState, type FormEvent } from "react";
import { useOutletContext } from "react-router-dom";
import { KeyRound, Plus, Power } from "lucide-react";
import { api } from "@/lib/api";
import type { LayoutContext, User } from "@/types";
import AddUserSheet from "@/components/AddUserSheet";
import BigButton from "@/components/BigButton";
import Field from "@/components/Field";

export default function Settings() {
  const { user: me } = useOutletContext<LayoutContext>();
  // null = still loading
  const [users, setUsers] = useState<User[] | null>(null);
  const [adding, setAdding] = useState(false);
  // The person whose password is being reset
  const [resetFor, setResetFor] = useState<User | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const onError = (err: unknown) =>
    setError(err instanceof Error ? err.message : "Something went wrong");
  const load = () =>
    api<{ data: User[] }>("/auth/users")
      .then((r) => setUsers(r.data))
      .catch(onError);

  useEffect(() => {
    load();
  }, []);

  // Switch a person off or on. A switched-off person cannot log in, even with an old login
  const toggle = async (u: User) => {
    setError("");
    setMessage("");
    try {
      await api(`/auth/users/${u.id}/active`, {
        method: "PUT",
        body: JSON.stringify({ isActive: !u.isActive }),
      });
      load();
    } catch (err) {
      onError(err);
    }
  };

  // Save a new password for the person chosen in the reset window
  const reset = async (e: FormEvent) => {
    e.preventDefault();
    if (!resetFor) return;
    setError("");
    setLoading(true);
    try {
      await api(`/auth/users/${resetFor.id}/password`, {
        method: "PUT",
        body: JSON.stringify({ newPassword }),
      });
      setMessage(
        `New password saved for ${resetFor.fullName}. Tell them to change it in Profile.`,
      );
      setResetFor(null);
      setNewPassword("");
    } catch (err) {
      onError(err);
    } finally {
      setLoading(false);
    }
  };

  if (me && me.role !== "owner") {
    return (
      <p className="glass p-6 text-center text-muted-foreground">
        Only the owner can open Settings.
      </p>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Settings</h1>
          <p className="text-sm text-muted-foreground">
            People who can use the app
          </p>
        </div>
        <button
          onClick={() => setAdding(true)}
          className="flex h-12 items-center gap-2 rounded-2xl bg-primary px-5 font-semibold text-primary-foreground shadow-md shadow-primary/30 transition active:scale-95"
        >
          <Plus size={20} /> Add person
        </button>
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

      {users?.map((u) => {
        const isMe = u.id === me?.id;
        return (
          <article
            key={u.id}
            className={`glass flex flex-wrap items-center gap-3 p-4 ${u.isActive ? "" : "opacity-60"}`}
          >
            <span
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full font-bold ${u.isActive ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground"}`}
            >
              {u.firstName[0]}
              {u.lastName[0]}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">
                {u.fullName}{" "}
                {isMe && (
                  <span className="text-xs text-muted-foreground">(you)</span>
                )}
              </p>
              <p className="truncate text-sm text-muted-foreground">
                {u.email}
              </p>
            </div>
            <span
              className={`rounded-full px-3 py-1 text-xs font-semibold ${u.role === "owner" ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-700"}`}
            >
              {u.role === "owner" ? "Owner" : "Attendant"}
            </span>
            {!u.isActive && (
              <span className="rounded-full bg-red-100 px-3 py-1 text-xs font-semibold text-red-700">
                Switched off
              </span>
            )}
            {/* You cannot switch off yourself. Passwords can be reset only for attendants */}
            {!isMe && (
              <div className="flex gap-1">
                {u.role === "attendant" && (
                  <button
                    onClick={() => setResetFor(u)}
                    aria-label="Reset password"
                    className="flex h-10 w-10 items-center justify-center rounded-xl hover:bg-accent"
                  >
                    <KeyRound size={18} />
                  </button>
                )}
                <button
                  onClick={() => toggle(u)}
                  aria-label={u.isActive ? "Switch off" : "Switch on"}
                  className={`flex h-10 w-10 items-center justify-center rounded-xl hover:bg-accent ${u.isActive ? "text-destructive" : "text-emerald-700"}`}
                >
                  <Power size={18} />
                </button>
              </div>
            )}
          </article>
        );
      })}

      {adding && (
        <AddUserSheet
          onClose={() => setAdding(false)}
          onSaved={() => {
            setAdding(false);
            setMessage(
              "Person added. They can now log in with their email and password.",
            );
            load();
          }}
        />
      )}

      {resetFor && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-3 sm:items-center">
          <form
            onSubmit={reset}
            className="glass w-full max-w-sm space-y-4 !bg-white/95 p-5"
          >
            <h2 className="text-lg font-bold">
              New password for {resetFor.fullName}
            </h2>
            <Field
              label="New password (6 or more characters)"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
              minLength={6}
              autoComplete="new-password"
              autoFocus
            />
            <BigButton type="submit" loading={loading}>
              Save password
            </BigButton>
            <button
              type="button"
              onClick={() => {
                setResetFor(null);
                setNewPassword("");
              }}
              className="w-full py-1 text-sm text-muted-foreground"
            >
              Cancel
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

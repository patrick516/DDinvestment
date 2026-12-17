import { useEffect, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { KeyRound, Plus, Power } from "lucide-react";
import { api } from "@/lib/api";
import type { LayoutContext, ShopDetails, User } from "@/types";
import AddUserSheet from "@/components/AddUserSheet";
import BigButton from "@/components/BigButton";
import Field from "@/components/Field";

export default function Settings() {
  const { user: me } = useOutletContext<LayoutContext>();
  // null = still loading
  const [users, setUsers] = useState<User[] | null>(null);
  const [adding, setAdding] = useState(false);
  // The person whose password is about to be reset to the default
  const [resetFor, setResetFor] = useState<User | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  // The shop's contact details, printed at the bottom of every document
  const [shop, setShop] = useState<ShopDetails>({
    whatsappNumber: "",
    address: "",
    contactPhone: "",
  });
  const [shopMsg, setShopMsg] = useState("");
  const [shopErr, setShopErr] = useState("");
  const [savingShop, setSavingShop] = useState(false);

  const onError = (err: unknown) =>
    setError(err instanceof Error ? err.message : "Something went wrong");
  const load = () =>
    api<{ data: User[] }>("/auth/users")
      .then((r) => setUsers(r.data))
      .catch(onError);

  useEffect(() => {
    load();
    api<{ data: { shop: ShopDetails } }>("/settings")
      .then((r) => r.data.shop && setShop(r.data.shop))
      .catch(() => {});
  }, []);

  // Save the contact details used on quotations, receipts and invoices
  const saveShop = async () => {
    setShopErr("");
    setShopMsg("");
    setSavingShop(true);
    try {
      await api("/settings", {
        method: "PUT",
        body: JSON.stringify({ shop }),
      });
      setShopMsg("Shop details saved. They now appear on new documents.");
    } catch (err) {
      setShopErr(
        err instanceof Error ? err.message : "Something went wrong",
      );
    } finally {
      setSavingShop(false);
    }
  };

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

  // Put the chosen person back on the default password (one click after confirming)
  const reset = async () => {
    if (!resetFor) return;
    setError("");
    setLoading(true);
    try {
      await api(`/auth/users/${resetFor.id}/password`, { method: "PUT" });
      setMessage(
        `Password for ${resetFor.fullName} reset to the default. They must choose a new one at next login.`,
      );
      setResetFor(null);
      load();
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
            Shop details and people who can use the app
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

      {/* The contact details printed at the bottom of every buyer document */}
      <section className="glass space-y-3 p-4">
        <div>
          <h2 className="text-lg font-bold">Shop details</h2>
          <p className="text-sm text-muted-foreground">
            Shown at the bottom of quotations, receipts and invoices.
          </p>
        </div>
        {shopMsg && (
          <p className="rounded-xl bg-emerald-100 p-3 text-sm font-medium text-emerald-800">
            {shopMsg}
          </p>
        )}
        {shopErr && (
          <p className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">
            {shopErr}
          </p>
        )}
        <Field
          label="WhatsApp number"
          type="tel"
          inputMode="tel"
          value={shop.whatsappNumber}
          onChange={(e) =>
            setShop({ ...shop, whatsappNumber: e.target.value })
          }
          placeholder="e.g. 0888 123 456"
        />
        <Field
          label="Location / address"
          value={shop.address}
          onChange={(e) => setShop({ ...shop, address: e.target.value })}
          placeholder="e.g. Blantyre, Main Market"
        />
        <Field
          label="Contact phone"
          type="tel"
          inputMode="tel"
          value={shop.contactPhone}
          onChange={(e) => setShop({ ...shop, contactPhone: e.target.value })}
          placeholder="e.g. 0991 234 567"
        />
        <BigButton loading={savingShop} onClick={saveShop}>
          Save shop details
        </BigButton>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold">People</h2>
      {users?.map((u) => {
        const isMe = u.id === me?.id;
        return (
          <article
            key={u.id}
            className={`glass flex flex-wrap items-center gap-3 p-4 ${u.isActive ? "" : "opacity-60"}`}
          >
            <span
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full font-bold ${u.isActive ? "bg-primary/15 text-primary" : "bg-secondary text-muted-foreground"}`}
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
              {/* Only shown while they are still on the temporary password.
                  Once they choose their own, it never appears again. */}
              {u.usingDefaultPassword && (
                <p className="mt-1 inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                  Password: 12345678
                </p>
              )}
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
            {/* You cannot switch off yourself. The key puts a person back on
                the default password; the owner never types a password for them */}
            {!isMe && (
              <div className="flex gap-1">
                {u.role === "attendant" && (
                  <button
                    onClick={() => setResetFor(u)}
                    aria-label="Reset password to default"
                    title="Reset password to default"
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
      </section>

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
          <div className="glass w-full max-w-sm space-y-4 !bg-white/95 p-5">
            <h2 className="text-lg font-bold">Reset password</h2>
            <p className="text-sm text-muted-foreground">
              Put <span className="font-semibold">{resetFor.fullName}</span>{" "}
              back on the default password{" "}
              <span className="font-semibold text-foreground">12345678</span>.
              They will be forced to choose their own password at next login.
            </p>
            <BigButton onClick={reset} loading={loading}>
              Reset to default
            </BigButton>
            <button
              type="button"
              onClick={() => setResetFor(null)}
              className="w-full py-1 text-sm text-muted-foreground"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

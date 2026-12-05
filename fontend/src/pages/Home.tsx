import { Link, useOutletContext } from "react-router-dom";
import {
  Bell,
  Boxes,
  ClipboardCheck,
  PackagePlus,
  TrendingUp,
  ShoppingCart,
} from "lucide-react";
import type { LayoutContext } from "@/types";

// The big tiles. ownerOnly ones are hidden from attendants
const tiles = [
  {
    to: "/sell",
    label: "Sell",
    hint: "Record a sale",
    icon: ShoppingCart,
    ownerOnly: false,
  },
  {
    to: "/stock-in",
    label: "Stock In",
    hint: "New delivery",
    icon: PackagePlus,
    ownerOnly: false,
  },
  {
    to: "/stock-take",
    label: "Stock Take",
    hint: "Count the shelf",
    icon: ClipboardCheck,
    ownerOnly: false,
  },
  {
    to: "/products",
    label: "Products",
    hint: "Items and prices",
    icon: Boxes,
    ownerOnly: false,
  },
  {
    to: "/reports",
    label: "Reports",
    hint: "Sales and profit",
    icon: TrendingUp,
    ownerOnly: true,
  },
];

export default function Home() {
  // The layout already knows who is logged in and how many items are low
  const { user, lowCount } = useOutletContext<LayoutContext>();
  const visible = tiles.filter((t) => !t.ownerOnly || user?.role === "owner");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">
          Hello, {user ? user.firstName : "..."}
        </h1>
        <p className="text-muted-foreground">What would you like to do?</p>
      </div>

      {/* A red strip that opens the low stock list, shown only when something is low */}
      {lowCount > 0 && (
        <Link
          to="/low-stock"
          className="flex items-center gap-3 rounded-2xl border border-destructive/30 bg-destructive/10 p-4 text-destructive"
        >
          <Bell size={20} />
          <span className="font-medium">
            {lowCount} {lowCount === 1 ? "item is" : "items are"} running low.
            Tap to see.
          </span>
        </Link>
      )}

      {/* Two tiles per row on a phone, four on desktop */}
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {visible.map((t) => (
          <Link
            key={t.to}
            to={t.to}
            className="glass flex flex-col gap-3 p-5 transition active:scale-95"
          >
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-md shadow-primary/30">
              <t.icon size={28} />
            </div>
            <div>
              <p className="text-lg font-bold">{t.label}</p>
              <p className="text-sm text-muted-foreground">{t.hint}</p>
            </div>
          </Link>
        ))}
      </section>
    </div>
  );
}

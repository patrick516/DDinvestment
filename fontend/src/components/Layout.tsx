import { useEffect, useState } from "react";
import {
  Link,
  NavLink,
  Outlet,
  useLocation,
  useNavigate,
} from "react-router-dom";
import {
  Bell,
  Boxes,
  ClipboardCheck,
  CreditCard,
  FileText,
  HandCoins,
  LayoutDashboard,
  LogOut,
  PackagePlus,
  Settings,
  TrendingUp,
  Undo2,
  UserRound,
  type LucideIcon,
  ShoppingCart,
} from "lucide-react";
import ScanAction from "@/components/ScanAction";
import { api, clearToken, getCachedUser, setCachedUser } from "@/lib/api";
import type { User } from "@/types";
import Logo from "@/components/Logo";
import ForcePasswordChange from "@/components/ForcePasswordChange";

// One menu item, and a group of items under a small heading
type Item = { to: string; text: string; icon: LucideIcon; ownerOnly?: boolean };
type Group = { label: string; items: Item[] };

// The whole menu. ownerOnly items are hidden from attendants
const menu: Group[] = [
  { label: "", items: [{ to: "/", text: "Home", icon: LayoutDashboard }] },
  {
    label: "Stock",
    items: [
      { to: "/sell", text: "Sell", icon: ShoppingCart },
      // Every sale on this screen is a loan: the buyer pays later
      { to: "/sell-loan", text: "Sell on Loan", icon: CreditCard },
      { to: "/stock-in", text: "Stock In", icon: PackagePlus, ownerOnly: true },
      {
        to: "/stock-take",
        text: "Stock Take",
        icon: ClipboardCheck,
        ownerOnly: true,
      },
      { to: "/products", text: "Products", icon: Boxes },
    ],
  },
  {
    label: "Records",
    items: [
      // Both roles: attendants take payments and send reminders too
      { to: "/debtors", text: "Owed", icon: HandCoins },
      { to: "/documents", text: "Documents", icon: FileText, ownerOnly: true },
      { to: "/reports", text: "Reports", icon: TrendingUp, ownerOnly: true },
      { to: "/recovery", text: "Recover losses", icon: Undo2, ownerOnly: true },
    ],
  },
  {
    label: "System",
    items: [
      { to: "/settings", text: "Settings", icon: Settings, ownerOnly: true },
      { to: "/profile", text: "Profile", icon: UserRound },
    ],
  },
];

const tabPaths = [
  "/",
  "/sell",
  "/stock-in",
  "/stock-take",
  "/products",
  "/debtors",
];

export default function Layout() {
  const navigate = useNavigate();
  // pathname changes every time she opens another page
  const { pathname } = useLocation();
  const [user, setUser] = useState<User | null>(() => getCachedUser());
  const [lowCount, setLowCount] = useState(0);
  // The shop-wide low stock level. 10 until the owner changes it in Profile
  const [lowStockThreshold, setLowStockThreshold] = useState(10);

  const refreshUser = () =>
    api<{ user: User }>("/auth/me")
      .then((r) => {
        setUser(r.user);
        // Keep a copy for the next open
        setCachedUser(r.user);
      })
      .catch(() => {});
  const refreshSettings = () =>
    api<{ data: { lowStockThreshold: number } }>("/settings")
      .then((r) => setLowStockThreshold(r.data.lowStockThreshold))
      .catch(() => {});
  useEffect(() => {
    refreshUser();
    refreshSettings();
  }, []);
  // Check low stock on every page change, so the badge is always up to date
  useEffect(() => {
    api<{ count: number }>("/products/low-stock")
      .then((r) => setLowCount(r.count))
      .catch(() => {});
  }, [pathname]);

  // Log out: forget the token and go to the login screen
  const logout = () => {
    clearToken();
    navigate("/login", { replace: true });
  };

  const isOwner = user?.role === "owner";
  // An item is shown unless it is owner-only and she is not the owner
  const show = (i: Item) => !i.ownerOnly || isOwner;
  // The two letters inside the round avatar
  const initials = user
    ? `${user.firstName[0]}${user.lastName[0]}`.toUpperCase()
    : "";
  // The items for the phone's bottom bar
  const tabs = menu
    .flatMap((g) => g.items)
    .filter((i) => tabPaths.includes(i.to) && show(i));

  // A new person must choose their own password before using the app
  if (user?.mustChangePassword)
    return (
      <ForcePasswordChange
        user={user}
        onDone={() => {
          refreshUser();
          refreshSettings();
        }}
      />
    );

  return (
    <div className="min-h-dvh">
      <ScanAction />
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-border bg-white/70 backdrop-blur-xl lg:flex">
        <div className="flex flex-col items-center gap-2 px-4 py-6 text-center">
          <Logo size={64} />
          <div>
            <p className="font-bold leading-tight">DD Investment</p>
            <p className="text-xs text-muted-foreground">Stock management</p>
          </div>
        </div>
        <nav className="flex-1 space-y-5 overflow-y-auto px-3 pb-4">
          {menu.map((group) => {
            // Leave out a whole group when nothing in it is allowed for her
            const items = group.items.filter(show);
            if (items.length === 0) return null;
            return (
              <div key={group.label || "top"} className="space-y-1">
                {group.label && (
                  <p className="px-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    {group.label}
                  </p>
                )}
                {items.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    // end: Home is active only on "/", not on every page
                    end={item.to === "/"}
                    className={({ isActive }) =>
                      `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                        isActive
                          ? "bg-primary/15 text-foreground shadow-[inset_3px_0_0_hsl(var(--primary))]"
                          : "text-muted-foreground hover:bg-accent"
                      }`
                    }
                  >
                    <item.icon size={18} />
                    {item.text}
                  </NavLink>
                ))}
              </div>
            );
          })}
        </nav>
        <p className="border-t border-border p-4 text-center text-xs text-muted-foreground">
          DD Investment Administration
        </p>
      </aside>

      {/* Everything to the right of the sidebar on desktop */}
      <div className="lg:pl-64">
        {/* Top bar: logo on phones, bell, user and log out */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-border bg-white/70 px-4 backdrop-blur-xl lg:px-8">
          <div className="flex items-center gap-2 lg:hidden">
            <Logo size={36} />
            <span className="font-bold">DD Investment</span>
          </div>
          {/* Empty space on desktop, so the right side stays on the right */}
          <div className="hidden lg:block" />
          <div className="flex items-center gap-2">
            <Link
              to="/low-stock"
              aria-label="Low stock"
              className="relative flex h-10 w-10 items-center justify-center rounded-xl hover:bg-accent"
            >
              <Bell size={20} />
              {/* The red badge with the number, only when something is low */}
              {lowCount > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive px-1 text-xs font-bold text-white">
                  {lowCount}
                </span>
              )}
            </Link>
            <Link
              to="/profile"
              className="flex items-center gap-2 rounded-xl p-1 hover:bg-accent"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground">
                {initials}
              </span>
              {/* The name and role are hidden on very small phones */}
              <span className="hidden text-left leading-tight sm:block">
                <span className="block text-sm font-semibold">
                  {user?.fullName}
                </span>
                <span className="block text-xs capitalize text-muted-foreground">
                  {user?.role}
                </span>
              </span>
            </Link>
            <button
              onClick={logout}
              aria-label="Log out"
              className="flex h-10 w-10 items-center justify-center rounded-xl hover:bg-accent"
            >
              <LogOut size={20} />
            </button>
          </div>
        </header>

        <main className="mx-auto max-w-7xl p-4 pb-28 lg:p-8">
          <Outlet
            context={{
              user,
              lowCount,
              refreshUser,
              lowStockThreshold,
              refreshSettings,
            }}
          />
        </main>
      </div>

      {/* Phone bottom tab bar: hidden on desktop */}
      <nav className="fixed inset-x-0 bottom-0 z-30 flex border-t border-border bg-white/85 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden">
        {tabs.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === "/"}
            className="flex flex-1 flex-col items-center gap-1 py-2 text-xs font-medium"
          >
            {({ isActive }) => (
              <>
                {/* The active tab gets a gold pill behind its icon */}
                <span
                  className={`flex h-8 w-14 items-center justify-center rounded-full transition ${isActive ? "bg-primary/15 text-primary" : "text-muted-foreground"}`}
                >
                  <item.icon size={20} />
                </span>
                <span
                  className={
                    isActive ? "text-foreground" : "text-muted-foreground"
                  }
                >
                  {item.text}
                </span>
              </>
            )}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}

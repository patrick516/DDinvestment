import type { ReactNode } from "react";
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  useOutletContext,
} from "react-router-dom";
import { getToken } from "@/lib/api";
import type { LayoutContext } from "@/types";
import Layout from "@/components/Layout";
import Login from "@/pages/Login";
import Register from "@/pages/Register";
import Home from "@/pages/Home";
import LowStock from "@/pages/LowStock";
import Products from "@/pages/Products";
import Sell from "@/pages/Sell";
import StockIn from "@/pages/StockIn";
import StockTake from "@/pages/StockTake";
import Reports from "@/pages/Reports";
import Recovery from "@/pages/Recovery";
import Debtors from "@/pages/Debtors";
import Documents from "@/pages/Documents";
import Settings from "@/pages/Settings";
import Profile from "@/pages/Profile";

function Protected({ children }: { children: ReactNode }) {
  return getToken() ? children : <Navigate to="/login" replace />;
}

// Sends attendants back to Home if they open an owner-only page
function OwnerOnly({ children }: { children: ReactNode }) {
  const { user } = useOutletContext<LayoutContext>();
  if (!user) return null;
  return user.role === "owner" ? children : <Navigate to="/" replace />;
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        {/* Every page after login lives inside the Layout: sidebar on desktop, tab bar on phone */}
        <Route
          element={
            <Protected>
              <Layout />
            </Protected>
          }
        >
          <Route path="/" element={<Home />} />
          <Route path="/low-stock" element={<LowStock />} />
          <Route path="/products" element={<Products />} />
          <Route path="/sell" element={<Sell />} />
          {/* Old loan links land on the one Sell screen: set "Paid now" to 0 */}
          <Route path="/sell-loan" element={<Navigate to="/sell" replace />} />
          {/* Who owes money: both roles record payments and send reminders */}
          <Route path="/debtors" element={<Debtors />} />
          <Route
            path="/documents"
            element={
              <OwnerOnly>
                <Documents />
              </OwnerOnly>
            }
          />
          <Route
            path="/stock-in"
            element={
              <OwnerOnly>
                <StockIn />
              </OwnerOnly>
            }
          />
          <Route
            path="/stock-take"
            element={
              <OwnerOnly>
                <StockTake />
              </OwnerOnly>
            }
          />
          <Route
            path="/reports"
            element={
              <OwnerOnly>
                <Reports />
              </OwnerOnly>
            }
          />
          <Route
            path="/recovery"
            element={
              <OwnerOnly>
                <Recovery />
              </OwnerOnly>
            }
          />
          <Route
            path="/settings"
            element={
              <OwnerOnly>
                <Settings />
              </OwnerOnly>
            }
          />
          <Route path="/profile" element={<Profile />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

import type { ReactNode } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { getToken } from "@/lib/api";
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
import Settings from "@/pages/Settings";
import Profile from "@/pages/Profile";

function Protected({ children }: { children: ReactNode }) {
  return getToken() ? children : <Navigate to="/login" replace />;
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
          <Route path="/stock-in" element={<StockIn />} />
          <Route path="/stock-take" element={<StockTake />} />
          <Route path="/reports" element={<Reports />} />
          <Route path="/recovery" element={<Recovery />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/profile" element={<Profile />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

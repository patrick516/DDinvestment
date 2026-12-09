export type User = {
  id: string;
  firstName: string;
  lastName: string;
  fullName: string;
  email: string;
  role: "owner" | "attendant";
  isActive: boolean;
  mustChangePassword?: boolean;
  // True while the person is still on the temporary password 12345678
  usingDefaultPassword?: boolean;
  createdAt: string;
};

// What the backend sends about one item (a drink, or anything else she sells)
export type Product = {
  _id: string;
  name: string;
  size: string;
  category: string;
  barcode?: string;
  bottlesPerCrate: number;
  costPrice: number;
  sellingPrice: number;
  currentStock: number;
  image?: string;
  isActive: boolean;
};
export type LayoutContext = {
  user: User | null;
  lowCount: number;
  refreshUser: () => void;
  // The shop-wide low stock level the owner sets in Profile
  lowStockThreshold: number;
  refreshSettings: () => void;
};
// One saved stock count, as the backend sends it
export type StockCountRecord = {
  _id: string;
  product: { _id: string; name: string; size: string };
  counted: number;
  expected: number;
  difference: number;
  // Pieces the shelf was short by, and what they cost. 0 on an exact match.
  shortage: number;
  shortageCost: number;
  // Why it was missing: "Broken", "Stolen", ... or her own words
  note?: string;
  date: string;
};

// One item that sold in the chosen period
export type ReportRow = {
  productId: string;
  name: string;
  size: string;
  category: string;
  recorded: number;
  unrecorded: number;
  missingCost: number;
  sold: number;
  revenue: number;
  cost: number;
  profit: number;
  margin: number;
};

// One item's stock position as of now
export type StockRow = {
  productId: string;
  name: string;
  size: string;
  category: string;
  currentStock: number;
  bottlesPerCrate: number;
  low: boolean;
  cost: number;
  value: number;
  profit: number;
  sold: number;
  daysLeft: number | null;
  status: "out" | "stuck" | "slow" | "fast" | "steady";
};

// Una línea del libro de recuperación: stock que faltó y lo que la tienda
// tiene pendiente de ganar. El monto es a precio de costo.
export type LossEntry = {
  _id: string;
  product: { _id: string; name: string; size: string; image?: string };
  count?: string;
  quantity: number;
  amount: number;
  recovered: number;
  reason?: string;
  status: "open" | "closed";
  closedVia?: string;
  closedAt?: string;
  date: string;
};

// Una bebida que se vende un poco más cara hasta recuperar la pérdida
export type RecoveryPlan = {
  productId: string;
  name: string;
  size: string;
  image?: string;
  sellingPrice: number;
  basePrice: number;
  uplift: number;
  startedAt: string;
  endsAt?: string | null;
};

// El libro completo tal como lo devuelve el servidor
export type LossSummary = {
  totals: {
    open: number;
    recovered: number;
    closed: number;
    openCount: number;
  };
  entries: LossEntry[];
  plans: RecoveryPlan[];
};

// The whole report as the backend sends it
export type ReportSummary = {
  from: string;
  to: string;
  totals: {
    sold: number;
    recorded: number;
    unrecorded: number;
    missingCost: number;
    revenue: number;
    cost: number;
    profit: number;
    margin: number;
  };
  previous: {
    revenue: number;
    profit: number;
    revenueChange: number | null;
    profitChange: number | null;
  };
  rows: ReportRow[];
  best: ReportRow[];
  slow: StockRow[];
  stock: {
    totals: {
      items: number;
      pieces: number;
      cost: number;
      value: number;
      profit: number;
    };
    data: StockRow[];
  };
};

// ---- Dashboard ----
export type DashBest = {
  productId: string;
  name: string;
  size: string;
  image?: string;
  pieces: number;
  revenue: number;
};

export type DashLow = {
  productId: string;
  name: string;
  size: string;
  image?: string;
  currentStock: number;
};

// Yesterday's business day (6 AM to 6 AM), offered to the owner as a report
export type DashBrief = {
  day: string;
  revenue: number;
  cost: number;
  profit: number;
  missingCost: number;
  pieces: number;
  hasActivity: boolean;
  closing: boolean;
  saved: { url: string; at: string; outdated: boolean } | null;
};

// What the dashboard endpoint sends. Attendants get a shorter version
export type Dashboard = {
  role: "owner" | "attendant";
  now: string;
  open: boolean;
  reconciling: boolean;
  dayStart?: string;
  openHour: number;
  closeHour: number;
  today: {
    revenue: number;
    pieces: number;
    sales: number;
    cost?: number;
    profit?: number;
    missingCost?: number;
    margin?: number;
    revenueVsYesterday?: number | null;
    yesterdaySoFar?: { revenue: number; profit: number };
  };
  hours?: { hour: number; revenue: number; pieces: number }[];
  best: DashBest[];
  recent?: {
    time: string;
    by: string;
    total: number;
    items: { name: string; qty: number }[];
  }[];
  week?: { day: string; revenue: number; profit: number }[];
  stock: {
    items?: number;
    pieces?: number;
    cost?: number;
    value?: number;
    profit?: number;
    low: number;
    out: number;
    lowList: DashLow[];
    stuckCost?: number;
    stuckItems?: number;
  };
  brief?: DashBrief;
};

// A daily report saved on Cloudinary
export type SavedReport = {
  _id: string;
  day: string;
  title: string;
  revenue: number;
  cost: number;
  profit: number;
  missingCost: number;
  pieces: number;
  url: string;
  createdAt: string;
};

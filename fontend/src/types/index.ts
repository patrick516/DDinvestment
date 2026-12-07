export type User = {
  id: string;
  firstName: string;
  lastName: string;
  fullName: string;
  email: string;
  role: "owner" | "attendant";
  isActive: boolean;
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
  lowStockLevel: number;
  image?: string;
  isActive: boolean;
};
export type LayoutContext = {
  user: User | null;
  lowCount: number;
  refreshUser: () => void;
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
  lowStockLevel: number;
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
  totals: { open: number; recovered: number; closed: number; openCount: number };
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

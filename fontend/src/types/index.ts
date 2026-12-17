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
  // What the bottles on the shelf really cost, counted batch by batch.
  // Owners only: the server strips it for attendants.
  stockCost?: number;
  image?: string;
  isActive: boolean;
  // Selling by the shot: the shot price is one more ordinary field, and the
  // open pool holds shots poured from bottles that are already open
  sellByShots?: boolean;
  shotsPerBottle?: number;
  shotPrice?: number;
  openShots?: number;
};

// One delivery (or the opening stock) of one item, as the Purchases report shows it
export type PurchaseBatch = {
  _id: string;
  productId: string;
  name: string;
  size: string;
  // The first delivery of an item is its Batch 1, always
  batchNo: number;
  type: "opening" | "purchase" | "adjustment";
  date: string;
  // Bottles this delivery brought in, and what one of them cost
  quantity: number;
  costPerBottle: number;
  // What is left on the shelf from this batch
  remaining: number;
  soldBottles: number;
  soldShots: number;
  revenue: number;
  cogs: number;
  // What this delivery has earned so far
  profit: number;
  note?: string;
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

// One delivery as the stock-in history lists it
export type StockInRecord = {
  _id: string;
  product: { _id: string; name: string; size: string };
  quantity: number;
  costPerBottle: number;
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
  // Shots poured from bottles that are already open, for items sold by the shot
  openShots?: number;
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

// One drink's shot sales today: what they earned, and what the same
// bottles would have fetched whole
export type DashShotSale = {
  productId: string;
  name: string;
  size: string;
  image?: string;
  shots: number;
  earned: number;
  asBottles: number;
  difference: number;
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
    // Money that actually arrived today: cash sales plus payments on
    // older debts, so it is the drawer count, not the sales figure
    received?: number;
    // Profit with the loans counted and without them (owners only)
    cashProfit?: number;
    loanRevenue?: number;
    loanProfit?: number;
    revenueVsYesterday?: number | null;
    yesterdaySoFar?: { revenue: number; profit: number };
  };
  // Who still owes money and how much (both roles)
  loans?: {
    owed: number;
    people: number;
    open: number;
    // Owners only: what today's loans handed out and earned
    today?: {
      loans: number;
      revenue: number;
      cost: number;
      profit: number;
      pieces: number;
    };
  };
  best: DashBest[];
  // Owners only: which drinks earned most from shots today
  shotSales?: DashShotSale[];
  recent?: {
    time: string;
    by: string;
    total: number;
    items: { name: string; qty: number }[];
    // How the checkout stands now: cash, paid, partial, unpaid or waived
    status: "cash" | "paid" | "partial" | "unpaid" | "waived";
    balance: number;
    buyer: { firstName: string; lastName: string; phone: string } | null;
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

// One loan: goods a buyer took and will pay for later
export type CreditLoan = {
  _id: string;
  date: string;
  total: number;
  paid: number;
  balance: number;
  status: "unpaid" | "partial" | "paid" | "waived";
  items: { name: string; quantity: number; unit: "bottle" | "shot" }[];
};

// One person who owes money: every open loan of theirs, grouped together
export type Debtor = {
  phone: string;
  firstName: string;
  lastName: string;
  totalOwed: number;
  oldest: string;
  // Calendar days since their oldest loan was taken
  daysOwed: number;
  loanCount: number;
  loans: CreditLoan[];
  // Prebuilt WhatsApp link with a polite reminder message
  reminderUrl: string;
};

// Anyone who ever had a tab, most recent first: the name chips on Sell.
// owed is what they still owe right now (0 once settled)
export type KnownPerson = {
  phone: string;
  firstName: string;
  lastName: string;
  owed: number;
};

// What POST /sales returns about a loan, so the screen can offer WhatsApp
export type SaleCredit = {
  id: string;
  pdfUrl: string;
  whatsappUrl: string;
};

// What POST /credit-sales/payments returns after a payment is saved
export type PaymentResult = {
  balance: number;
  settled: boolean;
  name: string;
  receiptUrl: string;
  invoiceUrl: string;
  whatsappUrl: string;
};

// A quotation, receipt or invoice stored on Cloudinary
export type CreditDocument = {
  _id: string;
  kind: "quotation" | "receipt" | "invoice";
  buyer: { firstName: string; lastName: string; phone: string };
  amount: number;
  balance: number;
  url: string;
  date: string;
};

// The shop's contact details, printed at the bottom of every document
export type ShopDetails = {
  whatsappNumber: string;
  address: string;
  contactPhone: string;
};

// What GET /reports/credit sends: the debtors book for the Debts tab
export type CreditReport = {
  from: string;
  to: string;
  // Everyone who still owes, biggest debt first
  totals: { owed: number; people: number; open: number };
  // The whole credit book at this moment
  allTime: { lent: number; paid: number; loans: number; settled: number };
  // What loans handed out and earned in the chosen period
  period: {
    loans: number;
    revenue: number;
    cost: number;
    profit: number;
    pieces: number;
    paidInPeriod: number;
    payments: number;
  };
  debtors: {
    phone: string;
    firstName: string;
    lastName: string;
    owed: number;
    paid: number;
    loans: number;
    oldest: string;
  }[];
};

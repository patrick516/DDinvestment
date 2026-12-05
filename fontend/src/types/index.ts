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
};

// One saved stock count, as the backend sends it
export type StockCountRecord = {
  _id: string;
  product: { _id: string; name: string; size: string };
  counted: number;
  expected: number;
  difference: number;
  sold: number;
  date: string;
};

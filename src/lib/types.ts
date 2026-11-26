import type { Id } from "../../convex/_generated/dataModel";

export const categories = [
  "Groceries",
  "Beverages",
  "Dairy Products",
  "Snacks",
  "Personal Care",
  "Household Products",
] as const;
export type Category = (typeof categories)[number];
export type RackStatus = "Normal" | "Low Stock" | "Critical" | "Empty" | "Sensor Offline";
export type AlertStatus = "Open" | "Acknowledged" | "Resolved";
export type RestockStatus = "Pending" | "Ordered" | "Shipped" | "Received";

export interface Settings {
  storeName: string;
  location: string;
  currency: string;
  simulationSpeed: number;
  pollInterval: number;
  lowThreshold: number;
  criticalThreshold: number;
  notifyAlerts: boolean;
  notifySensors: boolean;
}

export interface Product {
  _id: Id<"products">;
  productId: string;
  name: string;
  category: Category;
  sku: string;
  unitPrice: number;
  unitWeight: number;
  minimumStock: number;
  supplierId?: Id<"suppliers">;
  supplierName: string;
}

export interface Rack {
  _id: Id<"racks">;
  rackId: string;
  name: string;
  section: string;
  productId: Id<"products">;
  productName: string;
  category: Category;
  unitPrice: number;
  unitWeight: number;
  minimumStock: number;
  supplierId?: Id<"suppliers">;
  supplierName: string;
  sensorId: string;
  sensorType: string;
  capacity: number;
  emptyWeight: number;
  measuredWeight: number;
  quantity: number;
  stockPercent: number;
  inventoryValue: number;
  minPercent: number;
  criticalPercent: number;
  status: RackStatus;
  sensorOnline: boolean;
  battery: number;
  signal: number;
  lastUpdated: number;
}

export interface Alert {
  _id: Id<"alerts">;
  rackId: Id<"racks">;
  rackName: string;
  productName: string;
  alertType: string;
  severity: "Critical" | "Warning" | "Info";
  description: string;
  status: AlertStatus;
  createdAt: number;
}

export interface Movement {
  _id: Id<"movements">;
  rackId: Id<"racks">;
  rackName: string;
  productName: string;
  quantityChange: number;
  quantityAfter: number;
  movementType: string;
  timestamp: number;
  simulated: boolean;
}

export interface Reading {
  _id: Id<"readings">;
  rackId: Id<"racks">;
  rackName: string;
  quantity: number;
  successful: boolean;
  timestamp: number;
  note?: string;
}

export interface Restock {
  _id: Id<"restocks">;
  rackId: Id<"racks">;
  rackName: string;
  productName: string;
  quantity: number;
  status: RestockStatus;
  supplierName: string;
  estimatedCost: number;
  createdAt: number;
}

export interface WorkspaceData {
  settings: Settings;
  products: Product[];
  racks: Rack[];
  alerts: Alert[];
  movements: Movement[];
  readings: Reading[];
  restocks: Restock[];
  successfulReadings: number;
  failedReadings: number;
}

/** Shapes the staff API returns. Amounts are paisa, like everywhere else. */
import type { Shift } from "@/lib/hours";
import type { FulfilmentMode, OrderStatus, ProductType, TrackedOrder } from "@/lib/types";
import type { PermissionKey, RoleKey } from "@/server/permissions";

export type { PermissionKey, RoleKey };

export interface StaffOrder extends Omit<TrackedOrder, "items" | "totals" | "history"> {
  id: string;
  /** null for staff who may not see amounts */
  items: (Omit<TrackedOrder["items"][number], "lineTotal"> & { lineTotal: number | null })[];
  totals: TrackedOrder["totals"] | null;
  history: { status: OrderStatus; at: string; by: string | null; note: string | null }[];
  instructions: string | null;
  /** The order has a note this person may not read */
  hiddenNote: boolean;
  /** Someone who can accept orders has opened it */
  acknowledged: boolean;
  readyAt: string | null;
  canMarkReady: boolean;
  /** Only the moves this person may make */
  nextStatuses: OrderStatus[];
  customer: {
    name: string;
    phone: string;
    address: string | null;
    addressDetails: string | null;
    /** Removed under the retention setting */
    removed: boolean;
  } | null;
}

export interface OrderingControl {
  enabled: boolean;
  live: boolean;
  missing: string[];
  pauseMessage: string | null;
  offersDelivery: boolean;
  offersPickup: boolean;
  deliveryPaused: boolean;
  pickupPaused: boolean;
  openNow: boolean;
}

export interface LiveFeed {
  orders: StaffOrder[];
  /** Server clock, so timers are right on a tablet with the wrong time */
  now: string;
  ordering: OrderingControl;
  preparationMinutes: number | null;
}

export interface DayTotals {
  day: string;
  placed: number;
  completed: number;
  sales: number;
  cancelled: number;
  rejected: number;
}

export interface Overview {
  /** Right now */
  open: { new: number; accepted: number; preparing: number; ready: number; outForDelivery: number };
  /** Total of orders not finished yet. Not sales. */
  openAmount: number;
  today: { completed: number; cancelled: number; rejected: number };
  recent: StaffOrder[];
  /** null for staff who may not see sales */
  sales: {
    today: number;
    /** Last 14 days, oldest first */
    days: DayTotals[];
    /** Completed orders whose cash nobody has recorded, of any date */
    unrecordedCash: { count: number; amount: number };
  } | null;
}

export interface Report {
  from: string;
  to: string;
  days: DayTotals[];
  totals: {
    placed: number;
    completed: number;
    cancelled: number;
    rejected: number;
    sales: number;
    itemSales: number;
    discounts: number;
    deliveryCharges: number;
    refunds: number;
  };
  bestSellers: { name: string; category: string; quantity: number; sales: number }[];
  categories: { name: string; quantity: number; sales: number }[];
  modes: { mode: FulfilmentMode; orders: number; sales: number }[];
  cash: { method: string; recorded: number; recordedAmount: number; open: number; openAmount: number }[];
}

export interface AdminProduct {
  /** The slug */
  id: string;
  name: string;
  category: string;
  categoryName: string;
  type: ProductType;
  description: string | null;
  serving: string | null;
  /** null when the options carry the prices */
  price: number | null;
  variantLabel: string | null;
  variants: { id: string; name: string; detail: string | null; price: number; available: boolean }[];
  /** The staff switch. `orderable` also counts options, combo parts and the category. */
  available: boolean;
  orderable: boolean;
  featured: boolean;
  image: string | null;
}

export interface AdminCategory {
  slug: string;
  name: string;
  itemLabel: string;
  image: string;
  active: boolean;
  products: number;
}

export interface AdminMenu {
  categories: AdminCategory[];
  products: AdminProduct[];
}

export interface ZoneConfig {
  /** Missing on a zone that hasn't been saved */
  id?: string;
  name: string;
  minimumOrder: number;
  deliveryMinutes: number | null;
  charges: { from: number; fee: number }[];
}

export interface RestaurantConfig {
  service: { deliveryEnabled: boolean; pickupEnabled: boolean; preparationMinutes: number | null };
  hours: Shift[];
  zones: ZoneConfig[];
  policies: {
    cancellationPolicy: string | null;
    refundPolicy: string | null;
    retentionDays: number | null;
  };
}

export interface Settings {
  config: RestaurantConfig;
  ordering: OrderingControl;
  checklist: { label: string; done: boolean; required: boolean; href: string | null }[];
}

export interface StaffMember {
  id: string;
  name: string;
  email: string;
  role: RoleKey;
  active: boolean;
  /** Hasn't chosen a password yet */
  pending: boolean;
  createdAt: string;
}

export interface StaffList {
  staff: StaffMember[];
  roles: { key: RoleKey; name: string; permissions: PermissionKey[] }[];
  permissions: { key: PermissionKey; description: string }[];
}

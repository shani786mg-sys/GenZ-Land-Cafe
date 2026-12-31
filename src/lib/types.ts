/**
 * Shapes shared by the server, the API and the UI.
 * Every amount is an integer number of paisa (Rs 1 = 100).
 */
import type { Shift } from "@/lib/hours";

export type CategorySlug = string;

export interface Category {
  slug: CategorySlug;
  name: string;
  /** Singular noun that disambiguates items such as "Strawberry" */
  itemLabel: string;
  image: string;
  imageAlt: string;
  displayOrder: number;
}

/**
 * - fixed: one price, nothing to choose
 * - size: priced by size (pizzas)
 * - quantity: priced by serving count (broast)
 * - customizable: one price plus optional add-ons
 * - combo: a bundle of other products
 */
export type ProductType = "fixed" | "size" | "quantity" | "customizable" | "combo";

export interface Variant {
  id: string;
  name: string;
  /** e.g. `7"` or "2 pcs" */
  detail?: string;
  /** Absolute price, not a delta */
  price: number;
  available: boolean;
}

export interface AddOn {
  id: string;
  name: string;
  price: number;
}

export interface ProductImage {
  src: string;
  alt: string;
}

export interface Product {
  /** The slug: stable, readable and unique across the menu */
  id: string;
  name: string;
  category: CategorySlug;
  /** The category's singular noun, e.g. "Ice shake" */
  categoryLabel: string;
  type: ProductType;
  /** Only wording supported by the printed menu */
  description: string | null;
  /** Serving count, e.g. "6 pcs" */
  serving: string | null;
  /** An approved photo of this exact item. null renders the placeholder. */
  image: ProductImage | null;
  /** For variant products this is the lowest variant price. */
  basePrice: number;
  variantLabel: string | null;
  variants: Variant[];
  addOns: AddOn[];
  /** Combo contents */
  includes: { productId: string; name: string; quantity: number }[];
  available: boolean;
  featured: boolean;
}

/** Something on offer right now: a combo sold as one item, or an automatic discount. */
export interface Deal {
  id: string;
  kind: "combo" | "percent" | "fixed";
  title: string;
  description: string | null;
  image: string | null;
  /** The combo to add to the cart. null for discounts. */
  productId: string | null;
  /** Combos: what the parts cost on the menu today */
  regularPrice: number | null;
  /** Discounts: whole percent, or paisa */
  value: number | null;
  /** Discounts: off each of these products. null means off the whole order. */
  productIds: string[] | null;
  minSubtotal: number;
  maxDiscount: number | null;
  endsAt: string | null;
}

export type FulfilmentMode = "delivery" | "pickup";

export interface Coordinates {
  latitude: number;
  longitude: number;
}

export interface DeliveryCircle extends Coordinates {
  radiusKm: number;
}

export interface DeliveryZone {
  id: string;
  name: string;
  minimumOrder: number;
  /** The fee from a subtotal upwards, lowest first. The first starts at 0. */
  charges: { from: number; fee: number }[];
}

export type PaymentMethodId =
  | "CASH_ON_DELIVERY"
  | "CASH_AT_PICKUP"
  | "CARD"
  | "JAZZCASH"
  | "EASYPAISA";

/** Everything the UI needs to know about ordering. Checkout re-checks it live. */
export interface OrderingInfo {
  /** Set up, checked and switched on. False hides every way to submit an order. */
  live: boolean;
  developmentOnly: boolean;
  coverage: DeliveryCircle | null;
  /** The café's own words while ordering is switched off */
  pauseMessage: string | null;
  branch: string | null;
  timezone: string;
  hours: Shift[];
  delivery: boolean;
  pickup: boolean;
  zones: DeliveryZone[];
  paymentMethods: Record<FulfilmentMode, PaymentMethodId[]>;
}

export interface StorefrontData {
  categories: Category[];
  products: Product[];
  deals: Deal[];
  /** Whether any promo code works now. The codes themselves are never sent. */
  acceptsCodes: boolean;
  /** When a deal next starts or ends, so an open page knows to ask again */
  changesAt: string | null;
  ordering: OrderingInfo;
}

// ---------- Cart check ----------

export type ItemProblem =
  | "PRODUCT_NOT_FOUND"
  | "PRODUCT_UNAVAILABLE"
  | "VARIANT_REQUIRED"
  | "INVALID_VARIANT"
  | "VARIANT_UNAVAILABLE"
  | "INVALID_ADD_ON";

export interface QuotedItem {
  productId: string;
  variantId: string | null;
  name: string;
  quantity: number;
  /** null when it can't be ordered */
  unitPrice: number | null;
  lineTotal: number | null;
  problem: ItemProblem | null;
  /** Set when the price is not the one the customer was shown */
  previousUnitPrice: number | null;
  message: string | null;
}

export type OrderBlock =
  | "ORDERING_OFF"
  | "RESTAURANT_CLOSED"
  | "DELIVERY_UNAVAILABLE"
  | "PICKUP_UNAVAILABLE"
  | "ZONE_REQUIRED"
  | "LOCATION_REQUIRED"
  | "ZONE_UNSUPPORTED"
  | "BELOW_MINIMUM"
  | "INVALID_PROMO";

export interface Quote {
  items: QuotedItem[];
  totals: { subtotal: number; discount: number; deliveryFee: number | null; total: number };
  /** What the discount is for. null when there is none. */
  discount: { label: string; fromCode: boolean } | null;
  /** Reasons the order can't be placed right now, apart from item problems */
  blocks: { code: OrderBlock; message: string }[];
  /** Every item is fine, nothing changed and nothing blocks the order */
  ready: boolean;
  estimatedMinutes: number | null;
}

// ---------- Orders ----------

export const orderStatuses = [
  "RECEIVED", "ACCEPTED", "PREPARING", "READY",
  "OUT_FOR_DELIVERY", "COMPLETED", "REJECTED", "CANCELLED",
] as const;
export type OrderStatus = (typeof orderStatuses)[number];

export type PaymentStatus = "PENDING" | "PAID" | "FAILED" | "CANCELLED" | "REFUNDED";

/** What a customer can see. Deliberately has no name, number or address. */
export interface TrackedOrder {
  reference: string;
  status: OrderStatus;
  mode: FulfilmentMode;
  zoneName: string | null;
  placedAt: string;
  estimatedMinutes: number | null;
  items: {
    name: string;
    detail: string | null;
    quantity: number;
    lineTotal: number;
    instructions: string | null;
  }[];
  totals: {
    subtotal: number;
    discount: number;
    discountLabel: string | null;
    deliveryFee: number;
    total: number;
  };
  payment: { method: PaymentMethodId; status: PaymentStatus } | null;
  history: { status: OrderStatus; at: string }[];
}

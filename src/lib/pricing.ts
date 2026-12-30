/**
 * The only place amounts are worked out. The server uses it to charge and the UI
 * to preview, on integer paisa throughout.
 */
import type { DeliveryZone, FulfilmentMode, Product } from "@/lib/types";

const pkr = new Intl.NumberFormat("en-PK", { maximumFractionDigits: 2 });

export const formatPrice = (paisa: number): string => `Rs ${pkr.format(paisa / 100)}`;

export interface Selection {
  variantId: string | null;
  addOnIds: string[];
}

/** Unit price for a selection, or null while a required variant is missing. */
export function unitPrice(
  product: Pick<Product, "basePrice" | "variants" | "addOns">,
  { variantId, addOnIds }: Selection,
): number | null {
  let price = product.basePrice;
  if (product.variants.length > 0) {
    const variant = product.variants.find((v) => v.id === variantId);
    if (!variant) return null;
    price = variant.price;
  }
  return addOnIds.reduce(
    (sum, id) => sum + (product.addOns.find((a) => a.id === id)?.price ?? 0),
    price,
  );
}

/** null when the zone has no charge set for this subtotal */
export function deliveryFee(zone: DeliveryZone | undefined, subtotal: number): number | null {
  return zone?.charges.findLast((c) => c.from <= subtotal)?.fee ?? null;
}

export interface Totals {
  subtotal: number;
  discount: number;
  /** null: delivery applies but its charge is not known yet */
  deliveryFee: number | null;
  total: number;
}

export function computeTotals(
  subtotal: number,
  mode: FulfilmentMode,
  zone: DeliveryZone | undefined,
  discount = 0,
): Totals {
  const applied = Math.min(Math.max(discount, 0), subtotal);
  const fee = mode === "pickup" ? 0 : deliveryFee(zone, subtotal);
  return { subtotal, discount: applied, deliveryFee: fee, total: subtotal - applied + (fee ?? 0) };
}

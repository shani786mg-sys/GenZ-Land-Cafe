"use client";

import { cart, useCart, type CartItemInput } from "@/lib/cart";
import { flyToCart, pulseCart } from "@/lib/fly-to-cart";
import { announce } from "@/lib/overlays";
import { unitPrice } from "@/lib/pricing";
import { createStore } from "@/lib/store";
import type { Product } from "@/lib/types";

/** What is in the cart but whose mark is still in the air. Display only. */
const inFlight = createStore({ count: 0, amount: 0 });

/**
 * Every add from a product goes through here. The cart changes first and at
 * once; the flight only reports it. Returns false if nothing could be added.
 */
export function addToCart(
  product: Product,
  options: Omit<CartItemInput, "productId">,
  origin: Element,
): boolean {
  const price = unitPrice(product, options);
  const count = cart.add({ ...options, productId: product.id }, price);
  if (count === 0) return false;

  const amount = (price ?? 0) * count;
  inFlight.set((f) => ({ count: f.count + count, amount: f.amount + amount }));
  announce(`${product.name} added. ${cart.quantityOf(product.id)} in cart.`);

  void flyToCart(origin).then(() => {
    inFlight.set((f) => ({ count: f.count - count, amount: f.amount - amount }));
    pulseCart();
  });
  return true;
}

/**
 * Totals for the cart badge and bar, which tick over as each mark lands. They
 * are derived from the real cart, so they always settle on the true numbers.
 */
export function useArrivedCart() {
  const { count, subtotal, discount } = useCart();
  const pending = inFlight.use();
  const arrived = Math.max(count - pending.count, 0);
  return {
    count: arrived,
    subtotal: arrived === 0 ? 0 : Math.max(subtotal - pending.amount, 0),
    /** Held back while a mark is in the air, as it belongs to the whole cart */
    discount: pending.count === 0 ? (discount?.amount ?? 0) : 0,
  };
}

"use client";

import { Minus, Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Ticker } from "@/components/ui/ticker";
import { ordering } from "@/config/ordering";
import { addToCart } from "@/lib/add-to-cart";
import { cart, useProductQuantity } from "@/lib/cart";
import { announce } from "@/lib/overlays";
import type { Product } from "@/lib/types";

/** Longer than the gap between rapid taps */
const SETTLE_MS = 400;

const step =
  "flex items-center justify-center transition-[color,background-color,scale] duration-150 active:scale-90 hover:bg-foreground/10 disabled:cursor-not-allowed disabled:text-control";

/**
 * "Add" that becomes minus / quantity / plus once the product is in the cart.
 * Both faces share one box, so swapping them never moves the card.
 *
 * What you see switches at once, but what you can press switches only after the
 * tapping stops. Otherwise the second tap of a quick double tap on "Add" would
 * land on the minus that has just appeared under the finger, and undo the first.
 */
export function AddControl({ product, className = "" }: { product: Product; className?: string }) {
  const root = useRef<HTMLDivElement>(null);
  const quantity = useProductQuantity(product.id);
  const inCart = quantity > 0;
  const [stepperLive, setStepperLive] = useState(inCart);

  useEffect(() => {
    const timer = setTimeout(() => {
      const hadFocus = root.current?.contains(document.activeElement);
      flushSync(() => setStepperLive(inCart));
      const next = root.current?.querySelector<HTMLElement>(":scope > :not([inert])");
      if (hadFocus && next && !next.contains(document.activeElement)) {
        (next.querySelector<HTMLElement>("[data-plus]") ?? next).focus({ preventScroll: true });
      }
    }, SETTLE_MS);
    return () => clearTimeout(timer);
  }, [inCart, quantity]);

  const add = (origin: Element) =>
    addToCart(
      product,
      { variantId: null, addOnIds: [], quantity: 1, instructions: "" },
      origin,
    );

  const removeOne = () => {
    if (!inCart) return;
    cart.removeOne(product.id);
    announce(`${product.name} removed. ${cart.quantityOf(product.id)} in cart.`);
  };

  return (
    <div ref={root} className={`add-control relative z-10 h-11 ${className}`} data-in-cart={inCart || undefined}>
      <button
        type="button"
        inert={stepperLive}
        onClick={(e) => add(e.currentTarget)}
        aria-label={`Add ${product.name} to cart`}
        className="add-face flex items-center justify-center gap-2 rounded-sm bg-primary text-sm font-semibold text-background select-none hover:bg-hover active:scale-[0.96]"
      >
        <Plus size={18} strokeWidth={2.5} aria-hidden />
        Add
      </button>
      <div
        role="group"
        inert={!stepperLive}
        aria-label={`Quantity of ${product.name}`}
        className="step-face grid grid-cols-[minmax(0,2.75rem)_1fr_minmax(0,2.75rem)] overflow-hidden rounded-sm border border-primary bg-background select-none"
      >
        <button type="button" className={step} onClick={removeOne} aria-label={`Remove one ${product.name}`}>
          <Minus size={18} strokeWidth={2.5} aria-hidden />
        </button>
        <span className="flex items-center justify-center font-bold tabular-nums">
          <Ticker value={quantity} />
        </span>
        <button
          type="button"
          data-plus
          className={`${step} text-primary`}
          onClick={(e) => add(e.currentTarget)}
          disabled={quantity >= ordering.maxQuantityPerItem}
          aria-label={`Add one more ${product.name}`}
        >
          <Plus size={18} strokeWidth={2.5} aria-hidden />
        </button>
      </div>
    </div>
  );
}

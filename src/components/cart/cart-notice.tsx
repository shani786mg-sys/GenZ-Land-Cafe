"use client";

import { button } from "@/components/ui/button";
import { cart, useCart } from "@/lib/cart";
import { formatPrice } from "@/lib/pricing";

/** Tells the customer what changed since they filled the cart, until they say OK. */
export function CartNotice({ className = "" }: { className?: string }) {
  const { lines, repriced, dropped } = useCart();
  if (repriced.length === 0 && dropped.length === 0) return null;

  const review = () => {
    cart.acknowledge(
      new Map(lines.map((l) => [l.item.id, l.unitPrice])),
      new Set(dropped.map((d) => d.item.id)),
    );
  };

  return (
    <div
      id="cart-notice"
      role="status"
      tabIndex={-1}
      className={`rounded-md border border-primary p-4 ${className}`}
    >
      <p className="font-bold">Your cart has changed</p>
      <ul className="mt-1 space-y-1 text-sm text-muted">
        {dropped.map((d) => (
          <li key={d.item.id}>{d.name} can&apos;t be ordered right now, so it isn&apos;t in your total.</li>
        ))}
        {repriced.map((l) => (
          <li key={l.item.id}>
            {l.product.name} is now {formatPrice(l.unitPrice)}. It was {formatPrice(l.item.seenPrice ?? 0)}.
          </li>
        ))}
      </ul>
      <button type="button" onClick={review} className={button("outline", "sm", "mt-3")}>
        {dropped.length > 0 ? "Continue without it" : "OK"}
      </button>
    </div>
  );
}

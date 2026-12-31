"use client";

import Link from "next/link";
import { CartLines } from "@/components/cart/cart-lines";
import { CartNotice } from "@/components/cart/cart-notice";
import { EmptyCart } from "@/components/cart/empty-cart";
import { OrderTotals } from "@/components/cart/order-totals";
import { OrderPreferencesForm } from "@/components/ordering/order-preferences-form";
import { button } from "@/components/ui/button";
import { useCart } from "@/lib/cart";
import { useDeliveryZone, usePreferences } from "@/lib/preferences";
import { useQuote } from "@/lib/quote";
import { useHydrated } from "@/lib/store";

export function CartPage() {
  const hydrated = useHydrated();
  const { lines, subtotal, discount } = useCart();
  const { mode } = usePreferences();
  useQuote(lines, mode, useDeliveryZone()?.id ?? null);

  if (!hydrated) {
    return (
      <div className="wrap min-h-[50svh]" role="status">
        <span className="text-muted">Loading your cart…</span>
      </div>
    );
  }

  if (lines.length === 0) {
    return (
      <div className="wrap min-h-[50svh]">
        <CartNotice className="mb-8 max-w-xl" />
        <EmptyCart />
      </div>
    );
  }

  return (
    <div className="wrap grid gap-8 pb-16 lg:grid-cols-[1fr_24rem] lg:gap-14">
      <section aria-labelledby="items-title" className="border-t border-border">
        <h2 id="items-title" className="sr-only">
          Items
        </h2>
        <CartNotice className="mt-5" />
        <CartLines lines={lines} />
        <Link href="/menu" className={button("outline", "sm", "mt-2")}>
          Add more items
        </Link>
      </section>
      <aside className="h-fit space-y-6 rounded-md bg-surface p-5 lg:sticky lg:top-28">
        <OrderPreferencesForm layout="stacked" />
        <OrderTotals subtotal={subtotal} discount={discount} />
        <Link href="/checkout" className={button("primary", "lg", "w-full")}>
          Proceed to checkout
        </Link>
      </aside>
    </div>
  );
}

"use client";

import { ChevronRight, ShoppingBag } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Ticker } from "@/components/ui/ticker";
import { useArrivedCart } from "@/lib/add-to-cart";
import { formatPrice } from "@/lib/pricing";

/** Slides in when the first item lands and out when the cart empties. */
export function MobileCartBar() {
  const pathname = usePathname();
  const { count, subtotal, discount } = useArrivedCart();
  const open = count > 0;

  if (pathname === "/cart" || pathname === "/checkout") return null;

  return (
    <>
      {/* Keeps the end of the page clear of the fixed bar */}
      {open && <div className="h-24 lg:hidden" aria-hidden />}
      <section
        aria-label="Cart"
        inert={!open}
        data-cart-target="bar"
        data-open={open || undefined}
        className="cart-bar pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background px-4 pt-3 lg:hidden"
      >
        <Link
          href="/cart"
          className="flex min-h-14 items-center gap-3 rounded-sm bg-primary py-1.5 pr-3 pl-1.5 text-background transition-[scale] duration-150 active:scale-[0.98]"
        >
          {/* Dark, so the yellow and white GZ mark stays readable as it lands */}
          <span
            data-cart-icon
            className="relative flex size-11 shrink-0 items-center justify-center rounded-sm bg-background text-primary"
          >
            <span data-cart-ring aria-hidden className="cart-ring rounded-sm" />
            <ShoppingBag size={22} aria-hidden />
          </span>
          <span className="min-w-0 flex-1 leading-tight">
            <span className="block text-sm font-semibold">
              <Ticker value={count} /> {count === 1 ? "item" : "items"}
              {discount > 0 && `, ${formatPrice(discount)} off`}
            </span>
            <Ticker value={subtotal - discount} format={formatPrice} className="price text-lg" />
          </span>
          <span className="flex items-center gap-1 font-bold">
            View Cart
            <ChevronRight size={20} strokeWidth={2.5} aria-hidden />
          </span>
        </Link>
      </section>
    </>
  );
}

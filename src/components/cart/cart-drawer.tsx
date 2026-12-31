"use client";

import Link from "next/link";
import { CartLines } from "@/components/cart/cart-lines";
import { CartNotice } from "@/components/cart/cart-notice";
import { EmptyCart } from "@/components/cart/empty-cart";
import { OrderTotals } from "@/components/cart/order-totals";
import { button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { useCart } from "@/lib/cart";
import { closeOverlay } from "@/lib/overlays";

export function CartDrawer() {
  const { lines, count, subtotal, discount } = useCart();

  return (
    <Sheet title={count > 0 ? `Your cart (${count})` : "Your cart"} side="full" onClose={closeOverlay}>
      {lines.length === 0 ? (
        <div className="flex flex-1 flex-col justify-center p-5">
          <CartNotice className="mb-6" />
          <EmptyCart onLeave={closeOverlay} />
        </div>
      ) : (
        <>
          <div className="min-h-0 flex-1 overflow-x-clip overflow-y-auto overscroll-contain px-5">
            <CartNotice className="mt-5" />
            <CartLines lines={lines} />
          </div>
          <div className="pb-safe shrink-0 border-t border-border px-5 pt-4">
            <OrderTotals subtotal={subtotal} discount={discount} />
            <div className="mt-4 grid grid-cols-[auto_1fr] gap-3">
              <Link href="/cart" onClick={closeOverlay} className={button("outline")}>
                View cart
              </Link>
              <Link href="/checkout" onClick={closeOverlay} className={button()}>
                Proceed to checkout
              </Link>
            </div>
          </div>
        </>
      )}
    </Sheet>
  );
}

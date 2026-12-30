"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { CartDrawer } from "@/components/cart/cart-drawer";
import { useCatalog } from "@/components/catalog-provider";
import { MobileNav } from "@/components/layout/mobile-nav";
import { OrderPreferencesForm } from "@/components/ordering/order-preferences-form";
import { ProductCustomizer } from "@/components/product/product-customizer";
import { Announcer } from "@/components/ui/announcer";
import { button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { closeOverlay, useOverlay } from "@/lib/overlays";

function ActiveOverlay() {
  const overlay = useOverlay();
  const { getProduct } = useCatalog();
  if (!overlay) return null;

  switch (overlay.type) {
    case "cart":
      return <CartDrawer />;
    case "nav":
      return <MobileNav />;
    case "preferences":
      return (
        <Sheet title="Delivery or pickup" side="bottom" width="30rem" onClose={closeOverlay}>
          <div className="pb-safe px-5 pt-5">
            <OrderPreferencesForm
              layout="stacked"
              action={
                <button type="button" onClick={closeOverlay} className={button()}>
                  Done
                </button>
              }
            />
          </div>
        </Sheet>
      );
    case "product": {
      const product = getProduct(overlay.productId);
      if (!product) return null;
      return (
        <ProductCustomizer
          key={`${overlay.productId}:${overlay.editId ?? ""}`}
          product={product}
          editId={overlay.editId}
        />
      );
    }
  }
}

export function Overlays() {
  const pathname = usePathname();
  useEffect(() => closeOverlay, [pathname]);

  return (
    <>
      <ActiveOverlay />
      <Announcer />
    </>
  );
}

import type { ReactNode } from "react";
import { MobileCartBar } from "@/components/cart/mobile-cart-bar";
import { CatalogProvider } from "@/components/catalog-provider";
import { Overlays } from "@/components/layout/overlays";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { getStorefront } from "@/server/menu";

/** The header, footer and cart around every customer page. */
export async function SiteShell({ children }: { children: ReactNode }) {
  return (
    <CatalogProvider data={await getStorefront()}>
      <SiteHeader />
      <main id="main" className="flex-1">
        {children}
      </main>
      <SiteFooter />
      <MobileCartBar />
      <Overlays />
    </CatalogProvider>
  );
}

import type { Metadata, Viewport } from "next";
import { Barlow_Condensed, Manrope } from "next/font/google";
import type { ReactNode } from "react";
import { CatalogProvider } from "@/components/catalog-provider";
import { MobileCartBar } from "@/components/cart/mobile-cart-bar";
import { Overlays } from "@/components/layout/overlays";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { site } from "@/config/site";
import { getStorefront } from "@/server/menu";
import "./globals.css";

const barlow = Barlow_Condensed({
  subsets: ["latin"],
  weight: ["700", "800"],
  variable: "--font-barlow",
});

const manrope = Manrope({ subsets: ["latin"], variable: "--font-manrope" });

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: { default: `${site.name} | Order food online in Kahna Nau, Lahore`, template: `%s | ${site.name}` },
  description: site.description,
  applicationName: site.name,
};

export const viewport: Viewport = {
  themeColor: "#10100E",
  colorScheme: "dark",
};

/** Pages are rebuilt in the background at most once a minute. Checkout reads live data. */
export const revalidate = 60;

export default async function RootLayout({ children }: { children: ReactNode }) {
  const storefront = await getStorefront();
  return (
    <html lang="en" className={`${barlow.variable} ${manrope.variable}`} data-scroll-behavior="smooth">
      <body className="flex min-h-svh flex-col">
        <a
          href="#main"
          className="sr-only z-50 rounded-sm bg-primary px-4 py-3 font-semibold text-background focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
        >
          Skip to content
        </a>
        <CatalogProvider data={storefront}>
        <SiteHeader />
        <main id="main" className="flex-1">
          {children}
        </main>
        <SiteFooter />
        <MobileCartBar />
        <Overlays />
        </CatalogProvider>
      </body>
    </html>
  );
}

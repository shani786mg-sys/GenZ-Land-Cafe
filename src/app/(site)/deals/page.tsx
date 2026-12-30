import type { Metadata } from "next";
import { ProductGrid } from "@/components/product/product-grid";
import { PageIntro } from "@/components/ui/page-intro";
import { StatusPage } from "@/components/ui/status-page";
import { pageMetadata } from "@/lib/metadata";
import { getCatalog } from "@/server/menu";

export async function generateMetadata(): Promise<Metadata> {
  return pageMetadata({
    title: "Deals",
    description: "Current deals and combos at GenZ Land Café, Kahna Nau, Lahore.",
    path: "/deals",
    index: (await getCatalog()).activeDeals.length > 0,
  });
}

export default async function DealsPage() {
  const { activeDeals: deals } = await getCatalog();

  if (deals.length === 0) {
    return (
      <StatusPage title="No deals running right now">
        <p>When the café launches one, it will be listed here with its full price.</p>
      </StatusPage>
    );
  }

  return (
    <>
      <PageIntro title="Deals" />
      <div className="wrap pb-20">
        <ProductGrid products={deals.map((d) => d.product)} headingLevel="h2" animate />
      </div>
    </>
  );
}

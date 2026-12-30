import { ProductGrid } from "@/components/product/product-grid";
import { getCatalog } from "@/server/menu";

/** Renders nothing until an approved deal is active. */
export async function DealsSection() {
  const { activeDeals: deals } = await getCatalog();
  if (deals.length === 0) return null;

  return (
    <section aria-labelledby="deals-title" className="wrap reveal pt-12 lg:pt-16">
      <h2 id="deals-title" className="display-heading mb-6 lg:mb-8">
        Deals
      </h2>
      <ProductGrid products={deals.map((d) => d.product)} />
    </section>
  );
}

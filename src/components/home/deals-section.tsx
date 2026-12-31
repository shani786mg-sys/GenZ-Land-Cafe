"use client";

import { useCatalog } from "@/components/catalog-provider";
import { DealCard } from "@/components/deals/deal-card";
import { ProductGrid } from "@/components/product/product-grid";

/** Renders nothing until a deal is running. */
export function DealsSection() {
  const { activeDeals, getProduct } = useCatalog();
  if (activeDeals.length === 0) return null;
  const combos = activeDeals.flatMap((d) => (d.productId && getProduct(d.productId)) || []);
  const discounts = activeDeals.filter((d) => d.kind !== "combo");

  return (
    <section aria-labelledby="deals-title" className="wrap reveal pt-12 lg:pt-16">
      <h2 id="deals-title" className="display-heading mb-6 lg:mb-8">
        Deals
      </h2>
      <div className="space-y-4">
        {discounts.length > 0 && (
          <ul className="grid gap-4 lg:grid-cols-2">
            {discounts.map((deal) => (
              <li key={deal.id}>
                <DealCard
                  deal={deal}
                  href={deal.productIds ? `/deals#${deal.id}` : "/menu"}
                  action={deal.productIds ? "See the items" : "Browse the menu"}
                />
              </li>
            ))}
          </ul>
        )}
        {combos.length > 0 && <ProductGrid products={combos} />}
      </div>
    </section>
  );
}

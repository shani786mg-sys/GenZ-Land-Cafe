"use client";

import { useCatalog } from "@/components/catalog-provider";
import { DealCard, dealTerms } from "@/components/deals/deal-card";
import { ProductGrid } from "@/components/product/product-grid";
import { PageIntro } from "@/components/ui/page-intro";
import { StatusPage } from "@/components/ui/status-page";
import type { Product } from "@/lib/types";

/** Reads the live menu, so a deal leaves an open page when it ends. */
export function DealsList() {
  const { activeDeals, getProduct } = useCatalog();
  const find = (ids: string[]) => ids.map(getProduct).filter((p): p is Product => p !== undefined);
  const combos = find(activeDeals.flatMap((d) => d.productId ?? []));
  const orderWide = activeDeals.filter((d) => d.kind !== "combo" && d.productIds === null);

  if (activeDeals.length === 0)
    return (
      <StatusPage title="No deals running right now">
        <p>When the café launches one, it will be listed here with its full price.</p>
      </StatusPage>
    );

  return (
    <>
      <PageIntro title="Deals" />
      <div className="wrap space-y-12 pb-20">
        {orderWide.length > 0 && (
          <section aria-labelledby="order-deals">
            <h2 id="order-deals" className="display-heading mb-4">
              Off your order
            </h2>
            <ul className="grid gap-4 lg:grid-cols-2">
              {orderWide.map((deal) => (
                <li key={deal.id}>
                  <DealCard deal={deal} href="/menu" action="Browse the menu" />
                </li>
              ))}
            </ul>
          </section>
        )}
        {combos.length > 0 && (
          <section aria-labelledby="combos">
            <h2 id="combos" className="display-heading mb-4">
              Combos
            </h2>
            <ProductGrid products={combos} />
          </section>
        )}
        {activeDeals.map(
          (deal) =>
            deal.productIds && (
              <section key={deal.id} id={deal.id} aria-labelledby={`${deal.id}-title`} className="scroll-mt-28">
                <h2 id={`${deal.id}-title`} className="display-heading">
                  {deal.title}
                </h2>
                {deal.description && <p className="mt-2 max-w-[60ch] text-muted">{deal.description}</p>}
                <p className="mt-1 mb-4 font-semibold text-success">{dealTerms(deal).join(" · ")}</p>
                <ProductGrid products={find(deal.productIds)} />
              </section>
            ),
        )}
        <p className="text-sm text-muted">
          Offers can&apos;t be combined. Your order gets whichever one saves the most.
        </p>
      </div>
    </>
  );
}

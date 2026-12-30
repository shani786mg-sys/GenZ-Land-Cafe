"use client";

import { AddControl } from "@/components/product/add-control";
import { ProductImage } from "@/components/product/product-image";
import { button } from "@/components/ui/button";
import { Ticker } from "@/components/ui/ticker";
import { useProductQuantity } from "@/lib/cart";
import { requiresChoice } from "@/lib/catalog";
import { openOverlay } from "@/lib/overlays";
import { formatPrice } from "@/lib/pricing";
import type { Product } from "@/lib/types";

/** Both controls are the same size, so every card in a row lines up. */
const action = "w-full shrink-0 @[17rem]:w-33";

/** Products with sizes are added in the dialog, so the card only reports them. */
function InCartTag({ productId }: { productId: string }) {
  const quantity = useProductQuantity(productId);
  return (
    <p className="in-cart-tag" data-show={quantity > 0 || undefined} aria-hidden={quantity === 0}>
      <Ticker value={quantity} /> in cart
    </p>
  );
}

/** The one line under the name: verified wording only. */
function detail(product: Product): string {
  if (product.description) return product.description;
  const label = product.categoryLabel;
  return product.serving ? `${label} · ${product.serving}` : label;
}

export function ProductCard({
  product,
  headingLevel: Heading = "h3",
}: {
  product: Product;
  headingLevel?: "h2" | "h3";
}) {
  const choice = requiresChoice(product);
  const choiceName = product.variantLabel?.toLowerCase();
  const open = () => openOverlay({ type: "product", productId: product.id });

  return (
    <article className="group @container relative flex h-full flex-col rounded-md border border-border bg-surface transition-[translate,border-color,box-shadow] duration-300 ease-out hover:-translate-y-1 hover:border-primary/55 hover:shadow-[0_20px_32px_-18px_rgb(0_0_0/0.9)]">
      <div className="relative m-3 aspect-[5/4] transition-transform duration-500 ease-out group-hover:scale-[1.05] sm:m-4">
        <ProductImage
          product={product}
          sizes="(min-width: 80rem) 280px, (min-width: 48rem) 30vw, 45vw"
        />
      </div>

      {choice && <InCartTag productId={product.id} />}

      <div className="flex flex-1 flex-col px-3 pb-3 sm:px-4 sm:pb-4">
        <Heading className="text-base leading-snug font-bold text-balance sm:text-lg">
          <button type="button" onClick={open} className="text-left after:absolute after:inset-0">
            {product.name}
          </button>
        </Heading>
        <p className="mt-0.5 text-sm text-muted">{detail(product)}</p>

        <div className="mt-auto flex flex-col gap-2.5 pt-3 @[17rem]:flex-row @[17rem]:items-center @[17rem]:justify-between">
          <p className="price text-lg">
            {choice && <span className="text-sm font-medium text-muted">From </span>}
            {formatPrice(product.basePrice)}
          </p>
          {!product.available ? (
            <span className="text-sm font-semibold text-muted">Sold out</span>
          ) : choice ? (
            <button
              type="button"
              onClick={open}
              className={button("primary", "sm", `relative z-10 px-2! ${action}`)}
              aria-label={`Choose ${choiceName} for ${product.name}`}
            >
              Choose {choiceName}
            </button>
          ) : (
            <AddControl product={product} className={action} />
          )}
        </div>
      </div>
    </article>
  );
}

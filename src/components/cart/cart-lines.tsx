"use client";

import { Pencil, Trash2 } from "lucide-react";
import { useRef } from "react";
import { ProductImage } from "@/components/product/product-image";
import { iconButton } from "@/components/ui/button";
import { QuantityStepper } from "@/components/ui/quantity-stepper";
import { Ticker } from "@/components/ui/ticker";
import { cart, type CartLine } from "@/lib/cart";
import { useListMotion } from "@/lib/list-motion";
import { announce, openOverlay } from "@/lib/overlays";
import { formatPrice } from "@/lib/pricing";

/** "Ice shake · Large 13" · Extra cheese" */
export function lineDetail({ product, variant, addOns }: CartLine): string {
  return [
    product.categoryLabel === product.name ? null : product.categoryLabel,
    variant && [variant.name, variant.detail].filter(Boolean).join(" "),
    ...addOns.map((a) => a.name),
    product.includes.map((i) => `${i.quantity} × ${i.name}`).join(", "),
  ]
    .filter(Boolean)
    .join(" · ");
}

export function CartLines({ lines }: { lines: CartLine[] }) {
  const list = useRef<HTMLUListElement>(null);
  useListMotion(list, lines.map((l) => l.item.id).join("\n"));

  const remove = ({ item, product }: CartLine, row: Element | null) => {
    // Keyboard focus moves to the neighbouring row, or to the empty message.
    const neighbour = row?.nextElementSibling ?? row?.previousElementSibling;
    neighbour?.querySelector<HTMLElement>("[data-remove]")?.focus({ preventScroll: true });
    cart.remove(item.id);
    announce(`${product.name} removed from cart.`);
    if (!neighbour) {
      requestAnimationFrame(() =>
        document.querySelector<HTMLElement>("[data-empty-cart]")?.focus({ preventScroll: true }),
      );
    }
  };

  return (
    <ul ref={list} className="relative divide-y divide-border">
      {lines.map((line) => {
        const { item, product } = line;
        return (
          <li key={item.id} data-row={item.id} className="flex gap-3 py-5 min-[23rem]:gap-4">
            <ProductImage
              product={product}
              sizes="(min-width: 23rem) 80px, 64px"
              showLabel={false}
              className="w-16 shrink-0 self-start rounded-sm border border-border min-[23rem]:w-20"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-3">
                <h3 className="leading-snug font-bold">{product.name}</h3>
                <Ticker value={line.lineTotal} format={formatPrice} className="price" />
              </div>
              <p className="text-sm text-muted">{lineDetail(line)}</p>
              {item.instructions && (
                <p className="mt-1 text-sm break-words text-muted">“{item.instructions}”</p>
              )}
              <div className="mt-3 flex items-center justify-between">
                <QuantityStepper
                  value={item.quantity}
                  onChange={(q) => cart.setQuantity(item.id, q)}
                  label={product.name}
                />
                <div className="-mr-2 flex">
                  <button
                    type="button"
                    className={iconButton}
                    aria-label={`Edit ${product.name}`}
                    onClick={() =>
                      openOverlay({ type: "product", productId: product.id, editId: item.id })
                    }
                  >
                    <Pencil size={18} aria-hidden />
                  </button>
                  <button
                    type="button"
                    className={iconButton}
                    aria-label={`Remove ${product.name}`}
                    data-remove
                    onClick={(e) => remove(line, e.currentTarget.closest("li"))}
                  >
                    <Trash2 size={18} aria-hidden />
                  </button>
                </div>
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

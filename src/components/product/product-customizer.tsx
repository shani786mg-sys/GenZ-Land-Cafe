"use client";

import { Check } from "lucide-react";
import { usePathname } from "next/navigation";
import { useId, useRef, useState, type CSSProperties } from "react";
import { useCatalog } from "@/components/catalog-provider";
import { OfferNote, WasPrice } from "@/components/product/offer-price";
import { ProductImage } from "@/components/product/product-image";
import { button } from "@/components/ui/button";
import { QuantityStepper } from "@/components/ui/quantity-stepper";
import { Sheet } from "@/components/ui/sheet";
import { Ticker } from "@/components/ui/ticker";
import { ordering } from "@/config/ordering";
import { addToCart } from "@/lib/add-to-cart";
import { cart } from "@/lib/cart";
import { announce, closeOverlay, openOverlay } from "@/lib/overlays";
import { formatPrice, unitPrice } from "@/lib/pricing";
import type { Product } from "@/lib/types";

export function ProductCustomizer({ product, editId }: { product: Product; editId?: string }) {
  const pathname = usePathname();
  const [editing] = useState(() => (editId ? cart.find(editId) : undefined));
  const [variantId, setVariantId] = useState(editing?.variantId ?? null);
  const [addOnIds, setAddOnIds] = useState<string[]>(editing?.addOnIds ?? []);
  const [quantity, setQuantity] = useState(editing?.quantity ?? 1);
  const [instructions, setInstructions] = useState(editing?.instructions ?? "");
  const [error, setError] = useState(false);
  const variantsRef = useRef<HTMLFieldSetElement>(null);
  const uid = useId();

  const choiceName = product.variantLabel?.toLowerCase() ?? "option";
  const variantIndex = product.variants.findIndex((v) => v.id === variantId);
  const optionCount = product.variants.length;
  const cols = optionCount === 4 ? 2 : Math.min(Math.max(optionCount, 1), 3);
  const place = Math.max(variantIndex, 0);
  // A bigger size looks bigger. Portions keep one scale: more pieces, not larger ones.
  const artScale =
    product.type === "size" && variantIndex >= 0
      ? 1 - (optionCount - 1 - variantIndex) * Math.min(0.12, 0.4 / Math.max(optionCount - 1, 1))
      : 1;
  const price = unitPrice(product, { variantId, addOnIds });
  const { offerFor } = useCatalog();
  const offer = offerFor(product, price ?? product.basePrice);

  // Editing from the drawer returns to it. The cart page is already underneath.
  const close = () =>
    editing && pathname !== "/cart" ? openOverlay({ type: "cart" }) : closeOverlay();

  const submit = (origin: Element) => {
    if (price === null) {
      setError(true);
      variantsRef.current?.scrollIntoView({ block: "center" });
      variantsRef.current?.querySelector("input")?.focus({ preventScroll: true });
      return;
    }
    const options = { variantId, addOnIds, quantity, instructions };
    if (editing) {
      cart.replace(editing.id, { ...options, productId: product.id }, price);
      announce(`${product.name} updated.`);
    } else {
      addToCart(product, options, origin);
    }
    close();
  };

  return (
    <Sheet title={product.name} side="bottom" onClose={close} hideHeader>
      <div className="grid min-h-0 flex-1 overflow-y-auto overscroll-contain md:grid-cols-2 md:overflow-hidden">
        <div className="relative h-[clamp(9rem,26svh,14rem)] bg-background md:h-auto md:min-h-[min(32rem,85dvh)]">
          <div className="rise absolute inset-3 grid place-items-center [container-type:size] md:inset-6">
            <div className="size-art w-[min(100cqw,100cqh)]" style={{ "--size": artScale } as CSSProperties}>
              <ProductImage product={product} sizes="(min-width: 48rem) 400px, 24svh" />
            </div>
          </div>
        </div>

        <div className="flex min-h-0 flex-col">
          <div className="flex-1 space-y-6 p-5 md:overflow-y-auto md:p-7">
            <div className="md:pr-10">
              <p className="text-sm text-muted">{product.categoryLabel}</p>
              <p aria-hidden className="display-heading mt-1 text-balance">
                {product.name}
              </p>
              {product.serving && <p className="mt-2 text-muted">{product.serving}</p>}
              {product.description && <p className="mt-2 text-muted">{product.description}</p>}
              <p className="price mt-3 text-xl text-primary">
                {price === null && "From "}
                <Ticker value={offer?.price ?? price ?? product.basePrice} format={formatPrice} /> <WasPrice offer={offer} />
              </p>
              <OfferNote offer={offer} />
            </div>

            {product.includes.length > 0 && (
              <div>
                <h3 className="font-bold">What&apos;s included</h3>
                <ul className="mt-2 space-y-1 text-muted">
                  {product.includes.map((part) => (
                    <li key={part.productId}>
                      {part.quantity} × {part.name}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {product.variants.length > 0 && (
              <fieldset
                ref={variantsRef}
                aria-describedby={error ? `${uid}-error` : undefined}
                aria-invalid={error || undefined}
              >
                <legend className="mb-3 flex w-full items-baseline justify-between font-bold">
                  {product.variantLabel}
                  {variantIndex >= 0 ? (
                    <span className="flex items-center gap-1 text-sm font-medium text-success">
                      <Check size={16} strokeWidth={3} aria-hidden />
                      {product.variants[variantIndex]?.name}
                    </span>
                  ) : (
                    <span className={`text-sm font-medium ${error ? "text-danger" : "text-muted"}`}>
                      Required
                    </span>
                  )}
                </legend>
                <div
                  className="relative isolate grid auto-rows-fr gap-2"
                  style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
                >
                  <span
                    aria-hidden
                    className="option-highlight"
                    data-show={variantIndex >= 0 || undefined}
                    style={
                      {
                        "--cols": cols,
                        "--rows": Math.ceil(optionCount / cols),
                        "--col": place % cols,
                        "--row": Math.floor(place / cols),
                      } as CSSProperties
                    }
                  />
                  {product.variants.map((variant) => (
                    <label
                      key={variant.id}
                      className={`relative flex flex-col rounded-sm border p-3 transition-[color,border-color,scale] duration-200 active:scale-[0.97] has-checked:border-transparent has-checked:text-background has-disabled:text-control has-focus-visible:outline-2 has-focus-visible:outline-offset-3 has-focus-visible:outline-primary ${
                        error ? "border-danger" : "border-control hover:border-foreground"
                      }`}
                    >
                      <input
                        type="radio"
                        name={`${uid}-variant`}
                        value={variant.id}
                        checked={variantId === variant.id}
                        disabled={!variant.available}
                        onChange={() => {
                          setVariantId(variant.id);
                          setError(false);
                        }}
                        className="absolute inset-0 appearance-none opacity-0"
                      />
                      <span className="font-bold break-words">{variant.name}</span>
                      <span className="text-sm">{variant.detail}</span>
                      <span className="price mt-2">
                        {variant.available ? formatPrice(offerFor(product, variant.price)?.price ?? variant.price) : "Sold out"}
                      </span>
                    </label>
                  ))}
                </div>
                {error && (
                  <p id={`${uid}-error`} role="alert" className="mt-2 text-sm text-danger">
                    Choose a {choiceName} to continue.
                  </p>
                )}
              </fieldset>
            )}

            {product.addOns.length > 0 && (
              <fieldset>
                <legend className="mb-2 font-bold">Add-ons</legend>
                {product.addOns.map((addOn) => (
                  <label
                    key={addOn.id}
                    className="flex min-h-12 cursor-pointer items-center gap-3 border-b border-border"
                  >
                    <input
                      type="checkbox"
                      checked={addOnIds.includes(addOn.id)}
                      onChange={(e) =>
                        setAddOnIds((ids) =>
                          e.target.checked
                            ? [...ids, addOn.id]
                            : ids.filter((id) => id !== addOn.id),
                        )
                      }
                      className="size-5 accent-primary"
                    />
                    <span className="flex-1">{addOn.name}</span>
                    <span className="price">+{formatPrice(addOn.price)}</span>
                  </label>
                ))}
              </fieldset>
            )}

            <div>
              <label htmlFor={`${uid}-notes`} className="font-bold">
                Special instructions
                <span className="ml-2 text-sm font-medium text-muted">Optional</span>
              </label>
              <textarea
                id={`${uid}-notes`}
                rows={2}
                maxLength={ordering.maxInstructionsLength}
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                className="mt-2 block w-full resize-none rounded-sm border border-control bg-background p-3 text-base"
              />
            </div>
          </div>

          <div className="pb-safe sticky bottom-0 flex items-center gap-3 border-t border-border bg-surface px-5 pt-4 md:static md:px-7">
            <QuantityStepper value={quantity} onChange={setQuantity} label={product.name} />
            <button
              type="button"
              onClick={(e) => submit(e.currentTarget)}
              disabled={!product.available}
              className={button("primary", "md", "min-w-0 flex-1 justify-between! px-4!")}
            >
              {!product.available ? (
                <span className="mx-auto">Sold out</span>
              ) : price === null ? (
                <span className="mx-auto">Choose a {choiceName}</span>
              ) : (
                <>
                  <span>{editing ? "Update" : "Add to cart"}</span>
                  <Ticker value={(offer?.price ?? price) * quantity} format={formatPrice} className="price" />
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </Sheet>
  );
}

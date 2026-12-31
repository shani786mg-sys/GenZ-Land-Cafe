"use client";

import Image from "next/image";
import Link from "next/link";
import { useId, useState } from "react";
import pizza from "@/assets/hero/classic-pizza.webp";
import { useCatalog } from "@/components/catalog-provider";
import { button } from "@/components/ui/button";
import { formatPrice } from "@/lib/pricing";
import type { Product } from "@/lib/types";

/**
 * Sizes and lowest prices come straight from the catalog. A size without a
 * measurement in inches can't be drawn to scale, so it is left out.
 */
function sizesOf(pizzas: Product[]) {
  const all = pizzas.filter((p) => p.type === "size").flatMap((p) => p.variants);
  return [...new Map(all.map((v) => [v.id, v])).values()]
    .map((variant) => ({
      ...variant,
      inches: Number.parseFloat(variant.detail ?? ""),
      from: Math.min(...all.filter((v) => v.id === variant.id).map((v) => v.price)),
    }))
    .filter((s) => s.inches > 0)
    .sort((a, b) => a.inches - b.inches);
}

/** The pizza is drawn to scale for the size picked. */
export function SizePicker() {
  const sizes = sizesOf(useCatalog().getProductsByCategory("classic-pizzas"));
  const largest = Math.max(...sizes.map((s) => s.inches));
  const name = useId();
  const [selected, setSelected] = useState(sizes.at(-1)?.id);
  const size = sizes.find((s) => s.id === selected) ?? sizes.at(-1);
  if (!size || sizes.length < 2) return null;

  return (
    <section aria-labelledby="size-title" className="overflow-hidden">
      <div className="wrap reveal grid items-center gap-2 py-12 lg:grid-cols-[1fr_1.1fr] lg:gap-12 lg:py-16">
        <div className="order-2 lg:order-1">
          <h2 id="size-title" className="display-title">
            How hungry
            <br />
            are you?
          </h2>
          <fieldset className="mt-6 max-w-lg">
            <legend className="mb-3 text-lg text-muted">Classic pizzas, shown to scale</legend>
            <div
              className="grid gap-2"
              style={{ gridTemplateColumns: `repeat(${sizes.length === 4 ? 2 : Math.min(sizes.length, 3)}, minmax(0, 1fr))` }}
            >
              {sizes.map((s) => (
                <label
                  key={s.id}
                  className="relative flex flex-col rounded-sm border border-control p-3 transition-colors duration-200 hover:border-foreground has-checked:border-primary has-checked:bg-primary has-checked:text-background has-focus-visible:outline-2 has-focus-visible:outline-offset-3 has-focus-visible:outline-primary"
                >
                  <input
                    type="radio"
                    name={name}
                    value={s.id}
                    checked={size.id === s.id}
                    onChange={() => setSelected(s.id)}
                    className="absolute inset-0 appearance-none opacity-0"
                  />
                  <span className="font-bold">{s.name}</span>
                  <span className="text-sm">{s.detail}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
            <p className="text-lg">
              From{" "}
              <span key={size.from} className="price pop inline-block text-3xl text-primary">
                {formatPrice(size.from)}
              </span>
            </p>
            <Link href="/menu/classic-pizzas" className={button("primary", "lg")}>
              Pick your pizza
            </Link>
          </div>
        </div>

        <div className="order-1 mx-auto w-full max-w-md lg:order-2 lg:max-w-xl">
          <div
            className="relative isolate transition-transform duration-500 ease-[cubic-bezier(0.34,1.35,0.64,1)] motion-reduce:transition-none"
            style={{ transform: `scale(${size.inches / largest})` }}
          >
            <Image
              src={pizza}
              alt="Chicken pizza with green peppers and red onion"
              sizes="(min-width: 64rem) 576px, 90vw"
              className="h-auto w-full"
            />
            <div aria-hidden className="hero-shadow" />
          </div>
        </div>
      </div>
    </section>
  );
}

"use client";

import Image from "next/image";
import Link from "next/link";
import { useRef, useState, type CSSProperties } from "react";
import { useCatalog } from "@/components/catalog-provider";
import { PlaceholderArt } from "@/components/product/placeholder-art";
import { ProductGrid } from "@/components/product/product-grid";
import { useCardImage } from "@/components/ui/use-card-image";
import { centerInScroller } from "@/lib/media";
import type { Category, CategorySlug } from "@/lib/types";

const PREVIEW_COUNT = 8;

/** The rail stays usable while its thumbnails load. */
function CategoryPhoto({ category }: { category: Category }) {
  const photo = useCardImage(category.image);
  return (
    <span
      data-pending={photo.pending || undefined}
      className="card-photo relative block aspect-square w-[82%] transition-transform duration-300 ease-out group-hover:-translate-y-1 group-hover:scale-105"
    >
      {photo.failed ? (
        <PlaceholderArt category={category.slug} className="size-full" />
      ) : (
        <Image
          key={category.image}
          src={category.image}
          alt=""
          fill
          sizes="110px"
          className="object-contain"
          onLoad={photo.onLoad}
          onError={photo.onError}
        />
      )}
    </span>
  );
}

/** Category rail plus the product shelf it controls. Starts on featured items. */
export function HomeMenu() {
  const { categories, featuredProducts, getCategory, getProductsByCategory } = useCatalog();
  const scroller = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState<CategorySlug | null>(null);
  /** Keeps the highlight where it was while it fades out */
  const [position, setPosition] = useState(0);

  const category = selected ? getCategory(selected) : undefined;
  const items = selected ? getProductsByCategory(selected) : featuredProducts;
  const shown = items.slice(0, PREVIEW_COUNT);

  const choose = (slug: CategorySlug, i: number, card: HTMLElement) => {
    setSelected(selected === slug ? null : slug);
    setPosition(i);
    if (scroller.current) centerInScroller(scroller.current, card);
  };

  return (
    <>
      <section aria-labelledby="rail-title" className="pt-10 lg:pt-14">
        <h2 id="rail-title" className="display-heading wrap mb-4 lg:mb-6">
          What are you craving?
        </h2>
        <div ref={scroller} className="wrap no-scrollbar overflow-x-auto py-1">
          <ul className="rail" style={{ "--n": categories.length } as CSSProperties}>
            <li
              role="presentation"
              aria-hidden
              className={`rail-highlight z-10 ${selected ? "" : "opacity-0"}`}
              style={{ "--i": position } as CSSProperties}
            />
            {categories.map((c, i) => (
              <li key={c.slug} className="rounded-md bg-surface">
                <button
                  type="button"
                  aria-pressed={selected === c.slug}
                  onClick={(e) => choose(c.slug, i, e.currentTarget)}
                  className="group relative z-20 flex h-full w-full flex-col items-center gap-1 rounded-md border border-border px-1.5 pt-3 pb-3 transition-[border-color,color,scale] duration-200 active:scale-[0.97] hover:border-control aria-pressed:border-transparent aria-pressed:text-background"
                >
                  <CategoryPhoto category={c} />
                  <span className="text-sm leading-tight font-semibold text-balance">{c.name}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section aria-labelledby="shelf-title" className="wrap pt-10 pb-12 lg:pt-12 lg:pb-16">
        <div className="mb-4 flex items-end justify-between gap-4 lg:mb-6">
          <h2 id="shelf-title" aria-live="polite" className="display-heading">
            {category?.name ?? "Good place to start"}
          </h2>
          {category && (
            <Link
              href={`/menu/${category.slug}`}
              className="inline-flex min-h-11 shrink-0 items-center font-semibold text-primary underline-offset-4 hover:underline"
            >
              {items.length > PREVIEW_COUNT ? `See all ${items.length}` : "Open page"}
            </Link>
          )}
        </div>
        <ProductGrid
          key={selected ?? "featured"}
          products={shown}
          layout={selected ? "menu" : "featured"}
        />
      </section>
    </>
  );
}

"use client";

import { Search, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Suspense,
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useCatalog } from "@/components/catalog-provider";
import { ProductGrid } from "@/components/product/product-grid";
import { button } from "@/components/ui/button";
import { centerInScroller } from "@/lib/media";
import type { Category, CategorySlug, Product } from "@/lib/types";

const chip =
  "relative inline-flex min-h-11 shrink-0 items-center gap-2 rounded-sm border border-border px-3 text-sm font-semibold whitespace-nowrap text-muted transition-[border-color,color,scale] duration-200 active:scale-[0.97] hover:border-control hover:text-foreground aria-[current]:border-transparent aria-[current]:text-background";

/**
 * Tracks which section sits just below the sticky bars. `jump` pins a category
 * the customer picked, so the marker goes straight to it instead of stepping
 * through every section the page scrolls past.
 */
function useActiveSection(categories: Category[], enabled: boolean) {
  const [active, setActive] = useState<CategorySlug | null>(categories[0]?.slug ?? null);
  const pinned = useRef(false);
  const idle = useRef<ReturnType<typeof setTimeout>>(undefined);

  const unpinAfter = (ms: number) => {
    clearTimeout(idle.current);
    idle.current = setTimeout(() => (pinned.current = false), ms);
  };
  const jump = (slug: CategorySlug) => {
    pinned.current = true;
    setActive(slug);
    unpinAfter(400);
  };

  useEffect(() => {
    if (!enabled) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      let current = categories[0]?.slug ?? null;
      for (const { slug } of categories) {
        const top = document.getElementById(slug)?.getBoundingClientRect().top;
        if (top !== undefined && top <= 240) current = slug;
      }
      setActive(current);
    };
    const onScroll = () => {
      if (pinned.current) unpinAfter(150);
      else if (!frame) frame = requestAnimationFrame(update);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, [categories, enabled]);

  return { active: enabled ? active : null, jump };
}

/** Where the marker was on the last page, so it can slide on from there. */
let lastMarker: { x: number; width: number; scroll: number } | null = null;

/** Slides one marker behind the active chip and keeps that chip in view. */
function useChipMarker(active: CategorySlug | null) {
  const nav = useRef<HTMLElement>(null);
  const marker = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const scroller = nav.current;
    const el = marker.current;
    if (!scroller || !el) return;

    const place = (x: number, width: number) => {
      el.style.transform = `translateX(${x}px)`;
      el.style.width = `${width}px`;
    };
    const jumpTo = (x: number, width: number) => {
      el.style.transition = "none";
      place(x, width);
      void el.offsetWidth;
      el.style.transition = "";
    };

    const chip = scroller.querySelector<HTMLElement>("[aria-current]");
    el.style.opacity = chip ? "1" : "0";
    if (!chip) return;

    el.style.top = `${chip.offsetTop}px`;
    el.style.height = `${chip.offsetHeight}px`;
    if (!el.style.width) {
      if (lastMarker) scroller.scrollLeft = lastMarker.scroll;
      jumpTo(lastMarker?.x ?? chip.offsetLeft, lastMarker?.width ?? chip.offsetWidth);
    }
    place(chip.offsetLeft, chip.offsetWidth);
    centerInScroller(scroller, chip);

    const remember = () => {
      lastMarker = { x: chip.offsetLeft, width: chip.offsetWidth, scroll: scroller.scrollLeft };
    };
    remember();
    scroller.addEventListener("scroll", remember, { passive: true });
    // Chip widths change when the web font arrives.
    let first = true;
    const observer = new ResizeObserver(() => {
      if (!first) jumpTo(chip.offsetLeft, chip.offsetWidth);
      first = false;
    });
    observer.observe(chip);
    return () => {
      scroller.removeEventListener("scroll", remember);
      observer.disconnect();
    };
  }, [active]);

  return { nav, marker };
}

/** Picks up a search made on the homepage (/menu?q=…). */
function InitialQuery({ onQuery }: { onQuery: (query: string) => void }) {
  const q = useSearchParams().get("q");
  useEffect(() => {
    if (q) onQuery(q);
  }, [q, onQuery]);
  return null;
}

/**
 * The menu catalog. Without `category` it shows every section and the category
 * bar scrolls between them. With one, only that category is listed. Search always
 * covers the whole menu.
 */
export function MenuBrowser({ title, category }: { title: string; category?: CategorySlug }) {
  const { categories, searchProducts } = useCatalog();
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query.trim());
  const searching = deferredQuery.length > 0;
  const inputRef = useRef<HTMLInputElement>(null);
  const pendingSection = useRef<CategorySlug | null>(null);

  const section = useActiveSection(categories, !category && !searching);
  const active = searching ? null : (category ?? section.active);
  const { nav: navRef, marker: markerRef } = useChipMarker(active);

  const { sections, count } = useMemo(() => {
    const results = searchProducts(deferredQuery);
    const visible: { category: { slug: string; name: string }; items: Product[] }[] = categories
      .filter((c) => searching || !category || c.slug === category)
      .map((c) => ({ category: c, items: results.filter((p) => p.category === c.slug) }))
      .filter((s) => s.items.length > 0);
    // Combos sit on the deals page, but a search should still find them.
    const combos = searching ? results.filter((p) => p.type === "combo") : [];
    if (combos.length > 0) visible.unshift({ category: { slug: "deals", name: "Deals" }, items: combos });
    return { sections: visible, count: visible.reduce((n, s) => n + s.items.length, 0) };
  }, [categories, searchProducts, deferredQuery, searching, category]);

  // A category picked during a search only exists once the full menu is back.
  useEffect(() => {
    if (searching || !pendingSection.current) return;
    document.getElementById(pendingSection.current)?.scrollIntoView();
    pendingSection.current = null;
  }, [searching]);

  return (
    <>
      <Suspense fallback={null}>
        <InitialQuery onQuery={setQuery} />
      </Suspense>
      <div className="wrap flex flex-col gap-4 pt-6 sm:flex-row sm:items-center sm:justify-between sm:gap-8 lg:pt-10">
        <h1 className="display-title">{title}</h1>
        <div className="relative w-full sm:max-w-md">
          <Search
            size={20}
            className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-muted"
            aria-hidden
          />
          <label htmlFor="menu-search" className="sr-only">
            Search the menu
          </label>
          <input
            ref={inputRef}
            id="menu-search"
            type="text"
            role="searchbox"
            enterKeyHint="search"
            autoComplete="off"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search the menu"
            className="block min-h-13 w-full rounded-sm border border-control bg-surface pr-12 pl-12 text-base placeholder:text-muted"
          />
          {query && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => {
                setQuery("");
                inputRef.current?.focus();
              }}
              className="absolute top-1/2 right-1 inline-flex size-11 -translate-y-1/2 items-center justify-center text-muted hover:text-foreground"
            >
              <X size={20} aria-hidden />
            </button>
          )}
        </div>
      </div>

      <div className="sticky top-(--header-h) z-20 mt-4 border-b border-border bg-background">
        <nav
          ref={navRef}
          aria-label="Menu categories"
          className="wrap no-scrollbar relative flex gap-2 overflow-x-auto py-2.5"
        >
          <span ref={markerRef} aria-hidden className="chip-marker" />
          {category && (
            <Link href="/menu" className={chip}>
              Full menu
            </Link>
          )}
          {categories.map((c) => (
            <Link
              key={c.slug}
              href={category ? `/menu/${c.slug}` : `#${c.slug}`}
              onClick={(e) => {
                if (category) return;
                section.jump(c.slug);
                if (!searching) return;
                e.preventDefault();
                pendingSection.current = c.slug;
                setQuery("");
              }}
              aria-current={active === c.slug ? (category ? "page" : "location") : undefined}
              className={chip}
            >
              <Image src={c.image} alt="" width={28} height={28} className="size-7 object-contain" />
              {c.name}
            </Link>
          ))}
        </nav>
      </div>

      <p role="status" className={searching && count > 0 ? "wrap pt-6 text-muted" : "sr-only"}>
        {searching && `${count} ${count === 1 ? "item" : "items"} for “${deferredQuery}”`}
      </p>

      {searching && count === 0 ? (
        <div className="wrap min-h-[50svh] py-14">
          <p className="display-heading text-balance break-words">
            Nothing matches “{deferredQuery}”
          </p>
          <p className="mt-3 text-muted">Try a dish or a category, like “wings” or “pizza”.</p>
          <button
            type="button"
            onClick={() => {
              setQuery("");
              inputRef.current?.focus();
            }}
            className={button("outline", "md", "mt-6")}
          >
            Clear search
          </button>
        </div>
      ) : (
        <div className="wrap min-h-[50svh] space-y-12 pt-6 pb-16 lg:space-y-16 lg:pt-8">
          {sections.map(({ category: c, items }) => (
            <section
              key={c.slug}
              id={c.slug}
              aria-labelledby={category && !searching ? undefined : `${c.slug}-title`}
              aria-label={category && !searching ? c.name : undefined}
            >
              {(!category || searching) && (
                <div className="mb-4 flex items-end justify-between gap-4 lg:mb-6">
                  <h2 id={`${c.slug}-title`} className="display-heading">
                    {c.name}
                  </h2>
                  {!searching && (
                    <Link
                      href={`/menu/${c.slug}`}
                      className="inline-flex min-h-11 shrink-0 items-center text-sm font-semibold text-muted underline-offset-4 hover:text-foreground hover:underline"
                    >
                      Only {c.name.toLowerCase()}
                    </Link>
                  )}
                </div>
              )}
              <ProductGrid products={items} headingLevel={category && !searching ? "h2" : "h3"} />
            </section>
          ))}
        </div>
      )}
    </>
  );
}

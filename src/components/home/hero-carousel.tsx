"use client";

import { ArrowRight, Pause, Play } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
  type TouchEvent,
} from "react";
import { useCatalog } from "@/components/catalog-provider";
import { button, iconButton } from "@/components/ui/button";
import { heroSlides as allSlides, type HeroSlide } from "@/data/hero-slides";
import { useReducedMotion } from "@/lib/media";
import { useOverlay } from "@/lib/overlays";
import { formatPrice } from "@/lib/pricing";
import type { Product } from "@/lib/types";

const DURATION = "6500ms";
const SWIPE_DISTANCE = 48;

function fromPrice(slide: HeroSlide, products: Product[]): string {
  const prices = products.filter((p) => slide.categories.includes(p.category)).map((p) => p.basePrice);
  return prices.length > 0 ? ` from ${formatPrice(Math.min(...prices))}` : "";
}

/** Slides for what is on the menu now, each linked to a category that is still there. */
function liveSlides(isListed: (slug: string) => boolean) {
  const slides = allSlides.flatMap((slide) => {
    const [first] = slide.categories.filter(isListed);
    if (!first) return [];
    // One category has its own page. Several are neighbours on the full menu.
    return [{ ...slide, href: slide.categories.length > 1 ? `/menu#${first}` : `/menu/${first}` }];
  });
  return slides.length > 0 ? slides : allSlides.slice(0, 1).map((slide) => ({ ...slide, href: "/menu" }));
}

export function HeroCarousel() {
  const { products, getCategory } = useCatalog();
  const heroSlides = liveSlides((slug) => getCategory(slug) !== undefined);
  const root = useRef<HTMLElement>(null);
  const [{ index: chosen, direction, initial }, setSlide] = useState({
    index: 0,
    direction: 1,
    initial: true,
  });
  // The menu can change while the page is open.
  const index = Math.min(chosen, heroSlides.length - 1);
  /** The visitor's choice. Any manual navigation switches it off. */
  const [autoplay, setAutoplay] = useState(true);
  const [held, setHeld] = useState(false);
  const [offscreen, setOffscreen] = useState(false);
  const covered = useOverlay() !== null;
  const reduced = useReducedMotion();
  const playing = autoplay && !reduced;
  const paused = held || offscreen || covered;

  useEffect(() => {
    if (!root.current) return;
    const observer = new IntersectionObserver(
      ([entry]) => setOffscreen(!entry?.isIntersecting),
      { threshold: 0.25 },
    );
    observer.observe(root.current);
    return () => observer.disconnect();
  }, []);

  const step = (by: number) =>
    setSlide((s) => ({
      index: (s.index + by + heroSlides.length) % heroSlides.length,
      direction: by,
      initial: false,
    }));

  const select = (next: number) => {
    setAutoplay(false);
    if (next !== index) {
      setSlide({ index: next, direction: next > index ? 1 : -1, initial: false });
    }
  };

  // Swipe: the product follows the finger, then the slide changes or it settles back.
  const touch = useRef<{ x: number; y: number; horizontal: boolean } | null>(null);
  const setDrag = (px: number) => root.current?.style.setProperty("--drag", `${px}px`);

  const onTouchStart = (e: TouchEvent) => {
    const t = e.touches[0];
    if (t && e.touches.length === 1) touch.current = { x: t.clientX, y: t.clientY, horizontal: false };
  };
  const onTouchMove = (e: TouchEvent) => {
    const start = touch.current;
    const t = e.touches[0];
    if (!start || !t) return;
    const dx = t.clientX - start.x;
    if (!start.horizontal && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(t.clientY - start.y)) {
      start.horizontal = true;
      root.current?.setAttribute("data-dragging", "");
    }
    if (start.horizontal) setDrag(dx * 0.5);
  };
  const onTouchEnd = (e: TouchEvent) => {
    const start = touch.current;
    touch.current = null;
    root.current?.removeAttribute("data-dragging");
    setDrag(0);
    const t = e.changedTouches[0];
    if (!start?.horizontal || !t) return;
    const dx = t.clientX - start.x;
    if (Math.abs(dx) < SWIPE_DISTANCE) return;
    setAutoplay(false);
    step(dx < 0 ? 1 : -1);
  };

  const onPointerMove = (e: PointerEvent<HTMLElement>) => {
    if (e.pointerType !== "mouse") return;
    const box = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--px", ((e.clientX - box.left) / box.width - 0.5).toFixed(3));
    e.currentTarget.style.setProperty("--py", ((e.clientY - box.top) / box.height - 0.5).toFixed(3));
  };

  return (
    <section
      ref={root}
      aria-roledescription="carousel"
      aria-label="From our kitchen"
      className="hero relative isolate overflow-hidden"
      style={{ "--dir": direction, "--duration": DURATION } as CSSProperties}
      data-initial={initial || undefined}
      data-paused={paused || undefined}
      onPointerMove={onPointerMove}
      onPointerEnter={(e) => e.pointerType === "mouse" && setHeld(true)}
      onPointerLeave={(e) => e.pointerType === "mouse" && setHeld(false)}
      onFocus={(e) => e.target.matches(":focus-visible") && setHeld(true)}
      onBlur={() => setHeld(false)}
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
      onTouchCancel={onTouchEnd}
    >
      <div aria-hidden className="absolute inset-0 -z-10">
        {heroSlides.map((slide, i) => (
          <div
            key={slide.id}
            data-active={i === index || undefined}
            className="hero-glow [--at:50%_34%] lg:[--at:72%_48%]"
            style={{
              backgroundImage: `radial-gradient(ellipse 60rem 34rem at var(--at), ${slide.glow}, transparent 72%)`,
            }}
          />
        ))}
      </div>

      <div className="wrap grid pt-5 lg:pt-8" aria-live={playing ? "off" : "polite"}>
        {heroSlides.map((slide, i) => {
          const active = i === index;
          return (
            <div
              key={slide.id}
              role="group"
              aria-roledescription="slide"
              aria-label={`${i + 1} of ${heroSlides.length}: ${slide.label}`}
              data-active={active || undefined}
              inert={!active}
              className="hero-slide flex flex-col gap-6 lg:grid lg:grid-cols-[1fr_1.12fr] lg:items-center lg:gap-8"
            >
              <div className="order-2 mt-auto lg:order-1 lg:mt-0">
                <h2 className="display-hero">
                  {slide.headline.map((line, n) => (
                    <span key={line} className="hero-line" style={{ "--i": n } as CSSProperties}>
                      <span className={n === slide.headline.length - 1 ? "text-primary" : undefined}>
                        {line}
                      </span>
                    </span>
                  ))}
                </h2>
                <div className="hero-actions mt-5 flex flex-wrap items-center gap-x-6 gap-y-1 lg:mt-8">
                  <Link href="/menu" className={button("primary", "lg", "max-sm:w-full")}>
                    Order Now
                  </Link>
                  <Link
                    href={slide.href}
                    className="group/link inline-flex min-h-12 items-center gap-2 font-semibold underline-offset-4 hover:text-primary"
                  >
                    {slide.linkLabel}
                    {fromPrice(slide, products)}
                    <ArrowRight
                      size={18}
                      aria-hidden
                      className="text-primary transition-transform group-hover/link:translate-x-1"
                    />
                  </Link>
                </div>
              </div>

              <div className="order-1 flex h-(--stage) items-center justify-center lg:order-2">
                <div
                  className="hero-product"
                  style={{ "--ratio": slide.image.width / slide.image.height } as CSSProperties}
                >
                  <div className="hero-parallax">
                    <div className="hero-enter relative">
                      <div className="hero-float">
                        <Image
                          src={slide.image}
                          alt={slide.alt}
                          preload={i === 0}
                          fetchPriority={i === 0 ? "high" : "low"}
                          loading={i === 0 ? undefined : "lazy"}
                          sizes="(min-width: 64rem) 50vw, 92vw"
                          draggable={false}
                          className="h-auto w-full"
                        />
                      </div>
                      <div aria-hidden className="hero-shadow" />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="wrap flex items-center gap-3 pt-2 pb-3 lg:pt-4 lg:pb-5">
        <div className="flex flex-1 gap-2 lg:max-w-xl lg:gap-3">
          {heroSlides.map((slide, i) => {
            const active = i === index;
            return (
              <button
                key={slide.id}
                type="button"
                onClick={() => select(i)}
                aria-current={active || undefined}
                aria-label={`Show ${slide.label.toLowerCase()}`}
                className="group/dot flex min-h-11 flex-1 flex-col justify-center gap-2 text-left text-sm font-semibold text-muted transition-colors hover:text-foreground aria-[current]:text-foreground"
              >
                <span className="relative block h-0.5 w-full overflow-hidden bg-border transition-colors group-hover/dot:bg-control">
                  {active && (
                    <span
                      key={`${index}-${playing}`}
                      className={`absolute inset-0 bg-primary ${playing ? "hero-progress" : ""}`}
                      onAnimationEnd={() => step(1)}
                    />
                  )}
                </span>
                {slide.label}
              </button>
            );
          })}
        </div>
        {!reduced && (
          <button
            type="button"
            onClick={() => setAutoplay((on) => !on)}
            aria-label={autoplay ? "Pause slideshow" : "Play slideshow"}
            className={`${iconButton} -mr-2`}
          >
            {autoplay ? <Pause size={20} aria-hidden /> : <Play size={20} aria-hidden />}
          </button>
        )}
      </div>
    </section>
  );
}

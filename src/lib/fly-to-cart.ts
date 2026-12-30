"use client";

import mark from "@/assets/brand/gz-mark.webp";
import { prefersReducedMotion } from "@/lib/media";

/**
 * The signature add-to-cart motion: the GZ mark leaves the pressed control and
 * curves into the cart. It lives outside React on purpose. Each flight is one
 * throwaway element animated by the compositor, so any number can overlap and
 * none of them can re-render, block or survive into the page.
 *
 * Destinations are marked in the markup:
 *   data-cart-target="bar" | "header"  the cart control
 *   data-cart-icon                     what the mark flies into, and what pulses
 *   data-cart-ring                     the brief highlight around it
 */
const START_WIDTH = 36;
const END_WIDTH = 14;
const STEPS = 24;

const clamp = (n: number, min: number, max: number) => Math.min(Math.max(n, min), max);

// Fetched up front so the very first flight is not blank.
if (typeof window !== "undefined") new Image().src = mark.src;

/** The mobile bar once it has settled on screen, otherwise the header cart. */
function findIcon(): HTMLElement | null {
  const bar = document.querySelector<HTMLElement>('[data-cart-target="bar"][data-open]');
  if (bar && bar.offsetWidth > 0 && bar.getAnimations().length === 0) {
    return bar.querySelector("[data-cart-icon]");
  }
  return document.querySelector('[data-cart-target="header"] [data-cart-icon]');
}

const centre = (el: Element) => {
  const box = el.getBoundingClientRect();
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
};

/** Marks an arrival. Reduced motion keeps the highlight and drops the movement. */
export function pulseCart() {
  const icon = findIcon();
  if (!icon) return;
  const reduced = prefersReducedMotion();
  if (!reduced) {
    icon.animate(
      { transform: ["scale(1)", "scale(1.2)", "scale(0.96)", "scale(1)"], offset: [0, 0.35, 0.7, 1] },
      { duration: 420, easing: "ease-out" },
    );
  }
  icon
    .querySelector("[data-cart-ring]")
    ?.animate(
      reduced
        ? { opacity: [1, 1, 0] }
        : { opacity: [0.9, 0], transform: ["scale(0.75)", "scale(1.35)"] },
      { duration: reduced ? 900 : 520, easing: "ease-out" },
    );
}

/** Resolves when the mark lands. Resolves at once if there is nothing to animate. */
export async function flyToCart(origin: Element): Promise<void> {
  const icon = findIcon();
  if (!icon || prefersReducedMotion()) return;

  const from = centre(origin);
  const to = centre(icon);
  const dx = to.x - from.x;
  const distance = Math.hypot(dx, to.y - from.y);

  // One control point: rise first, then sweep across. Near-vertical flights bow
  // sideways so they still curve. Clamped so the mark never leaves the screen.
  const bow = Math.abs(dx) < 120 ? -56 * (Math.sign(dx) || 1) : 0;
  const lift = clamp(distance * 0.22, 36, 130);
  const via = {
    x: clamp(from.x + dx * 0.2 + bow, START_WIDTH, window.innerWidth - START_WIDTH),
    y: Math.max(Math.min(from.y, to.y) - lift, START_WIDTH / 2),
  };

  const height = (START_WIDTH * mark.height) / mark.width;
  const frames = Array.from({ length: STEPS + 1 }, (_, i): Keyframe => {
    const t = i / STEPS;
    const u = 1 - t;
    const x = u * u * from.x + 2 * u * t * via.x + t * t * to.x - START_WIDTH / 2;
    const y = u * u * from.y + 2 * u * t * via.y + t * t * to.y - height / 2;
    const scale = 1 - (1 - END_WIDTH / START_WIDTH) * t ** 1.4;
    return {
      transform: `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${scale.toFixed(3)})`,
      opacity: t < 0.8 ? 1 : (1 - t) / 0.2,
    };
  });

  const el = new Image(START_WIDTH, Math.round(height));
  el.src = mark.src;
  el.alt = "";
  el.className = "fly-mark";
  // The top layer keeps it above an open dialog that is still sliding away.
  el.popover = "manual";
  document.body.append(el);
  el.showPopover?.();

  try {
    await el.animate(frames, {
      duration: clamp(420 + distance * 0.22, 450, 650),
      easing: "cubic-bezier(0.35, 0.05, 0.35, 1)",
      fill: "forwards",
    }).finished;
  } catch {
    // Cancelled: the item is in the cart either way.
  } finally {
    el.remove();
  }
}

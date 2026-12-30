"use client";

import { useSyncExternalStore } from "react";

const reducedMotion = "(prefers-reduced-motion: reduce)";

const subscribe = (listener: () => void) => {
  const query = window.matchMedia(reducedMotion);
  query.addEventListener("change", listener);
  return () => query.removeEventListener("change", listener);
};

export const prefersReducedMotion = () => window.matchMedia(reducedMotion).matches;

/** Assumes reduced motion on the server, so nothing autoplays before hydration. */
export const useReducedMotion = () =>
  useSyncExternalStore(subscribe, prefersReducedMotion, () => true);

/** Centres `item` in its horizontal scroller without moving the page. */
export function centerInScroller(scroller: HTMLElement, item: HTMLElement) {
  const offset = item.getBoundingClientRect().left - scroller.getBoundingClientRect().left;
  scroller.scrollBy({
    left: offset - (scroller.clientWidth - item.offsetWidth) / 2,
    behavior: prefersReducedMotion() ? "auto" : "smooth",
  });
}

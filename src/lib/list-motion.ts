"use client";

import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";
import { prefersReducedMotion } from "@/lib/media";

const EASE = "cubic-bezier(0.16, 1, 0.3, 1)";

type Rows = Map<string, { row: HTMLElement; top: number }>;

const measure = (root: HTMLElement): Rows =>
  new Map(
    [...root.querySelectorAll<HTMLElement>(":scope > [data-row]")].map((row) => [
      row.dataset.row ?? "",
      { row, top: row.offsetTop },
    ]),
  );

/**
 * Animates rows leaving a list. The data changes at once: a copy of the removed
 * row slides away while the rows below glide up from where they were. The list
 * must be positioned, and each row needs a `data-row` key.
 */
export function useListMotion(list: RefObject<HTMLElement | null>, keys: string) {
  const previous = useRef<Rows>(new Map());

  // The list mounts inside a dialog that is not open yet, so every position is 0
  // until it is laid out. This also keeps them right after a resize.
  useEffect(() => {
    const root = list.current;
    if (!root) return;
    const observer = new ResizeObserver(() => {
      previous.current = measure(root);
    });
    observer.observe(root);
    return () => observer.disconnect();
  }, [list]);

  useLayoutEffect(() => {
    const root = list.current;
    if (!root) return;
    const next = measure(root);

    if (!prefersReducedMotion()) {
      for (const [key, { row, top }] of previous.current) {
        const now = next.get(key);
        if (now) {
          if (now.top !== top) {
            now.row.animate(
              { transform: [`translateY(${top - now.top}px)`, "none"] },
              { duration: 320, easing: EASE },
            );
          }
          continue;
        }
        const ghost = row.cloneNode(true) as HTMLElement;
        delete ghost.dataset.row;
        ghost.inert = true;
        ghost.ariaHidden = "true";
        Object.assign(ghost.style, { position: "absolute", insetInline: "0", top: `${top}px` });
        root.append(ghost);
        const exit = ghost.animate(
          { opacity: [1, 0], transform: ["none", "translateX(-2rem)"] },
          { duration: 200, easing: "ease-in", fill: "forwards" },
        );
        exit.onfinish = exit.oncancel = () => ghost.remove();
      }
    }
    previous.current = next;
  }, [list, keys]);
}

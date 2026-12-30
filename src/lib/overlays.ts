"use client";

import { createStore } from "@/lib/store";

export type Overlay =
  | { type: "cart" }
  | { type: "nav" }
  | { type: "preferences" }
  | { type: "product"; productId: string; editId?: string };

const store = createStore<Overlay | null>(null);

export const useOverlay = store.use;
export const openOverlay = (overlay: Overlay) => store.set(overlay);

/** Lets the open sheet play its exit, then removes it. */
export function closeOverlay() {
  const current = store.get();
  if (!current) return;
  const dialog = document.querySelector<HTMLDialogElement>("dialog.sheet[open]");
  if (dialog) dialog.dataset.closing = "";
  const exits = dialog?.getAnimations({ subtree: false }) ?? [];
  if (exits.length === 0) {
    store.set(null);
    return;
  }
  void Promise.allSettled(exits.map((a) => a.finished)).then(() => {
    // Something else may have opened while this one was leaving.
    if (store.get() === current) store.set(null);
  });
}

/** Cart changes for screen readers. Sighted customers get the motion instead. */
const announcement = createStore("");
let timer: ReturnType<typeof setTimeout> | undefined;

export const useAnnouncement = announcement.use;

/**
 * The short wait lets a closing dialog release the page first, since text behind
 * an open dialog is never read out. It also turns rapid taps into one message.
 */
export function announce(text: string) {
  clearTimeout(timer);
  timer = setTimeout(() => {
    announcement.set(text);
    timer = setTimeout(() => announcement.set(""), 3000);
  }, 350);
}

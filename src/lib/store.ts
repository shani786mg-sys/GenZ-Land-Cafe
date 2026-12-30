"use client";

import { useSyncExternalStore } from "react";

export interface Store<T> {
  get: () => T;
  set: (next: T | ((prev: T) => T)) => void;
  use: () => T;
  /** Subscribes to one derived primitive, so other changes do not re-render. */
  useSelect: <S extends string | number | boolean | null>(select: (state: T) => S) => S;
}

interface PersistOptions<T> {
  key: string;
  /** Turns untrusted stored JSON into a valid state */
  parse: (raw: unknown) => T;
}

/** Small external store. Optionally mirrored to localStorage and synced across tabs. */
export function createStore<T>(initial: T, persist?: PersistOptions<T>): Store<T> {
  let state = initial;
  let loaded = !persist;
  const listeners = new Set<() => void>();

  const emit = () => listeners.forEach((l) => l());

  const load = () => {
    if (!persist) return;
    try {
      const raw = window.localStorage.getItem(persist.key);
      state = raw === null ? initial : persist.parse(JSON.parse(raw));
    } catch {
      state = initial;
    }
  };

  const get = () => {
    if (!loaded && typeof window !== "undefined") {
      loaded = true;
      load();
    }
    return state;
  };

  const onStorage = (e: StorageEvent) => {
    if (persist && (e.key === persist.key || e.key === null)) {
      load();
      emit();
    }
  };

  const subscribe = (listener: () => void) => {
    if (persist && listeners.size === 0) window.addEventListener("storage", onStorage);
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
      if (persist && listeners.size === 0) window.removeEventListener("storage", onStorage);
    };
  };

  return {
    get,
    set: (next) => {
      const prev = get();
      state = typeof next === "function" ? (next as (p: T) => T)(prev) : next;
      if (persist) {
        try {
          window.localStorage.setItem(persist.key, JSON.stringify(state));
        } catch {
          // Storage full or blocked: the cart still works for this visit.
        }
      }
      emit();
    },
    use: () => useSyncExternalStore(subscribe, get, () => initial),
    useSelect: (select) =>
      useSyncExternalStore(
        subscribe,
        () => select(get()),
        () => select(initial),
      ),
  };
}

const noop = () => () => {};

/** False on the server and during hydration, then true. */
export const useHydrated = () =>
  useSyncExternalStore(
    noop,
    () => true,
    () => false,
  );

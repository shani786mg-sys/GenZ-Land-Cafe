"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { api, type ApiOptions, type ApiResult } from "@/lib/api";
import { createStore } from "@/lib/store";

/** Calls the staff API. An expired session goes back to sign-in. */
export async function adminApi<T>(path: string, options?: ApiOptions): Promise<ApiResult<T>> {
  const result = await api<T>(`/admin${path}`, options);
  if (!result.ok && result.code === "UNAUTHENTICATED")
    // A full page load, so nothing about orders or customers stays in memory.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign(`/admin/login?next=${encodeURIComponent(window.location.pathname)}`);
  return result;
}

/** The message for each rejected field, by its API name. */
export function fieldErrors(result: ApiResult<unknown>): Record<string, string> {
  if (result.ok) return {};
  const fields = (result.details as { fields?: { field: string; message: string }[] } | undefined)?.fields;
  return Object.fromEntries((fields ?? []).map((f) => [f.field, f.message]));
}

/** One sentence for a failed save, using the first field's message when there is one. */
export const failure = (result: ApiResult<unknown>): string =>
  result.ok ? "" : (Object.values(fieldErrors(result))[0] ?? result.message);

export function useResource<T>(path: string) {
  const [state, setState] = useState<{ path: string; data?: T; error?: string }>({ path });
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let current = true;
    void adminApi<T>(path).then((result) => {
      if (!current) return;
      setState((s) =>
        result.ok
          ? { path, data: result.data }
          : { path, data: s.path === path ? s.data : undefined, error: result.message },
      );
    });
    return () => {
      current = false;
    };
  }, [path, version]);
  const fresh = state.path === path;
  return {
    data: fresh ? state.data : undefined,
    error: fresh ? state.error : undefined,
    reload: useCallback(() => setVersion((v) => v + 1), []),
    /** Shows what a save returned, without asking again */
    set: useCallback((data: T) => setState({ path, data }), [path]),
  };
}

// ---------- Short messages ----------

export interface Notice {
  id: number;
  text: string;
  tone: "good" | "bad";
  action?: { label: string; run: () => void };
}
const notices = createStore<Notice[]>([]);
let nextNotice = 0;

export const useNotices = notices.use;
export const dismissNotice = (id: number) => notices.set((list) => list.filter((n) => n.id !== id));
export function notify(text: string, tone: Notice["tone"] = "good") {
  const id = ++nextNotice;
  notices.set((list) => [...list.slice(-2), { id, text, tone }]);
  setTimeout(() => dismissNotice(id), tone === "bad" ? 8000 : 4000);
}
/** Stays long enough for someone to look up and reach the button. */
export function notifyAction(text: string, label: string, run: () => void) {
  const id = ++nextNotice;
  notices.set((list) => [...list.slice(-2), { id, text, tone: "good", action: { label, run } }]);
  setTimeout(() => dismissNotice(id), 20_000);
}

// ---------- Clock ----------

const onSecond = (listener: () => void) => {
  const timer = setInterval(listener, 1000);
  return () => clearInterval(timer);
};
/** Re-renders once per step, not every second. 0 on the server. */
export const useNow = (step = 1000) =>
  useSyncExternalStore(
    onSecond,
    () => Math.floor(Date.now() / step) * step,
    () => 0,
  );

"use client";

import { adminApi, notify } from "@/lib/admin/client";
import { formatDateTime } from "@/lib/admin/dates";
import { playChime } from "@/lib/admin/sound";
import type { LiveFeed, OrderingControl, PermissionKey, StaffOrder } from "@/lib/admin/types";
import { createStore } from "@/lib/store";

interface Live {
  loaded: boolean;
  /** Updates have stopped arriving, so the screen may be out of date */
  lost: boolean;
  orders: StaffOrder[];
  ordering: OrderingControl | null;
  preparationMinutes: number | null;
  /** Server clock minus this device's clock, in ms */
  offset: number;
}

const store = createStore<Live>({
  loaded: false,
  lost: false,
  orders: [],
  ordering: null,
  preparationMinutes: null,
  offset: 0,
});
export const useLive = store.use;

// ---------- The order panel ----------

const openOrder = createStore<{ id: string; order: StaffOrder | null } | null>(null);
export const useOpenOrder = openOrder.use;
export const showOrder = (id: string, order: StaffOrder | null = null) => openOrder.set({ id, order });
export const closeOrder = () => openOrder.set(null);

// ---------- Changes made here ----------

const finished = new Set(["COMPLETED", "REJECTED", "CANCELLED"]);
let revision = 0;

/** Shows the server's answer to an action at once, ahead of the next update. */
export function applyOrder(order: StaffOrder) {
  revision++;
  store.set((s) => ({
    ...s,
    orders: finished.has(order.status)
      ? s.orders.filter((o) => o.id !== order.id)
      : s.orders.map((o) => (o.id === order.id ? order : o)),
  }));
  openOrder.set((open) => (open?.id === order.id ? { id: order.id, order } : open));
}

export function applyOrdering(ordering: OrderingControl) {
  revision++;
  store.set((s) => ({ ...s, ordering }));
}

export async function loadOrder(id: string) {
  const result = await adminApi<StaffOrder>(`/orders/${id}`);
  if (result.ok) openOrder.set((open) => (open?.id === id ? { id, order: result.data } : open));
  else notify(result.message, "bad");
}

/** Returns true when it worked. A clash with a colleague refreshes the screen. */
export async function actOnOrder(
  order: StaffOrder,
  action: { status: StaffOrder["status"]; note?: string } | "ready" | "acknowledge",
): Promise<boolean> {
  const result =
    typeof action === "string"
      ? await adminApi<StaffOrder>(`/orders/${order.id}/${action}`, { method: "POST" })
      : await adminApi<StaffOrder>(`/orders/${order.id}/status`, {
          method: "PATCH",
          body: { ...action, expectedStatus: order.status },
        });
  if (result.ok) {
    applyOrder(result.data);
    return true;
  }
  if (action !== "acknowledge") {
    notify(result.message, "bad");
    void refreshLive();
    if (openOrder.get()?.id === order.id) void loadOrder(order.id);
  }
  return false;
}

// ---------- Alerts ----------

/** What needs this person's attention next, depending on their job. */
export function needsAttention(order: StaffOrder, can: (p: PermissionKey) => boolean): boolean {
  if (can("orders.accept")) return order.status === "RECEIVED" && !order.acknowledged;
  if (can("orders.prepare")) return order.status === "ACCEPTED";
  return can("orders.dispatch") && order.mode === "delivery" && order.status === "PREPARING" && !!order.readyAt;
}

const ALERTED = "genz-admin-alerted";
const desktop = createStore(false, { key: "genz-admin-desktop", parse: (raw) => raw === true });
export const useDesktopAlerts = desktop.use;

export async function setDesktopAlerts(on: boolean) {
  if (on && (typeof Notification === "undefined" || (await Notification.requestPermission()) !== "granted")) {
    notify("This browser is blocking notifications. Allow them in its site settings.", "bad");
    return;
  }
  desktop.set(on);
}

/** Remembers what already rang, across tabs and refreshes, so no order rings twice. */
async function claimAlerts(keys: string[]): Promise<string[]> {
  const claim = () => {
    try {
      const seen = JSON.parse(localStorage.getItem(ALERTED) ?? "[]") as string[];
      const fresh = keys.filter((k) => !seen.includes(k));
      if (fresh.length > 0) localStorage.setItem(ALERTED, JSON.stringify([...seen, ...fresh].slice(-400)));
      return fresh;
    } catch {
      return [];
    }
  };
  return navigator.locks ? navigator.locks.request(ALERTED, claim) : claim();
}

function desktopAlert(orders: StaffOrder[], heading: string) {
  if (!desktop.get() || typeof Notification === "undefined" || Notification.permission !== "granted") return;
  const [first] = orders;
  if (!first) return;
  try {
    // No names, numbers or addresses: this can show on a locked screen.
    const alert = new Notification(orders.length > 1 ? `${orders.length} orders` : heading, {
      body: `${first.reference}, ${first.mode}, placed ${formatDateTime(first.placedAt)}`,
      tag: first.id,
    });
    alert.onclick = () => {
      window.focus();
      showOrder(first.id);
      alert.close();
    };
  } catch {
    // Android only allows these from a service worker. The other alerts still work.
  }
}

async function raiseAlerts(orders: StaffOrder[], can: (p: PermissionKey) => boolean) {
  const waiting = orders.filter((o) => needsAttention(o, can));
  // The count stays in the tab's title until someone has dealt with them.
  const title = document.title.replace(/^\(\d+\) /, "");
  document.title = waiting.length > 0 ? `(${waiting.length}) ${title}` : title;
  if (waiting.length === 0) return;

  const kind = can("orders.accept") ? "new" : can("orders.prepare") ? "cook" : "dispatch";
  const fresh = await claimAlerts(waiting.map((o) => `${o.id}:${kind}`));
  if (fresh.length === 0) return;
  playChime();
  desktopAlert(
    waiting.filter((o) => fresh.includes(`${o.id}:${kind}`)),
    { new: "New order", cook: "Order to prepare", dispatch: "Ready to dispatch" }[kind],
  );
}

// ---------- Updates ----------

let loading = false;
let failures = 0;
let permitted: (p: PermissionKey) => boolean = () => false;

export async function refreshLive(): Promise<void> {
  if (loading) return;
  loading = true;
  const before = revision;
  const result = await adminApi<LiveFeed>("/orders/live");
  loading = false;
  if (!result.ok) {
    failures++;
    if (failures >= 2) store.set((s) => ({ ...s, lost: true }));
    return;
  }
  failures = 0;
  // Something was changed here while this was on its way, so it is already old.
  if (before !== revision) return refreshLive();
  const { orders, ordering, preparationMinutes, now } = result.data;
  store.set({
    loaded: true,
    lost: false,
    orders,
    ordering,
    preparationMinutes,
    offset: Date.parse(now) - Date.now(),
  });
  await raiseAlerts(orders, permitted);
}

export function startLive(permissions: PermissionKey[]) {
  permitted = (p) => permissions.includes(p);
  void refreshLive();
  const tick = () => void refreshLive();
  const wake = () => {
    if (document.visibilityState === "visible") tick();
  };
  let fallback: ReturnType<typeof setInterval> | undefined;
  const worker = new Worker("/admin-ticker.js");
  worker.onmessage = tick;
  worker.onerror = () => {
    fallback ??= setInterval(tick, 5000);
  };
  document.addEventListener("visibilitychange", wake);
  window.addEventListener("online", tick);
  return () => {
    worker.terminate();
    clearInterval(fallback);
    document.removeEventListener("visibilitychange", wake);
    window.removeEventListener("online", tick);
  };
}

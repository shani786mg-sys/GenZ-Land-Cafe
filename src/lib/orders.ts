"use client";

import { createStore } from "@/lib/store";
import type { FulfilmentMode, OrderStatus, PaymentStatus } from "@/lib/types";

export interface SavedOrder {
  reference: string;
  /** Opens this order. Kept out of URLs, so sharing a link shares nothing. */
  token: string;
}

const isSaved = (o: unknown): o is SavedOrder =>
  typeof o === "object" &&
  o !== null &&
  typeof (o as SavedOrder).reference === "string" &&
  typeof (o as SavedOrder).token === "string";

const saved = createStore<SavedOrder[]>([], {
  key: "genz-orders-v1",
  parse: (raw) => (Array.isArray(raw) ? raw.filter(isSaved).slice(0, 10) : []),
});

export const saveOrder = ({ reference, token }: SavedOrder) =>
  saved.set((all) => [{ reference, token }, ...all.filter((o) => o.reference !== reference)].slice(0, 10));

export const useOrderToken = (reference: string) =>
  saved.useSelect((all) => all.find((o) => o.reference === reference)?.token ?? null);

/** Long enough to cover retries, short enough that tomorrow's order is a new one */
const ATTEMPT_MS = 2 * 60 * 60 * 1000;

const attempt = createStore<{ key: string; at: number } | null>(null, {
  key: "genz-checkout-attempt-v1",
  parse: (raw) => {
    const r = raw as { key?: unknown; at?: unknown } | null;
    return typeof r?.key === "string" && typeof r.at === "number" ? { key: r.key, at: r.at } : null;
  },
});

/** crypto.randomUUID is missing on plain-http addresses, such as a phone on the LAN. */
function uuid(): string {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = ((b[6] ?? 0) & 0x0f) | 0x40;
  b[8] = ((b[8] ?? 0) & 0x3f) | 0x80;
  const hex = Array.from(b, (n) => n.toString(16).padStart(2, "0")).join("");
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
}

/**
 * The key that makes retries safe. It stays the same through double taps,
 * refreshes and lost connections until the server confirms an order.
 */
export const checkoutAttempt = {
  key(): string {
    const current = attempt.get();
    if (current && Date.now() - current.at < ATTEMPT_MS) return current.key;
    const next = { key: uuid(), at: Date.now() };
    attempt.set(next);
    return next.key;
  },
  finish: () => attempt.set(null),
};

export const paymentStatusLabels: Record<PaymentStatus, string> = {
  PENDING: "Not paid yet",
  PAID: "Paid",
  FAILED: "Payment failed",
  CANCELLED: "Nothing to pay",
  REFUNDED: "Refunded",
};

const statusLabels: Record<OrderStatus, { title: string; note: string }> = {
  RECEIVED: { title: "Order received", note: "The café has your order but hasn't accepted it yet." },
  ACCEPTED: { title: "Accepted", note: "The café has accepted your order." },
  PREPARING: { title: "Preparing", note: "Your food is being made." },
  READY: { title: "Ready", note: "Your food is ready and waiting to go out for delivery." },
  OUT_FOR_DELIVERY: { title: "Out for delivery", note: "Your order is on its way." },
  COMPLETED: { title: "Completed", note: "This order is finished." },
  REJECTED: { title: "Not accepted", note: "The café couldn't take this order. Call them if you have a question." },
  CANCELLED: { title: "Cancelled", note: "This order was cancelled. Call the café if you have a question." },
};

export const trackingLabel = (status: OrderStatus, mode: FulfilmentMode) =>
  status === "READY" && mode === "pickup"
    ? { title: "Ready for pickup", note: "Your order is waiting at the café." }
    : statusLabels[status];

export const isFinished = (status: OrderStatus) =>
  status === "COMPLETED" || status === "REJECTED" || status === "CANCELLED";

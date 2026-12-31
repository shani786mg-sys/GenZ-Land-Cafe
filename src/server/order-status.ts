import type { FulfilmentMode, OrderStatus, PaymentStatus } from "@/lib/types";
import type { PermissionKey } from "@/server/permissions";

type Step = Partial<Record<OrderStatus, PermissionKey>>;

/** From each status: where an order may go next, and who may move it there. */
const steps: Record<OrderStatus, Step> = {
  RECEIVED: { ACCEPTED: "orders.accept", REJECTED: "orders.accept", CANCELLED: "orders.cancel" },
  ACCEPTED: { PREPARING: "orders.prepare", CANCELLED: "orders.cancel" },
  PREPARING: { READY: "orders.prepare", CANCELLED: "orders.cancel" },
  READY: {
    OUT_FOR_DELIVERY: "orders.dispatch",
    COMPLETED: "orders.complete",
    CANCELLED: "orders.cancel",
  },
  OUT_FOR_DELIVERY: { COMPLETED: "orders.complete", CANCELLED: "orders.cancel" },
  COMPLETED: {},
  REJECTED: {},
  CANCELLED: {},
};

/** The permission a move needs, or null when the workflow doesn't allow it. */
export function permissionFor(
  from: OrderStatus,
  to: OrderStatus,
  mode: FulfilmentMode,
): PermissionKey | null {
  if (from === "READY" && to === "COMPLETED" && mode !== "pickup") return null;
  if ((from === "OUT_FOR_DELIVERY" || to === "OUT_FOR_DELIVERY") && mode !== "delivery") return null;
  return steps[from][to] ?? null;
}

export const nextStatuses = (from: OrderStatus, mode: FulfilmentMode): OrderStatus[] =>
  (Object.keys(steps[from]) as OrderStatus[]).filter((to) => permissionFor(from, to, mode));

const paymentSteps: Record<PaymentStatus, PaymentStatus[]> = {
  PENDING: ["PAID", "FAILED", "CANCELLED"],
  FAILED: ["PAID", "CANCELLED"],
  PAID: ["REFUNDED"],
  CANCELLED: [],
  REFUNDED: [],
};

export const canMovePayment = (from: PaymentStatus, to: PaymentStatus) =>
  paymentSteps[from].includes(to);

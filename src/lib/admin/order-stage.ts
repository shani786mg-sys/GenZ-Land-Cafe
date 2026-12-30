import type { StaffOrder } from "@/lib/admin/types";
import type { OrderStatus, PaymentStatus } from "@/lib/types";

export const stages = [
  { id: "new", label: "New" },
  { id: "accepted", label: "Accepted" },
  { id: "preparing", label: "Preparing" },
  { id: "ready", label: "Ready" },
  { id: "out", label: "Out for delivery" },
] as const;
export type Stage = (typeof stages)[number]["id"] | "done";

export function stageOf(order: Pick<StaffOrder, "status" | "readyAt">): Stage {
  switch (order.status) {
    case "RECEIVED":
      return "new";
    case "ACCEPTED":
      return "accepted";
    case "PREPARING":
      return order.readyAt ? "ready" : "preparing";
    case "READY_FOR_PICKUP":
      return "ready";
    case "OUT_FOR_DELIVERY":
      return "out";
    default:
      return "done";
  }
}

export const statusNames: Record<OrderStatus, string> = {
  RECEIVED: "New",
  ACCEPTED: "Accepted",
  PREPARING: "Preparing",
  READY_FOR_PICKUP: "Ready for pickup",
  OUT_FOR_DELIVERY: "Out for delivery",
  COMPLETED: "Completed",
  REJECTED: "Rejected",
  CANCELLED: "Cancelled",
};

export const statusName = (order: Pick<StaffOrder, "status" | "readyAt">) =>
  order.status === "PREPARING" && order.readyAt ? "Ready to dispatch" : statusNames[order.status];

export const paymentNames: Record<PaymentStatus, string> = {
  PENDING: "Not paid yet",
  PAID: "Paid",
  FAILED: "Not collected",
  CANCELLED: "Nothing to pay",
  REFUNDED: "Refunded",
};

/** Said on the button that moves an order there */
export const moveNames: Partial<Record<OrderStatus, string>> = {
  ACCEPTED: "Accept",
  PREPARING: "Start preparing",
  OUT_FOR_DELIVERY: "Dispatch",
  COMPLETED: "Complete",
};

/** When the order entered its current status */
export const since = (order: StaffOrder) => order.history.at(-1)?.at ?? order.placedAt;

export function duration(ms: number): string {
  const minutes = Math.max(0, Math.floor(ms / 60_000));
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  return hours < 24 ? `${hours} h ${minutes % 60} min` : `${Math.floor(hours / 24)} d`;
}

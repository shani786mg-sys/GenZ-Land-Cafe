"use client";

import { Bike, Printer, Store } from "lucide-react";
import { useState } from "react";
import { useCan } from "@/components/admin/admin-context";
import { TextArea } from "@/components/checkout/field";
import { button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { actOnOrder } from "@/lib/admin/live";
import { moveNames } from "@/lib/admin/order-stage";
import type { StaffOrder } from "@/lib/admin/types";

export function ModeLabel({ order }: { order: Pick<StaffOrder, "mode" | "zoneName"> }) {
  const Icon = order.mode === "pickup" ? Store : Bike;
  return (
    <span className="inline-flex items-center gap-1.5">
      <Icon size={16} className="shrink-0 text-primary" aria-hidden />
      {order.mode === "pickup" ? "Pickup" : `Delivery${order.zoneName ? `, ${order.zoneName}` : ""}`}
    </span>
  );
}

export function ItemList({ order, large = false }: { order: StaffOrder; large?: boolean }) {
  return (
    <ul className={large ? "space-y-3 text-xl" : "space-y-1.5"}>
      {order.items.map((item, i) => (
        <li key={i} className="flex gap-2.5">
          <span className={`price shrink-0 text-primary ${large ? "min-w-9" : "min-w-6"}`}>{item.quantity}×</span>
          <div className="min-w-0">
            <p className="leading-snug font-bold">{item.name}</p>
            {item.detail && <p className={`leading-snug text-muted ${large ? "text-base" : "text-sm"}`}>{item.detail}</p>}
            {item.instructions && (
              <p className={`mt-0.5 border-l-2 border-primary pl-2 leading-snug font-semibold break-words ${large ? "text-lg" : "text-sm"}`}>
                {item.instructions}
              </p>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

const reasons = {
  REJECTED: ["An item has run out", "Too busy right now", "We don't deliver to that address", "Couldn't reach the customer"],
  CANCELLED: ["The customer asked to cancel", "An item has run out", "Couldn't reach the customer", "Nobody was at the address"],
};

/** The next step for an order, and only the steps this person may take. */
export function OrderActions({ order, full = false }: { order: StaffOrder; full?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [ending, setEnding] = useState<"REJECTED" | "CANCELLED" | null>(null);

  const act = async (action: Parameters<typeof actOnOrder>[1]) => {
    setBusy(true);
    const worked = await actOnOrder(order, action);
    setBusy(false);
    return worked;
  };

  const moves = order.nextStatuses.filter((s) => s !== "REJECTED" && s !== "CANCELLED" && s !== "READY_FOR_PICKUP");
  const canReject = order.nextStatuses.includes("REJECTED");
  const canCancel = order.nextStatuses.includes("CANCELLED") && !canReject;
  // A delivery normally leaves after the kitchen says it's ready, but it can go sooner.
  const main = order.canMarkReady ? "ready" : moves[0];
  const early = full && order.canMarkReady && moves.includes("OUT_FOR_DELIVERY");
  if (!main && !canReject && !(full && canCancel)) return null;

  return (
    <div className="flex flex-wrap gap-2">
      {main && (
        <button
          type="button"
          disabled={busy}
          aria-label={`${main === "ready" ? "Mark ready" : moveNames[main]}, ${order.reference}`}
          onClick={() => void act(main === "ready" ? "ready" : { status: main })}
          className={button("primary", full ? "md" : "sm", "flex-1 whitespace-nowrap")}
        >
          {busy ? "Saving…" : main === "ready" ? "Mark ready" : moveNames[main]}
        </button>
      )}
      {early && (
        <button
          type="button"
          disabled={busy}
          onClick={() => void act({ status: "OUT_FOR_DELIVERY" })}
          className={button("outline", "md", "flex-1 whitespace-nowrap")}
        >
          Dispatch now
        </button>
      )}
      {canReject && (
        <button
          type="button"
          disabled={busy}
          aria-label={`Reject, ${order.reference}`}
          onClick={() => setEnding("REJECTED")}
          className={button("outline", full ? "md" : "sm")}
        >
          Reject
        </button>
      )}
      {full && canCancel && (
        <button
          type="button"
          disabled={busy}
          onClick={() => setEnding("CANCELLED")}
          className={button("outline", "md", "text-danger")}
        >
          Cancel order
        </button>
      )}
      {ending && (
        <ReasonDialog
          order={order}
          status={ending}
          busy={busy}
          onClose={() => setEnding(null)}
          onConfirm={(note) => void act({ status: ending, note }).then((worked) => worked && setEnding(null))}
        />
      )}
    </div>
  );
}

function ReasonDialog({
  order,
  status,
  busy,
  onClose,
  onConfirm,
}: {
  order: StaffOrder;
  status: "REJECTED" | "CANCELLED";
  busy: boolean;
  onClose: () => void;
  onConfirm: (note: string) => void;
}) {
  const [note, setNote] = useState("");
  const [error, setError] = useState<string>();
  const verb = status === "REJECTED" ? "Reject" : "Cancel";
  return (
    <Sheet title={`${verb} ${order.reference}`} side="bottom" width="30rem" onClose={onClose}>
      <form
        className="space-y-5 overflow-y-auto p-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (note.trim().length < 3) return setError("Choose or type a reason.");
          onConfirm(note.trim());
        }}
      >
        <div className="flex flex-wrap gap-2">
          {reasons[status].map((r) => (
            <button
              key={r}
              type="button"
              aria-pressed={note === r}
              onClick={() => {
                setNote(r);
                setError(undefined);
              }}
              className="min-h-11 rounded-sm border border-control px-3 text-left text-sm font-semibold hover:border-foreground aria-pressed:border-primary aria-pressed:text-primary"
            >
              {r}
            </button>
          ))}
        </div>
        <TextArea
          id="reason"
          label="Reason"
          rows={2}
          maxLength={300}
          value={note}
          error={error}
          onChange={(e) => {
            setNote(e.target.value);
            setError(undefined);
          }}
        />
        <p className="text-sm text-muted">
          Only staff see this and it can&apos;t be edited later, so leave out customer details. The customer sees
          that the order was {status === "REJECTED" ? "not accepted" : "cancelled"}. Call them if they need to know why.
        </p>
        <div className="flex gap-2">
          <button type="button" onClick={onClose} className={button("outline", "md", "flex-1")}>
            Keep the order
          </button>
          <button
            type="submit"
            disabled={busy}
            className={button("primary", "md", "flex-1 bg-danger hover:bg-danger/85")}
          >
            {busy ? "Saving…" : `${verb} order`}
          </button>
        </div>
      </form>
    </Sheet>
  );
}

export function PrintLinks({ order }: { order: Pick<StaffOrder, "id"> }) {
  const can = useCan();
  const link = button("outline", "sm", "flex-1 whitespace-nowrap");
  return (
    <div className="flex gap-2">
      {can("orders.amounts") && (
        <a href={`/admin/print/receipt/${order.id}`} target="_blank" className={link}>
          <Printer size={16} aria-hidden />
          Receipt
        </a>
      )}
      <a href={`/admin/print/kitchen/${order.id}`} target="_blank" className={link}>
        <Printer size={16} aria-hidden />
        Kitchen ticket
      </a>
    </div>
  );
}

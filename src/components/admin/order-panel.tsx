"use client";

import { Phone } from "lucide-react";
import { useEffect, useState } from "react";
import { useCan } from "@/components/admin/admin-context";
import { ItemList, ModeLabel, OrderActions, PrintLinks } from "@/components/admin/order-parts";
import { StatusBadge } from "@/components/admin/ui";
import { button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { adminApi, failure, notify } from "@/lib/admin/client";
import { formatClock, formatDateTime } from "@/lib/admin/dates";
import { actOnOrder, applyOrder, closeOrder, loadOrder, useLive, useOpenOrder } from "@/lib/admin/live";
import { paymentNames, statusNames } from "@/lib/admin/order-stage";
import type { StaffOrder } from "@/lib/admin/types";
import { paymentLabels } from "@/lib/payment";
import { formatPrice } from "@/lib/pricing";

/** Everything about one order. Opens over any page of the portal. */
export function OrderPanel() {
  const open = useOpenOrder();
  const live = useLive().orders.find((o) => o.id === open?.id);
  const isLive = live !== undefined;
  const id = open?.id;

  // Also asks again when it leaves the live list, because a colleague finished it.
  useEffect(() => {
    if (id && !isLive) void loadOrder(id);
  }, [id, isLive]);

  if (!open) return null;
  const order = live ?? open.order;
  return (
    <Sheet title={order?.reference ?? "Order"} side="full" onClose={closeOrder}>
      {order ? <Details order={order} /> : <p className="p-5 text-muted">Loading…</p>}
    </Sheet>
  );
}

function Details({ order }: { order: StaffOrder }) {
  const can = useCan();
  const unseen = can("orders.accept") && order.status === "RECEIVED" && !order.acknowledged;

  useEffect(() => {
    if (unseen) void actOnOrder(order, "acknowledge");
    // Once per order, not each time the live list hands over a new copy of it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order.id, unseen]);

  const { customer, totals } = order;
  // A delivery that is ready has no status of its own, so it's shown from its time.
  const history = [
    ...order.history.map((h) => ({ ...h, name: statusNames[h.status] })),
    ...(order.readyAt && order.mode === "delivery"
      ? [{ name: "Ready to dispatch", at: order.readyAt, by: null, note: null }]
      : []),
  ].sort((a, b) => a.at.localeCompare(b.at));

  return (
    <>
      <div className="min-h-0 flex-1 space-y-6 overflow-y-auto p-5">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <StatusBadge order={order} />
          <ModeLabel order={order} />
          <span className="text-sm text-muted">{formatDateTime(order.placedAt)}</span>
        </div>

        {(order.instructions || order.hiddenNote) && (
          <div className="rounded-sm border border-primary p-4">
            <h3 className="text-sm font-bold text-primary">Order note</h3>
            <p className="mt-1 break-words">
              {order.instructions ?? "The customer left a note. Ask whoever is handling orders."}
            </p>
          </div>
        )}

        <ItemList order={order} />

        {totals && (
          <dl className="space-y-1.5 border-t border-border pt-4">
            <Line label="Subtotal" value={formatPrice(totals.subtotal)} />
            {totals.discount > 0 && <Line label="Discount" value={`−${formatPrice(totals.discount)}`} />}
            {order.mode === "delivery" && <Line label="Delivery" value={formatPrice(totals.deliveryFee)} />}
            <div className="flex items-baseline justify-between pt-1">
              <dt className="font-bold">Total</dt>
              <dd className="price text-2xl text-primary">{formatPrice(totals.total)}</dd>
            </div>
          </dl>
        )}

        {order.payment && <Payment order={order} />}

        {customer && (
          <div className="border-t border-border pt-4">
            <h3 className="font-bold">Customer</h3>
            {customer.removed ? (
              <p className="mt-1 text-muted">Their details were removed under your privacy setting.</p>
            ) : (
              <>
                <p className="mt-1">{customer.name}</p>
                {customer.address && (
                  <p className="break-words text-muted">
                    {[customer.address, customer.addressDetails, order.zoneName].filter(Boolean).join(", ")}
                  </p>
                )}
                <a href={`tel:${customer.phone}`} className={button("outline", "sm", "mt-3")}>
                  <Phone size={16} aria-hidden />
                  {customer.phone.replace(/^\+92(\d{3})/, "0$1 ")}
                </a>
              </>
            )}
          </div>
        )}

        <div className="border-t border-border pt-4">
          <h3 className="font-bold">History</h3>
          <ol className="mt-2 space-y-2">
            {history.map((h) => (
              <li key={h.name} className="grid grid-cols-[4.5rem_1fr] gap-2 text-sm">
                <span className="text-muted tabular-nums">{formatClock(h.at)}</span>
                <span>
                  <span className="font-semibold">{h.name}</span>
                  {h.by && <span className="text-muted"> by {h.by}</span>}
                  {h.note && <span className="block break-words text-muted">{h.note}</span>}
                </span>
              </li>
            ))}
          </ol>
        </div>
        <PrintLinks order={order} />
      </div>
      {order.nextStatuses.length > 0 || order.canMarkReady ? (
        <div className="pb-safe shrink-0 border-t border-border px-5 pt-4">
          <OrderActions key={order.status} order={order} full />
        </div>
      ) : null}
    </>
  );
}

const Line = ({ label, value }: { label: string; value: string }) => (
  <div className="flex justify-between">
    <dt className="text-muted">{label}</dt>
    <dd className="price">{value}</dd>
  </div>
);

function Payment({ order }: { order: StaffOrder }) {
  const can = useCan();
  const [busy, setBusy] = useState(false);
  const { payment, totals } = order;
  if (!payment || !totals) return null;
  const ended = order.status === "REJECTED" || order.status === "CANCELLED";
  const canCollect =
    can("payments.update") && !ended && (payment.status === "PENDING" || payment.status === "FAILED");
  const canRefund = can("payments.update") && payment.status === "PAID";

  const record = async (status: "PAID" | "REFUNDED") => {
    setBusy(true);
    const result = await adminApi<StaffOrder>(`/orders/${order.id}/payment`, { method: "PATCH", body: { status } });
    setBusy(false);
    if (!result.ok) return notify(failure(result), "bad");
    applyOrder(result.data);
    notify(status === "PAID" ? "Cash recorded." : "Refund recorded.");
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
      <div>
        <h3 className="font-bold">{paymentLabels[payment.method]}</h3>
        <p className={payment.status === "PAID" ? "text-success" : "text-muted"}>{paymentNames[payment.status]}</p>
      </div>
      {canCollect && (
        <button type="button" disabled={busy} onClick={() => void record("PAID")} className={button("outline", "sm")}>
          Record {formatPrice(totals.total)} received
        </button>
      )}
      {canRefund && (
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            if (window.confirm(`Record that ${formatPrice(totals.total)} was given back? This can't be undone.`))
              void record("REFUNDED");
          }}
          className={button("outline", "sm")}
        >
          Record refund
        </button>
      )}
    </div>
  );
}

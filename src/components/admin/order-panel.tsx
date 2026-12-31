"use client";

import { History, MapPin, Phone } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useCan } from "@/components/admin/admin-context";
import { ItemList, localPhone, ModeLabel, OrderActions, PrintLinks } from "@/components/admin/order-parts";
import { StatusBadge } from "@/components/admin/ui";
import { button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { adminApi, failure, notify } from "@/lib/admin/client";
import { formatClock, formatDate, formatDateTime } from "@/lib/admin/dates";
import { actOnOrder, applyOrder, closeOrder, loadOrder, useLive, useOpenOrder } from "@/lib/admin/live";
import { paymentNames, statusNames } from "@/lib/admin/order-stage";
import type { StaffOrder } from "@/lib/admin/types";
import { isFinished } from "@/lib/orders";
import { paymentLabels } from "@/lib/payment";
import { formatPrice } from "@/lib/pricing";

/** Everything about one order. Opens over any page of the portal. */
export function OrderPanel() {
  const open = useOpenOrder();
  const { orders, lost } = useLive();
  const live = orders.find((o) => o.id === open?.id);
  const isLive = live !== undefined;
  const id = open?.id;
  const order = live ?? open?.order;
  const pending = order && !isFinished(order.status);

  // Also asks again when it leaves the live list, because a colleague finished it.
  useEffect(() => {
    if (!id || isLive) return;
    void loadOrder(id);
    if (!pending) return;
    const timer = setInterval(() => void loadOrder(id), 10_000);
    return () => clearInterval(timer);
  }, [id, isLive, pending]);

  if (!open) return null;
  return (
    <Sheet title={order?.reference ?? "Order"} side="full" width="33rem" onClose={closeOrder}>
      {lost && pending && <p role="status" className="px-5 pt-3 text-danger">Offline. Showing the last known status.</p>}
      {order ? <Details key={order.id} order={order} /> : <p role="status" className="p-5 text-muted">Loading…</p>}
    </Sheet>
  );
}

function Details({ order }: { order: StaffOrder }) {
  const can = useCan();
  const timeline = useRef<HTMLHeadingElement>(null);
  const unseen = can("orders.accept") && order.status === "RECEIVED" && !order.acknowledged;

  useEffect(() => {
    if (unseen) void actOnOrder(order, "acknowledge");
    // Once per order, not each time the live list hands over a new copy of it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order.id, unseen]);

  const { customer, totals } = order;
  const count = order.items.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <>
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain p-5 wrap-anywhere">
        <div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span role="status"><StatusBadge order={order} /></span>
            <ModeLabel order={order} />
            <button
              type="button"
              className="ml-auto inline-flex min-h-9 items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
              onClick={() => {
                timeline.current?.focus({ preventScroll: true });
                timeline.current?.scrollIntoView({ block: "start" });
              }}
            >
              <History size={16} aria-hidden /> Timeline
            </button>
          </div>
          <p className="text-sm text-muted">
            Placed <time dateTime={order.placedAt}>{formatDate(order.placedAt)}, {formatClock(order.placedAt)}</time>
            {order.estimatedMinutes !== null && ` · ${order.estimatedMinutes} min estimate`}
          </p>
        </div>

        {customer && (
          <section className="rounded-md border border-border bg-background p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm text-muted">Customer</h3>
                <p className="font-bold">{customer.removed ? "Details removed" : customer.name}</p>
              </div>
              {!customer.removed && (
                <a href={`tel:${customer.phone}`} className={button("outline", "sm")}>
                  <Phone size={16} className="text-primary" aria-hidden />
                  {localPhone(customer.phone)}
                </a>
              )}
            </div>
            {!customer.removed && order.mode === "delivery" && (
              <div className="mt-3 border-t border-border pt-3">
                <h4 className="flex items-center gap-1.5 text-sm text-muted">
                  <MapPin size={15} aria-hidden /> Delivery address
                </h4>
                <p className="mt-1 font-semibold">{[customer.address, order.zoneName].filter(Boolean).join(", ")}</p>
                {customer.addressDetails && <p className="text-muted">{customer.addressDetails}</p>}
                {customer.location && (
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${customer.location.latitude},${customer.location.longitude}`}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-2 inline-block font-semibold text-primary underline"
                  >
                    Open delivery pin
                  </a>
                )}
              </div>
            )}
          </section>
        )}

        {(order.instructions || order.hiddenNote) && (
          <div className="rounded-sm border border-primary p-4">
            <h3 className="text-sm font-bold text-primary">Order note</h3>
            <p className="mt-1 break-words">
              {order.instructions ?? "The customer left a note. Ask whoever is handling orders."}
            </p>
          </div>
        )}

        <section>
          <h3 className="font-bold">Order items <span className="text-muted">({count})</span></h3>
          <ItemList order={order} priced />
        </section>

        {totals && (
          <dl aria-label="Pricing breakdown" className="space-y-1.5 border-t border-border pt-4">
            <Line label="Subtotal" value={formatPrice(totals.subtotal)} />
            {totals.discount > 0 && <Line label={totals.discountLabel ?? "Discount"} value={`−${formatPrice(totals.discount)}`} />}
            {order.mode === "delivery" && <Line label="Delivery fee" value={formatPrice(totals.deliveryFee)} />}
            <div className="flex items-baseline justify-between pt-1">
              <dt className="font-bold">Total</dt>
              <dd className="price text-2xl text-primary">{formatPrice(totals.total)}</dd>
            </div>
          </dl>
        )}

        {order.payment && <Payment order={order} />}

        <div className="border-t border-border pt-4">
          <h3 ref={timeline} tabIndex={-1} className="scroll-mt-4 font-bold">Status timeline</h3>
          <ol aria-label="Status timeline" className="mt-4 ml-1.5 text-sm">
            {order.history.map((step) => {
              const current = step.status === order.status;
              const stopped = step.status === "CANCELLED" || step.status === "REJECTED";
              return (
                <li
                  key={step.status}
                  aria-current={current ? "step" : undefined}
                  className="relative border-l border-control pb-4 pl-5 last:border-transparent last:pb-0"
                >
                  <span
                    aria-hidden
                    className={`absolute top-1 -left-1.5 size-3 rounded-full ring-4 ring-surface ${
                      stopped ? "bg-danger" : current ? "bg-primary" : "bg-control"
                    }`}
                  />
                  <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                    <span className={`font-bold ${stopped ? "text-danger" : current ? "text-primary" : ""}`}>
                      {statusNames[step.status]}
                    </span>
                    <time className="text-muted tabular-nums" dateTime={step.at}>{formatDateTime(step.at)}</time>
                  </div>
                  {step.by && <p className="text-muted">{step.by}</p>}
                  {step.note && <p className="mt-1 text-muted">{step.note}</p>}
                </li>
              );
            })}
          </ol>
        </div>
        <PrintLinks order={order} />
      </div>
      {order.nextStatuses.length > 0 ? (
        <div className="pb-safe shrink-0 border-t border-border px-5 pt-4">
          <OrderActions key={order.status} order={order} full />
        </div>
      ) : null}
    </>
  );
}

const Line = ({ label, value }: { label: string; value: string }) => (
  <div className="flex justify-between gap-3">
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

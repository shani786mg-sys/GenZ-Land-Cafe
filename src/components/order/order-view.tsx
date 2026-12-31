"use client";

import { Phone } from "lucide-react";
import { useEffect, useState } from "react";
import { TrackForm } from "@/components/order/track-form";
import { button } from "@/components/ui/button";
import { PageIntro } from "@/components/ui/page-intro";
import { site } from "@/config/site";
import { api, type ApiResult } from "@/lib/api";
import { isFinished, paymentStatusLabels, trackingLabel, useOrderToken } from "@/lib/orders";
import { paymentLabels } from "@/lib/payment";
import { formatPrice } from "@/lib/pricing";
import { useHydrated } from "@/lib/store";
import type { TrackedOrder } from "@/lib/types";

const POLL_MS = 5_000;

const time = new Intl.DateTimeFormat("en-PK", {
  timeZone: "Asia/Karachi",
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
});

/** Loads the order, then keeps it current while the page is on screen. */
function useOrder(reference: string, token: string | null) {
  const [state, setState] = useState<{
    reference: string;
    token: string;
    result: ApiResult<TrackedOrder>;
    stale: boolean;
  } | null>(null);
  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    let loading = false;
    let finished = false;
    const load = async () => {
      if (loading || finished) return;
      clearTimeout(timer);
      if (document.visibilityState === "visible") {
        loading = true;
        const next = await api<TrackedOrder>(`/orders/${reference}`, {
          headers: { "X-Order-Token": token },
          signal: controller.signal,
        });
        loading = false;
        if (controller.signal.aborted) return;
        finished = next.ok ? isFinished(next.data.status) : next.code === "ORDER_NOT_FOUND";
        setState((last) => {
          // A transient failure can keep the last verified status, but never
          // reuse it for another order or after the server denies access.
          if (!next.ok && next.code !== "ORDER_NOT_FOUND" && last?.reference === reference &&
              last.token === token && last.result.ok) return { ...last, stale: true };
          return { reference, token, result: next, stale: false };
        });
        if (finished) return;
      }
      timer = setTimeout(load, POLL_MS);
    };
    void load();
    document.addEventListener("visibilitychange", load);
    window.addEventListener("online", load);
    return () => {
      controller.abort();
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", load);
      window.removeEventListener("online", load);
    };
  }, [reference, token]);
  return state?.reference === reference && state.token === token ? state : null;
}

export function OrderView({ reference }: { reference: string }) {
  const hydrated = useHydrated();
  const token = useOrderToken(reference);
  const state = useOrder(reference, token);
  const result = state?.result;

  if (hydrated && (!token || (result && !result.ok && result.code === "ORDER_NOT_FOUND"))) {
    return (
      <>
        <PageIntro title="Find your order" />
        <div className="wrap pb-20">
          <p className="mb-6 max-w-[56ch] text-muted">
            This order isn&apos;t saved on this device. Enter the mobile number it was placed with.
          </p>
          <TrackForm initialReference={reference} />
        </div>
      </>
    );
  }
  if (!result?.ok) {
    return (
      <>
        <PageIntro title="Your order" />
        <div className="wrap min-h-[50svh]" role="status">
          <p className="text-muted">
            {result ? `${result.message} We'll keep trying.` : "Loading your order…"}
          </p>
        </div>
      </>
    );
  }

  const order = result.data;
  const current = trackingLabel(order.status, order.mode);
  return (
    <>
      <PageIntro title={current.title} />
      <div className="wrap grid gap-10 pb-20 lg:grid-cols-[1fr_26rem] lg:gap-16">
        <div className="space-y-8">
          <div>
            <p role="status" className="text-lg">
              {current.note}
              {state?.stale && (
                <span className="mt-2 block text-sm text-primary">
                  Showing the last confirmed status. Trying to reconnect…
                </span>
              )}
            </p>
            <p className="mt-4 text-muted">Order reference</p>
            <p className="price text-3xl text-primary">{order.reference}</p>
            <p className="mt-1 text-sm text-muted">
              Keep this reference. With your mobile number, it opens this page on any device.
            </p>
          </div>

          <section aria-labelledby="progress-title">
            <h2 id="progress-title" className="display-heading mb-4">
              Progress
            </h2>
            <ol className="border-l border-border">
              {order.history.map((step) => (
                <li key={step.at + step.status} aria-current={step.status === order.status ? "step" : undefined} className="relative pb-5 pl-6 last:pb-0">
                  <span
                    aria-hidden
                    className={`absolute top-1.5 -left-[5px] size-2.5 rounded-full ${
                      step.status === order.status ? "bg-primary" : "bg-control"
                    }`}
                  />
                  <p className="font-bold">{trackingLabel(step.status, order.mode).title}</p>
                  <time dateTime={step.at} className="text-sm text-muted">
                    {time.format(new Date(step.at))}
                  </time>
                </li>
              ))}
            </ol>
          </section>

          <dl className="grid gap-5 border-t border-border pt-6 sm:grid-cols-2">
            <div>
              <dt className="text-muted">{order.mode === "pickup" ? "Collect from" : "Delivering to"}</dt>
              <dd className="font-semibold">
                {order.mode === "pickup"
                  ? `${site.address.street}, ${site.address.locality}`
                  : order.zoneName}
              </dd>
            </div>
            {order.payment && (
              <div>
                <dt className="text-muted">Payment</dt>
                <dd className="font-semibold">
                  {paymentLabels[order.payment.method]}: {paymentStatusLabels[order.payment.status]}
                </dd>
              </div>
            )}
            {order.estimatedMinutes !== null && !isFinished(order.status) && (
              <div>
                <dt className="text-muted">Usual time</dt>
                <dd className="font-semibold">About {order.estimatedMinutes} minutes once accepted</dd>
              </div>
            )}
          </dl>

          <a href={site.phone.href} className={button("outline", "lg")}>
            <Phone size={20} aria-hidden />
            Call the café
          </a>
        </div>

        <aside aria-labelledby="summary-title" className="h-fit rounded-md bg-surface p-5 lg:sticky lg:top-28">
          <h2 id="summary-title" className="font-display text-2xl font-bold uppercase">
            Order summary
          </h2>
          <ul className="my-3 space-y-3 border-y border-border py-4">
            {order.items.map((item, i) => (
              <li key={i} className="flex gap-3">
                <span className="font-bold tabular-nums">{item.quantity}×</span>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{item.name}</p>
                  {item.detail && <p className="text-sm text-muted">{item.detail}</p>}
                  {item.instructions && (
                    <p className="text-sm break-words text-muted">“{item.instructions}”</p>
                  )}
                </div>
                <span className="price">{formatPrice(item.lineTotal)}</span>
              </li>
            ))}
          </ul>
          <dl className="space-y-2">
            <Row label="Subtotal" value={formatPrice(order.totals.subtotal)} />
            {order.totals.discount > 0 && (
              <Row label={order.totals.discountLabel ?? "Discount"} value={`−${formatPrice(order.totals.discount)}`} />
            )}
            {order.mode === "delivery" && (
              <Row label="Delivery" value={formatPrice(order.totals.deliveryFee)} />
            )}
            <div className="flex items-baseline justify-between gap-4 border-t border-border pt-3">
              <dt className="font-bold">Total</dt>
              <dd className="price text-2xl text-primary">{formatPrice(order.totals.total)}</dd>
            </div>
          </dl>
        </aside>
      </div>
    </>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-muted">{label}</dt>
      <dd className="price">{value}</dd>
    </div>
  );
}

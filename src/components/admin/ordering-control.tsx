"use client";

import Link from "next/link";
import { useState } from "react";
import { useCan } from "@/components/admin/admin-context";
import { Switch } from "@/components/admin/ui";
import { TextArea } from "@/components/checkout/field";
import { Sheet } from "@/components/ui/sheet";
import { adminApi, failure, notify } from "@/lib/admin/client";
import { applyOrdering, useLive } from "@/lib/admin/live";
import type { OrderingControl as Control } from "@/lib/admin/types";

/** The most important fact first: can a customer order right now? */
function summary(o: Control): { text: string; tone: "good" | "gold" | "bad" } {
  if (!o.live) return { text: "Ordering off", tone: "bad" };
  const delivery = o.offersDelivery && !o.deliveryPaused;
  const pickup = o.offersPickup && !o.pickupPaused;
  if (!delivery && !pickup) return { text: "Everything paused", tone: "bad" };
  if (!o.openNow) return { text: "Closed now", tone: "gold" };
  if (o.offersDelivery && !delivery) return { text: "Delivery paused", tone: "gold" };
  if (o.offersPickup && !pickup) return { text: "Pickup paused", tone: "gold" };
  return { text: "Ordering open", tone: "good" };
}
const dots = { good: "bg-success", gold: "bg-primary", bad: "bg-danger" };

export function OrderingStatus() {
  const { ordering } = useLive();
  const can = useCan();
  const [open, setOpen] = useState(false);
  if (!ordering) return null;
  const { text, tone } = summary(ordering);
  const label = (
    <>
      <span aria-hidden className={`size-2.5 shrink-0 rounded-full ${dots[tone]}`} />
      {text}
    </>
  );
  if (!can("ordering.manage"))
    return <span className="inline-flex items-center gap-2 px-2 text-sm font-semibold whitespace-nowrap">{label}</span>;
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className="inline-flex min-h-11 items-center gap-2 rounded-sm border border-control px-3 text-sm font-semibold whitespace-nowrap hover:border-foreground max-[22.5rem]:px-2 max-[22.5rem]:text-xs"
      >
        {label}
      </button>
      {open && (
        <Sheet title="Online ordering" side="bottom" width="32rem" onClose={() => setOpen(false)}>
          <div className="overflow-y-auto p-5">
            <OrderingControls />
          </div>
        </Sheet>
      )}
    </>
  );
}

/** `brief` leaves out what is missing, for a page that lists it already. */
export function OrderingControls({ brief = false }: { brief?: boolean }) {
  const { ordering: o } = useLive();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string>();
  if (!o) return <p className="text-muted">Loading…</p>;

  const save = async (change: object, done: string) => {
    setBusy(true);
    const result = await adminApi<Control>("/ordering", { method: "PATCH", body: change });
    setBusy(false);
    if (!result.ok) return notify(failure(result), "bad");
    applyOrdering(result.data);
    notify(done);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4 rounded-sm border border-border bg-background px-4 py-3">
        <div>
          <p className="font-bold">Online ordering</p>
          <p className="text-sm text-muted">{summary(o).text}{o.developmentOnly && " · Development only"}</p>
        </div>
        <Switch
          label="Online ordering"
          checked={o.enabled}
          disabled={busy || (!o.enabled && o.missing.length > 0)}
          onChange={(enabled) =>
            void save(
              {
                enabled,
                pauseMessage: enabled ? null : message?.trim() || "Online ordering is paused. Please call us to order.",
              },
              enabled ? "Online ordering enabled." : "All online orders are stopped.",
            )
          }
        />
      </div>
      <div className="divide-y divide-border rounded-sm border border-border">
        {(["delivery", "pickup"] as const).map((mode) => {
          const name = mode === "delivery" ? "Delivery" : "Pickup";
          const offered = mode === "delivery" ? o.offersDelivery : o.offersPickup;
          const paused = mode === "delivery" ? o.deliveryPaused : o.pickupPaused;
          return (
            <div key={mode} className="flex items-center justify-between gap-4 px-4 py-2">
              <div>
                <p className="font-semibold">{name}</p>
                <p className="text-sm text-muted">
                  {!offered ? (
                    <Link href="/admin/delivery" className="underline hover:text-primary">
                      Not offered. Change it in Delivery Settings.
                    </Link>
                  ) : paused ? (
                    "Paused. Customers can still browse."
                  ) : (
                    "Taking orders when ordering is open"
                  )}
                </p>
              </div>
              <Switch
                label={`Take ${mode} orders`}
                checked={offered && !paused}
                disabled={!offered || busy}
                onChange={(on) =>
                  void save({ [`${mode}Paused`]: !on }, on ? `${name} is taking orders again.` : `${name} is paused.`)
                }
              />
            </div>
          );
        })}
      </div>

      {o.enabled ? (
        <div className="space-y-4">
          {!o.live && (
            <p className="text-danger">
              No orders can come in because something is missing: {o.missing.join("; ")}.
            </p>
          )}
          <TextArea
            id="pause-message"
            label="Message for customers while stopped"
            optional
            rows={2}
            maxLength={160}
            placeholder="Online ordering is paused. Please call us to order."
            value={message ?? ""}
            onChange={(e) => setMessage(e.target.value)}
          />
          <p className="text-sm text-muted">Orders already placed stay on your screens. Customers can still browse.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {o.pauseMessage && (
            <p className="text-muted">
              Customers see: <span className="text-foreground">{o.pauseMessage}</span>
            </p>
          )}
          {o.missing.length > 0 && !brief && (
            <div>
              <p className="font-semibold">Before ordering can open:</p>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-muted">
                {o.missing.map((m) => (
                  <li key={m}>{m}</li>
                ))}
              </ul>
              <Link href="/admin/settings" className="mt-3 inline-block font-semibold text-primary underline">
                See the setup checklist
              </Link>
            </div>
          )}
          {o.missing.length === 0 && (
            <p className="text-sm text-muted">
              Customers can order straight away during opening hours. Have someone watching Live Orders first.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

"use client";

import { useCatalog } from "@/components/catalog-provider";
import { Ticker } from "@/components/ui/ticker";
import { useDeliveryZone, usePreferences } from "@/lib/preferences";
import { computeTotals, formatPrice } from "@/lib/pricing";

export function OrderTotals({
  subtotal,
  discount,
}: {
  subtotal: number;
  discount: { amount: number; label: string } | null;
}) {
  const { mode } = usePreferences();
  const zone = useDeliveryZone();
  const { zones } = useCatalog().ordering;
  const totals = computeTotals(subtotal, mode, zone, discount?.amount);
  const feeUnknown = totals.deliveryFee === null;

  return (
    <dl className="space-y-2">
      <div className="flex justify-between gap-4">
        <dt className="text-muted">Subtotal</dt>
        <dd className="price">
          <Ticker value={totals.subtotal} format={formatPrice} />
        </dd>
      </div>
      {totals.discount > 0 && (
        <div className="flex justify-between gap-4 text-success">
          <dt className="min-w-0 break-words">{discount?.label ?? "Discount"}</dt>
          <dd className="price whitespace-nowrap">−{formatPrice(totals.discount)}</dd>
        </div>
      )}
      {mode === "delivery" && (
        <div className="flex justify-between gap-4">
          <dt className="text-muted">Delivery</dt>
          <dd className={feeUnknown ? "text-right text-muted" : "price"}>
            {totals.deliveryFee === null
              ? zones.length > 0
                ? "Choose your area"
                : "Charge not confirmed"
              : formatPrice(totals.deliveryFee)}
          </dd>
        </div>
      )}
      <div className="flex items-baseline justify-between gap-4 border-t border-border pt-3">
        <dt className="font-bold">{feeUnknown ? "Total before delivery" : "Total"}</dt>
        <dd className="price text-2xl text-primary">
          <Ticker value={totals.total} format={formatPrice} />
        </dd>
      </div>
    </dl>
  );
}

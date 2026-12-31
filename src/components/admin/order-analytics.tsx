"use client";

import {
  Bike, ChartNoAxesCombined, CircleX, PackageOpen, ShoppingBag, Store, Trophy, Wallet,
  type LucideIcon,
} from "lucide-react";
import type { Report } from "@/lib/admin/types";
import { formatPrice } from "@/lib/pricing";
import { OrderTrend } from "@/components/admin/order-trend";

export function OrderAnalytics({ report }: { report: Report }) {
  const { totals, averageOrderValue, placedByMode, bestSellers } = report;
  return (
    <>
      <dl aria-label="Online order totals" className="grid grid-cols-2 gap-3 sm:gap-4 md:max-lg:grid-cols-4 min-[1160px]:grid-cols-4">
        <Metric
          label="Completed sales"
          value={formatPrice(totals.sales)}
          detail={`${totals.completed} completed ${totals.completed === 1 ? "order" : "orders"}`}
          icon={Wallet}
          featured
        />
        <Metric label="Online orders" value={totals.placed} detail="Total placed" icon={ShoppingBag} />
        <Metric
          label="Average order value"
          value={averageOrderValue === null ? "—" : formatPrice(averageOrderValue)}
          detail="Per completed order"
          icon={ChartNoAxesCombined}
        />
        <Metric
          label="Cancelled orders"
          value={totals.cancelled}
          detail={`${totals.rejected} rejected separately`}
          icon={CircleX}
          warning={totals.cancelled > 0}
        />
      </dl>
      <div className="grid gap-4 md:grid-cols-[minmax(0,1.9fr)_minmax(17rem,1fr)]">
        <OrderTrend report={report} />
        <OrderMix counts={placedByMode} />
      </div>
      <BestSellers items={bestSellers} />
    </>
  );
}

function Metric({ label, value, detail, icon: Icon, featured, warning }: {
  label: string;
  value: string | number;
  detail: string;
  icon: LucideIcon;
  featured?: boolean;
  warning?: boolean;
}) {
  return (
    <div className={`relative isolate flex min-w-0 flex-col overflow-hidden rounded-[14px] border p-3.5 sm:p-5 ${
      featured ? "border-primary/40 bg-linear-to-br from-primary/18 via-surface to-surface" : "border-border bg-surface"
    }`}>
      {featured && (
        <div aria-hidden className="absolute inset-y-0 right-0 -z-10 w-1/2 bg-[radial-gradient(var(--color-primary)_1px,transparent_1px)] bg-size-[9px_9px] opacity-25 mask-linear-225 mask-linear-from-0% mask-linear-to-70%" />
      )}
      <dt className="flex flex-1 flex-col-reverse items-start justify-end gap-2 text-sm leading-snug font-semibold text-foreground sm:flex-row sm:items-center sm:justify-between">
        {label}
        <span className={`grid size-9 shrink-0 place-items-center rounded-[10px] ${
          featured ? "bg-primary text-background" : warning ? "bg-danger/10 text-danger" : "bg-primary/10 text-primary"
        }`}>
          <Icon size={19} aria-hidden />
        </span>
      </dt>
      <dd className={`mt-2 font-display text-4xl leading-none font-bold wrap-anywhere tabular-nums xl:text-[2.7rem] ${featured ? "text-primary" : ""}`}>
        {value}
      </dd>
      <dd className="mt-2 text-xs font-medium text-muted sm:text-sm">{detail}</dd>
    </div>
  );
}

function OrderMix({ counts }: { counts: Report["placedByMode"] }) {
  const total = counts.delivery + counts.pickup;
  const share = total ? (counts.delivery / total) * 100 : 0;
  return (
    <section aria-label="Delivery vs pickup" className="flex min-w-0 flex-col rounded-[14px] border border-border bg-surface p-5">
      <h2 className="text-lg font-bold">Delivery vs pickup</h2>
      <div className="relative mx-auto my-4 grid min-h-40 flex-1 place-items-center">
        <svg viewBox="0 0 160 160" className="size-40 -rotate-90" fill="none" aria-hidden>
          <circle cx="80" cy="80" r="76" stroke="var(--color-border)" strokeDasharray="1 4" />
          <circle cx="80" cy="80" r="60" stroke={total ? "var(--color-foreground)" : "var(--color-border)"} strokeWidth="17" />
          {share > 0 && (
            <circle cx="80" cy="80" r="60" pathLength="100" stroke="var(--color-primary)" strokeWidth="17" strokeDasharray={`${share} ${100 - share}`} />
          )}
          <circle cx="80" cy="80" r="46" stroke="var(--color-border)" />
        </svg>
        <div className="absolute text-center">
          <p className="font-display text-4xl leading-none font-bold tabular-nums">{total}</p>
          <p className="mt-1 text-xs text-muted">Placed</p>
        </div>
      </div>
      <dl className="space-y-2.5 text-sm">
        {(["delivery", "pickup"] as const).map((mode) => {
          const delivery = mode === "delivery";
          const Icon = delivery ? Bike : Store;
          const percent = delivery ? Math.round(share) : 100 - Math.round(share);
          return (
            <div key={mode} className="flex items-center justify-between gap-2">
              <dt className="flex items-center gap-2 font-semibold">
                <Icon aria-hidden size={17} className={delivery ? "text-primary" : "text-foreground"} />
                {delivery ? "Delivery" : "Pickup"}
              </dt>
              <dd className="flex gap-2 font-bold tabular-nums">
                {counts[mode]}
                <span className="w-12 text-right font-medium text-muted">{total ? `${percent}%` : "—"}</span>
              </dd>
            </div>
          );
        })}
      </dl>
    </section>
  );
}

function BestSellers({ items }: { items: Report["bestSellers"] }) {
  return (
    <section aria-label="Bestselling products" className="rounded-[14px] border border-border bg-surface p-5">
      <div className="flex flex-wrap items-center justify-between gap-1">
        <h2 className="flex items-center gap-2 text-lg font-bold">
          <Trophy aria-hidden size={19} className="text-primary" /> Bestselling products
        </h2>
        <p className="text-sm text-muted">Units sold in completed orders</p>
      </div>
      {items.length ? (
        <ol className="mt-4 divide-y divide-border">
          {items.slice(0, 5).map((item, index) => (
            <li key={`${item.name}-${index}`} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0 sm:gap-5">
              <span className={`grid size-8 shrink-0 place-items-center rounded-full text-sm font-bold ${
                index === 0 ? "bg-primary text-background" : "bg-background text-muted"
              }`}>{index + 1}</span>
              <div className="min-w-0 flex-1 wrap-anywhere sm:w-2/5 sm:flex-none">
                <p className="font-bold">{item.name}</p>
                <p className="text-xs text-muted">{item.category}</p>
              </div>
              <div aria-hidden className="h-2 flex-1 overflow-hidden rounded-full bg-border max-sm:hidden">
                <div className="h-full rounded-full bg-linear-to-r from-primary/65 to-primary" style={{ width: `${100 * item.quantity / items[0]!.quantity}%` }} />
              </div>
              <span className="text-right text-sm font-bold tabular-nums sm:w-20">{item.quantity} sold</span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="mt-4 flex items-center gap-3 border-t border-border pt-4 text-sm text-muted">
          <PackageOpen aria-hidden className="shrink-0" size={20} />
          No products sold in completed orders during this period.
        </p>
      )}
    </section>
  );
}

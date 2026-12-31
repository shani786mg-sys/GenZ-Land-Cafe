"use client";

import { ArrowRight, Bike, CheckCheck, ChefHat, ClipboardCheck, Inbox, Users } from "lucide-react";
import Link from "next/link";
import { useEffect, type ReactNode } from "react";
import { useCan } from "@/components/admin/admin-context";
import { OrderTable } from "@/components/admin/all-orders";
import { OrderingControls } from "@/components/admin/ordering-control";
import { OrderAnalytics } from "@/components/admin/order-analytics";
import { ReportPeriod } from "@/components/admin/report-period";
import { Empty, Failed, Loading, PageHead, Panel } from "@/components/admin/ui";
import { useResource } from "@/lib/admin/client";
import { useLive } from "@/lib/admin/live";
import type { Overview } from "@/lib/admin/types";
import { formatPrice } from "@/lib/pricing";

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function OverviewPage() {
  const can = useCan();
  const { data, error, reload } = useResource<Overview>("/overview");
  const { orders, ordering, loaded, day } = useLive();
  // Counts again whenever an order arrives or moves, or ordering is switched, not on a timer.
  const signature = orders
    .map((o) => `${o.id}${o.status}${o.readyAt}${o.payment?.status}`)
    .concat(String(ordering?.live), day ?? "")
    .join();
  useEffect(() => {
    if (loaded) reload();
  }, [signature, loaded, reload]);

  if (!data)
    return (
      <>
        <PageHead title="Overview" />
        {error ? <Failed message={error} retry={reload} /> : <Loading />}
      </>
    );

  const { sales, website, setup } = data;
  const side = can("ordering.manage") || !!setup;

  return (
    <div className="mx-auto max-w-[100rem] space-y-7">
      {error && <p role="alert" className="text-danger">Overview couldn’t refresh. Figures may be out of date.</p>}
      {sales ? (
        <ReportPeriod title="Online order analytics">
          {(report) => <OrderAnalytics report={report} />}
        </ReportPeriod>
      ) : (
        <>
          <PageHead title="Overview" />
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {Object.entries(data.today).map(([label, value]) => (
              <div key={label} className="rounded-[14px] border border-border bg-surface p-4">
                <dt className="text-sm text-muted first-letter:uppercase">{label} today</dt>
                <dd className="font-display text-4xl font-bold">{value}</dd>
              </div>
            ))}
          </dl>
        </>
      )}
      <div className="space-y-5">
        <OpenOrders data={data} />

        <div className={side ? "grid items-start gap-6 xl:grid-cols-[1fr_24rem]" : ""}>
          <div className="min-w-0 space-y-6">
            {sales && sales.unrecordedCash.count > 0 && (
              <p className="rounded-md border border-primary px-5 py-3">
                {count(sales.unrecordedCash.count, "completed order has", "completed orders have")} no cash recorded,
                worth <span className="price">{formatPrice(sales.unrecordedCash.amount)}</span>. Open{" "}
                <Link href="/admin/orders" className="font-semibold text-primary underline">
                  All Orders
                </Link>{" "}
                and record what was received.
              </p>
            )}

            <section aria-labelledby="recent">
              <div className="mb-3 flex items-center justify-between">
                <h2 id="recent" className="text-lg font-bold">
                  Recent orders
                </h2>
                <More href="/admin/orders">All orders</More>
              </div>
              {data.recent.length === 0 ? (
                <div className="rounded-[14px] border border-border bg-surface">
                  <Empty>No orders yet. They appear here as soon as a customer places one.</Empty>
                </div>
              ) : (
                <OrderTable orders={data.recent} brief />
              )}
            </section>
            {data.customers && (
              <div className="flex flex-wrap items-center gap-3 rounded-[14px] border border-border bg-surface p-5">
                <Users aria-hidden size={20} className="text-primary" />
                <h2 className="text-lg font-bold">Customers</h2>
                <span className="font-display text-3xl font-bold">{data.customers.total}</span>
                <span className="text-sm text-muted sm:ml-auto">{data.customers.lastWeek} new in the last 7 days</span>
              </div>
            )}
            {website && <Website website={website} />}
          </div>

          {side && (
            <div className="grid items-start gap-6 md:max-xl:grid-cols-2">
              {can("ordering.manage") && (
                <Panel title="Online ordering">
                  <OrderingControls brief={!!setup} />
                </Panel>
              )}
              {setup && <Setup items={setup} />}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function More({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="group inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-primary hover:text-hover">
      {children}
      <ArrowRight size={16} className="transition-transform group-hover:translate-x-0.5" aria-hidden />
    </Link>
  );
}

function OpenOrders({ data: { open, openAmount } }: { data: Overview }) {
  const stages = [
    { label: "Received", value: open.new, icon: Inbox },
    { label: "Accepted", value: open.accepted, icon: ClipboardCheck },
    { label: "Preparing", value: open.preparing, icon: ChefHat },
    { label: "Ready", value: open.ready, icon: CheckCheck },
    { label: "Out for delivery", value: open.outForDelivery, icon: Bike },
  ];
  const total = stages.reduce((sum, s) => sum + s.value, 0);
  return (
    <section aria-label="Open orders" className="rounded-[14px] border border-border bg-surface">
      <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-b border-border px-5 py-2">
        <p>
          <span className="font-bold">Right now · {count(total, "open order")}</span>
          {total > 0 && (
            <span className="text-muted">
              , worth <span className="price text-foreground">{formatPrice(openAmount)}</span> once completed
            </span>
          )}
        </p>
        <More href="/admin/live">Live orders</More>
      </header>
      <dl className="grid grid-cols-2 sm:grid-cols-5 sm:divide-x sm:divide-border">
        {stages.map((s) => (
          <div key={s.label} className="flex flex-col-reverse px-5 py-4">
            <dt className="mt-1 flex items-center gap-2 text-sm text-muted">
              <s.icon size={16} aria-hidden className="shrink-0" /> {s.label}
            </dt>
            <dd
              className={`font-display text-4xl leading-tight font-bold tabular-nums ${s.value ? "text-primary" : "text-muted"}`}
            >
              {s.value}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** What is left to do before, or to improve, online ordering. Gone once all is done. */
function Setup({ items }: { items: NonNullable<Overview["setup"]> }) {
  const left = items.filter((i) => !i.done).sort((a, b) => Number(b.required) - Number(a.required));
  if (left.length === 0) return null;
  const done = items.length - left.length;
  return (
    <Panel title="Finish setting up" note={`${done} of ${items.length} done`}>
      <div aria-hidden className="h-1.5 overflow-hidden rounded-full bg-border">
        <div className="h-full rounded-full bg-primary" style={{ width: `${(done / items.length) * 100}%` }} />
      </div>
      <ul className="mt-3 divide-y divide-border">
        {left.map((i) => (
          <li key={i.label} className="flex min-h-12 items-center justify-between gap-3 py-1">
            {i.href ? (
              <Link href={i.href} className="inline-flex min-h-11 items-center font-semibold hover:text-primary">
                {i.label}
              </Link>
            ) : (
              <span className="font-semibold">{i.label}</span>
            )}
            <span className={`shrink-0 text-sm ${i.required ? "text-primary" : "text-muted"}`}>
              {i.required ? "Required" : "Recommended"}
            </span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function Website({ website: w }: { website: NonNullable<Overview["website"]> }) {
  const rows = [
    {
      href: "/admin/menu",
      label: "Products",
      value: w.products,
      note: [w.soldOut > 0 && `${w.soldOut} sold out`, w.withoutPhoto > 0 && `${w.withoutPhoto} without a photo`]
        .filter(Boolean)
        .join(", ") || "All available, all with photos",
    },
    {
      href: "/admin/categories",
      label: "Categories",
      value: w.categories,
      note: w.hiddenCategories > 0 ? `${w.hiddenCategories} hidden` : "None hidden",
    },
    { href: "/admin/deals", label: "Live deals", value: w.liveDeals, note: "Shown to customers now" },
    { href: "/admin/deals", label: "Promo codes", value: w.activePromoCodes, note: "Usable now" },
  ];
  return (
    <Panel title="On the website now">
      <ul className="-my-3 divide-y divide-border">
        {rows.map((r) => (
          <li key={r.label}>
            <Link href={r.href} className="group flex items-center justify-between gap-4 py-3">
              <span>
                <span className="block font-semibold group-hover:text-primary">{r.label}</span>
                <span className="block text-sm text-muted">{r.note}</span>
              </span>
              <span className="font-display text-3xl font-bold tabular-nums">{r.value}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

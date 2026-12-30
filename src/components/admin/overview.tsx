"use client";

import Link from "next/link";
import { useEffect } from "react";
import { useCan } from "@/components/admin/admin-context";
import { OrderTable } from "@/components/admin/all-orders";
import { OrderingControls } from "@/components/admin/ordering-control";
import { DayTable, SalesChart } from "@/components/admin/sales-chart";
import { Empty, Failed, Loading, PageHead, Panel } from "@/components/admin/ui";
import { useResource } from "@/lib/admin/client";
import { formatDate } from "@/lib/admin/dates";
import { useLive } from "@/lib/admin/live";
import type { Overview } from "@/lib/admin/types";
import { formatPrice } from "@/lib/pricing";

export function OverviewPage() {
  const can = useCan();
  const { data, error, reload } = useResource<Overview>("/overview");
  const { orders, loaded } = useLive();
  // Counts again whenever an order arrives or moves, not on a timer.
  const signature = orders.map((o) => `${o.id}${o.status}${o.readyAt}${o.payment?.status}`).join();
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

  const now = [
    { label: "New", value: data.open.new, strong: data.open.new > 0 },
    { label: "Accepted", value: data.open.accepted },
    { label: "Preparing", value: data.open.preparing },
    { label: "Ready", value: data.open.ready },
    { label: "Out for delivery", value: data.open.outForDelivery },
  ];
  const { sales } = data;

  return (
    <>
      <PageHead title="Overview">
        <span className="text-muted">{formatDate(new Date().toISOString())}</span>
      </PageHead>
      <div className="space-y-6">
        <section aria-label="Open orders" className="rounded-md border border-border bg-surface">
          <div className="grid grid-cols-2 sm:grid-cols-5 sm:divide-x sm:divide-border">
            {now.map((n) => (
              <Link key={n.label} href="/admin/live" className="px-5 py-4 hover:bg-foreground/3">
                <span className={`font-display block text-5xl font-bold ${n.strong ? "text-primary" : ""}`}>{n.value}</span>
                <span className="text-sm text-muted">{n.label}</span>
              </Link>
            ))}
          </div>
          <p className="border-t border-border px-5 py-3 text-sm text-muted">
            Open orders are worth <span className="price text-foreground">{formatPrice(data.openAmount)}</span>. This
            is not a sale until the order is completed.
          </p>
        </section>

        <div className="grid gap-6 xl:grid-cols-[1fr_24rem]">
          <div className="min-w-0 space-y-6">
            <section aria-label="Today" className="grid gap-px overflow-hidden rounded-md border border-border bg-border sm:grid-cols-[1.6fr_1fr_1fr]">
              {sales && (
                <div className="bg-surface px-5 py-4">
                  <p className="text-sm text-muted">Completed sales today</p>
                  <p className="price mt-1 text-3xl text-primary">{formatPrice(sales.today)}</p>
                </div>
              )}
              <div className="bg-surface px-5 py-4">
                <p className="text-sm text-muted">Completed today</p>
                <p className="price mt-1 text-3xl">{data.today.completed}</p>
              </div>
              <div className="bg-surface px-5 py-4">
                <p className="text-sm text-muted">Cancelled or rejected today</p>
                <p className="price mt-1 text-3xl">{data.today.cancelled + data.today.rejected}</p>
              </div>
            </section>

            {sales && sales.unrecordedCash.count > 0 && (
              <p className="rounded-md border border-primary px-5 py-3">
                {sales.unrecordedCash.count} completed {sales.unrecordedCash.count === 1 ? "order has" : "orders have"} no
                cash recorded, worth <span className="price">{formatPrice(sales.unrecordedCash.amount)}</span>. Open{" "}
                <Link href="/admin/orders" className="font-semibold text-primary underline">
                  All Orders
                </Link>{" "}
                and record what was received.
              </p>
            )}

            {sales && (
              <Panel title="Sales, last 14 days" note="Completed orders only, on the day they were completed.">
                <SalesChart days={sales.days} />
                <details className="mt-4">
                  <summary className="min-h-11 cursor-pointer py-2 font-semibold text-muted hover:text-foreground">
                    Show the numbers
                  </summary>
                  <DayTable days={sales.days} />
                </details>
              </Panel>
            )}

            <section aria-labelledby="recent">
              <div className="mb-3 flex items-baseline justify-between">
                <h2 id="recent" className="text-lg font-bold">Recent orders</h2>
                <Link href="/admin/orders" className="font-semibold text-primary underline">See all</Link>
              </div>
              {data.recent.length === 0 ? (
                <div className="rounded-md border border-border bg-surface"><Empty>No orders yet.</Empty></div>
              ) : (
                <OrderTable orders={data.recent} />
              )}
            </section>
          </div>

          {can("ordering.manage") && (
            <div>
              <Panel title="Online ordering">
                <OrderingControls />
              </Panel>
            </div>
          )}
        </div>
      </div>
    </>
  );
}

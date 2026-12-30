"use client";

import { useState, type ReactNode } from "react";
import { DayTable, SalesChart } from "@/components/admin/sales-chart";
import { Empty, Failed, inputStyle, Loading, PageHead, Panel, Segments } from "@/components/admin/ui";
import { useResource } from "@/lib/admin/client";
import { daysBefore, formatDay, today } from "@/lib/admin/dates";
import type { Report } from "@/lib/admin/types";
import { paymentLabels } from "@/lib/payment";
import { formatPrice } from "@/lib/pricing";
import type { PaymentMethodId } from "@/lib/types";

const presets = {
  today: () => ({ from: today(), to: today() }),
  yesterday: () => ({ from: daysBefore(today(), 1), to: daysBefore(today(), 1) }),
  week: () => ({ from: daysBefore(today(), 6), to: today() }),
  month: () => ({ from: `${today().slice(0, 8)}01`, to: today() }),
};
type Preset = keyof typeof presets;

export function ReportsPage() {
  const [preset, setPreset] = useState<Preset | "custom">("week");
  const [range, setRange] = useState(presets.week);
  const valid = range.from !== "" && range.to !== "" && range.from <= range.to;
  // Keeps the last good report on screen while a date is half typed.
  const [asked, setAsked] = useState(range);
  if (valid && (asked.from !== range.from || asked.to !== range.to)) setAsked(range);
  const { data, error, reload } = useResource<Report>(`/reports?from=${asked.from}&to=${asked.to}`);

  const pick = (key: "from" | "to") => (e: { target: { value: string } }) => {
    const { value } = e.target;
    setPreset("custom");
    setRange((r) => ({ ...r, [key]: value }));
  };

  return (
    <>
      <PageHead title="Reports" />
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <div className="max-w-full overflow-x-auto">
          <Segments<Preset | "custom">
            label="Period"
            value={preset}
            onChange={(next) => {
              setPreset(next);
              if (next !== "custom") setRange(presets[next]());
            }}
            options={[
              { id: "today", label: "Today" },
              { id: "yesterday", label: "Yesterday" },
              { id: "week", label: "Last 7 days" },
              { id: "month", label: "This month" },
              { id: "custom", label: "Dates" },
            ]}
          />
        </div>
        <label className="flex items-center gap-2 text-sm text-muted">
          From
          <input type="date" value={range.from} max={today()} onChange={pick("from")} className={inputStyle} />
        </label>
        <label className="flex items-center gap-2 text-sm text-muted">
          To
          <input type="date" value={range.to} max={today()} onChange={pick("to")} className={inputStyle} />
        </label>
        {!valid && <p className="text-sm text-danger">The end date must not be before the start.</p>}
      </div>
      {data ? <ReportView report={data} /> : error ? <Failed message={error} retry={reload} /> : <Loading />}
    </>
  );
}

function ReportView({ report: r }: { report: Report }) {
  const t = r.totals;
  const average = t.completed > 0 ? Math.round(t.sales / t.completed / 100) * 100 : null;
  const topItem = Math.max(...r.bestSellers.map((b) => b.quantity), 1);
  return (
    <div className="space-y-6">
      <section aria-label="Totals" className="grid gap-px overflow-hidden rounded-md border border-border bg-border sm:grid-cols-2 lg:grid-cols-[1.6fr_1fr_1fr_1fr]">
        <Figure label="Completed sales" value={formatPrice(t.sales)} strong />
        <Figure label="Completed orders" value={t.completed} />
        <Figure label="Average order" value={average === null ? "None" : formatPrice(average)} />
        <Figure label="Orders placed" value={t.placed} />
      </section>

      <Panel
        title={r.from === r.to ? formatDay(r.from) : `${formatDay(r.from)} to ${formatDay(r.to)}`}
        note="Sales count on the day an order is completed. Days run midnight to midnight, Lahore time."
      >
        {r.days.length > 1 && <SalesChart days={r.days} />}
        <div className={r.days.length > 1 ? "mt-6 max-h-96 overflow-y-auto" : ""}>
          <DayTable days={r.days} />
        </div>
      </Panel>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Best sellers" note="By number sold in completed orders">
          {r.bestSellers.length === 0 ? (
            <Empty>Nothing sold in this period.</Empty>
          ) : (
            <ol className="space-y-3">
              {r.bestSellers.map((b) => (
                <li key={`${b.category}/${b.name}`}>
                  <div className="flex items-baseline justify-between gap-4">
                    <span className="min-w-0">
                      <span className="font-semibold">{b.name}</span>{" "}
                      <span className="text-sm text-muted">{b.category}</span>
                    </span>
                    <span className="price shrink-0 text-sm">
                      {b.quantity} sold, {formatPrice(b.sales)}
                    </span>
                  </div>
                  <div aria-hidden className="mt-1.5 h-1 bg-border">
                    <div className="h-full bg-primary" style={{ width: `${(b.quantity / topItem) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ol>
          )}
        </Panel>

        <Panel title="Sales by category" note="Item prices, before discounts and delivery charges">
          {r.categories.length === 0 ? (
            <Empty>Nothing sold in this period.</Empty>
          ) : (
            <Rows
              rows={r.categories.map((c) => ({ label: c.name, note: `${c.quantity} sold`, value: formatPrice(c.sales) }))}
            />
          )}
        </Panel>

        <Panel title="Delivery and pickup" note="Completed orders">
          <Rows
            rows={r.modes.map((m) => ({
              label: m.mode === "pickup" ? "Pickup" : "Delivery",
              note: `${m.orders} ${m.orders === 1 ? "order" : "orders"}`,
              value: formatPrice(m.sales),
            }))}
          />
        </Panel>

        <Panel title="Cash" note="For completed orders. Only cash that staff recorded counts as received.">
          {r.cash.length === 0 ? (
            <Empty>No cash orders completed in this period.</Empty>
          ) : (
            <Rows
              rows={r.cash.flatMap((c) => [
                {
                  label: paymentLabels[c.method as PaymentMethodId],
                  note: `${c.recorded} received`,
                  value: formatPrice(c.recordedAmount),
                },
                ...(c.open > 0
                  ? [{ label: "Not recorded yet", note: `${c.open} ${c.open === 1 ? "order" : "orders"}`, value: formatPrice(c.openAmount), warn: true }]
                  : []),
              ])}
            />
          )}
        </Panel>

        <Panel title="How sales add up">
          <Rows
            rows={[
              { label: "Items", value: formatPrice(t.itemSales) },
              { label: "Discounts", value: `−${formatPrice(t.discounts)}` },
              { label: "Delivery charges", value: formatPrice(t.deliveryCharges) },
              { label: "Completed sales", value: formatPrice(t.sales), bold: true },
              { label: "Refunds recorded in this period", note: "Not taken off the sales above", value: formatPrice(t.refunds) },
            ]}
          />
        </Panel>

        <Panel title="Orders that didn't go through">
          <Rows
            rows={[
              { label: "Cancelled", value: t.cancelled },
              { label: "Rejected", value: t.rejected },
            ]}
          />
        </Panel>
      </div>
    </div>
  );
}

function Figure({ label, value, strong }: { label: string; value: ReactNode; strong?: boolean }) {
  return (
    <div className="bg-surface px-5 py-4">
      <p className="text-sm text-muted">{label}</p>
      <p className={`price mt-1 text-3xl ${strong ? "text-primary" : ""}`}>{value}</p>
    </div>
  );
}

function Rows({
  rows,
}: {
  rows: { label: string; note?: string; value: ReactNode; bold?: boolean; warn?: boolean }[];
}) {
  return (
    <dl className="divide-y divide-border">
      {rows.map((r, i) => (
        <div key={i} className={`flex items-baseline justify-between gap-4 py-2.5 ${r.bold ? "font-bold" : ""}`}>
          <dt className={r.warn ? "text-primary" : ""}>
            {r.label}
            {r.note && <span className="ml-2 text-sm font-medium text-muted">{r.note}</span>}
          </dt>
          <dd className="price">{r.value}</dd>
        </div>
      ))}
    </dl>
  );
}

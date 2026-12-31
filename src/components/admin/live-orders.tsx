"use client";

import { Columns3, Rows3 } from "lucide-react";
import { useState } from "react";
import { useCan } from "@/components/admin/admin-context";
import { CustomerDetails, ItemList, ModeLabel, OrderActions } from "@/components/admin/order-parts";
import { Badge, Empty, Failed, inputStyle, Loading, PageHead, Segments, StatusBadge } from "@/components/admin/ui";
import { button } from "@/components/ui/button";
import { useNow } from "@/lib/admin/client";
import { formatClock } from "@/lib/admin/dates";
import { needsAttention, refreshLive, showOrder, useLive } from "@/lib/admin/live";
import { duration, paymentNames, stageOf, stages } from "@/lib/admin/order-stage";
import type { StaffOrder } from "@/lib/admin/types";
import { paymentLabels } from "@/lib/payment";
import { formatPrice } from "@/lib/pricing";
import { createStore } from "@/lib/store";

const layout = createStore<"board" | "table">("board", {
  key: "genz-admin-live-view",
  parse: (raw) => (raw === "table" ? "table" : "board"),
});

/** By reference, name or number, the same as All Orders */
function found(order: StaffOrder, q: string): boolean {
  const text = q.trim().toLowerCase();
  if (!text || order.reference.toLowerCase().includes(text)) return true;
  const digits = text.replace(/\D/g, "").replace(/^(0092|92|0)/, "");
  return (
    order.customer?.name.toLowerCase().includes(text) ||
    (digits.length >= 4 && order.customer?.phone.includes(digits)) ||
    false
  );
}

export function LiveOrders() {
  const { orders, loaded, lost } = useLive();
  const view = layout.use();
  const [mode, setMode] = useState<"all" | "delivery" | "pickup">("all");
  const [q, setQ] = useState("");
  const shown = orders.filter((o) => (mode === "all" || o.mode === mode) && found(o, q));
  const hidden = orders.length - shown.length;

  return (
    <>
      <PageHead title="Live Orders">
        <input
          type="search"
          aria-label="Search open orders by reference, name or number"
          placeholder="Reference, name or number"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className={`${inputStyle} w-full sm:w-64`}
        />
        <Segments
          label="Order type"
          value={mode}
          onChange={setMode}
          options={[
            { id: "all", label: "All" },
            { id: "delivery", label: "Delivery" },
            { id: "pickup", label: "Pickup" },
          ]}
        />
        <Segments
          label="Layout"
          value={view}
          onChange={layout.set}
          options={[
            { id: "board", label: <><Columns3 size={18} aria-hidden />Board</> },
            { id: "table", label: <><Rows3 size={18} aria-hidden />Table</> },
          ]}
        />
      </PageHead>
      {/* A filter left on must not make someone miss an order */}
      {hidden > 0 && (
        <p role="status" className="mb-4 flex flex-wrap items-center gap-x-3 font-semibold text-primary">
          {hidden} open {hidden === 1 ? "order is" : "orders are"} hidden by your search or filter.
          <button
            type="button"
            onClick={() => {
              setQ("");
              setMode("all");
            }}
            className={button("quiet", "sm", "underline")}
          >
            Show all
          </button>
        </p>
      )}
      {!loaded ? (
        lost ? (
          <Failed message="We can't load the orders." retry={() => void refreshLive()} />
        ) : (
          <Loading label="Loading orders…" />
        )
      ) : view === "board" ? (
        <Board orders={shown} />
      ) : (
        <Table orders={shown} />
      )}
    </>
  );
}

/** Someone who only sends orders out starts at the ones waiting for them. */
const dispatchStages = (["ready", "out", "preparing"] as const).flatMap((id) => stages.filter((s) => s.id === id));

function Board({ orders }: { orders: StaffOrder[] }) {
  const columns = useCan()("orders.accept") ? stages : dispatchStages;
  return (
    <div className="-mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-4 sm:-mx-6 sm:scroll-px-6 sm:px-6">
      {columns.map((stage) => {
        const list = orders.filter((o) => stageOf(o) === stage.id);
        return (
          <section
            key={stage.id}
            aria-labelledby={`stage-${stage.id}`}
            className="w-[min(85vw,20rem)] shrink-0 snap-start xl:w-auto xl:min-w-54 xl:flex-1"
          >
            <h2
              id={`stage-${stage.id}`}
              className={`mb-3 flex items-center justify-between border-b-2 pb-2 font-bold ${stage.id === "new" && list.length > 0 ? "border-primary" : "border-border"}`}
            >
              {stage.label}
              <span className="price text-muted">{list.length}</span>
            </h2>
            {list.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted">None</p>
            ) : (
              <ul className="space-y-3">
                {list.map((o) => (
                  <li key={o.id}>
                    <OrderCard order={o} />
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}

function Waiting({ order }: { order: StaffOrder }) {
  const now = useNow(15_000);
  const { offset } = useLive();
  if (now === 0) return null;
  return <>{duration(now + offset - Date.parse(order.placedAt))}</>;
}

function OrderCard({ order }: { order: StaffOrder }) {
  const can = useCan();
  const fresh = needsAttention(order, can);
  return (
    <article
      aria-label={`Order ${order.reference}`}
      data-fresh={fresh || undefined}
      className={`rounded-md border bg-surface ${fresh ? "order-fresh border-primary" : "border-border"}`}
    >
      <button
        type="button"
        onClick={() => showOrder(order.id, order)}
        className="w-full space-y-3 p-4 text-left hover:bg-foreground/3"
      >
        <span className="flex items-start justify-between gap-2">
          <span className="font-display text-2xl leading-none font-bold">{order.reference}</span>
          {fresh && order.status === "RECEIVED" && <Badge tone="strong">New</Badge>}
        </span>
        <span className="flex flex-wrap items-center justify-between gap-x-3 text-sm">
          <ModeLabel order={order} />
          <span className="text-muted">
            {formatClock(order.placedAt)}, <Waiting order={order} />
          </span>
        </span>
      </button>
      <div className="space-y-3 border-t border-border p-4">
        {order.customer && (
          <div className="border-b border-border pb-3 text-sm">
            <CustomerDetails order={order} address />
          </div>
        )}
        <ItemList order={order} />
        {order.instructions && (
          <p className="rounded-sm border border-primary px-3 py-2 text-sm font-semibold break-words">{order.instructions}</p>
        )}
        {order.totals && order.payment && (
          <div className="flex items-end justify-between gap-3 border-t border-border pt-3">
            <span className="text-sm text-muted">
              {paymentLabels[order.payment.method]}
              <span className="block">{paymentNames[order.payment.status]}</span>
            </span>
            <span className="price text-lg">{formatPrice(order.totals.total)}</span>
          </div>
        )}
        <OrderActions key={order.status} order={order} />
      </div>
    </article>
  );
}

// Keeps the buttons in reach when the table is wider than the screen.
const pinned = "sticky right-0 border-l border-border bg-surface";

function Table({ orders }: { orders: StaffOrder[] }) {
  if (orders.length === 0) return <Empty>No open orders.</Empty>;
  return (
    <div className="relative overflow-x-auto rounded-md border border-border bg-surface">
      <table className="w-full min-w-5xl text-left text-sm">
        <thead className="border-b border-border text-muted">
          <tr>
            {["Order", "Customer", "Items", "Type", "Payment", "Status", "Total", ""].map((h) => (
              <th key={h} scope="col" className={`px-4 py-3 font-semibold ${h ? "" : pinned}`}>
                {h || <span className="sr-only">Actions</span>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {orders.map((o) => (
            <tr key={o.id} className="align-top">
              <td className="px-4 py-3">
                <button
                  type="button"
                  onClick={() => showOrder(o.id, o)}
                  className="min-h-11 font-bold whitespace-nowrap underline decoration-control underline-offset-4 hover:text-primary"
                >
                  {o.reference}
                </button>
                <p className="whitespace-nowrap text-muted">
                  {formatClock(o.placedAt)}, <Waiting order={o} />
                </p>
              </td>
              <td className="max-w-60 px-4 py-5">
                <CustomerDetails order={o} address />
              </td>
              <td className="max-w-80 min-w-48 px-4 py-5">
                <ItemList order={o} />
                {o.instructions && <p className="mt-2 font-semibold break-words text-primary">{o.instructions}</p>}
              </td>
              <td className="px-4 py-5">
                <ModeLabel order={o} />
              </td>
              <td className="px-4 py-5 whitespace-nowrap">
                {o.payment && paymentLabels[o.payment.method]}
                <span className="block text-muted">{o.payment && paymentNames[o.payment.status]}</span>
              </td>
              <td className="px-4 py-5">
                <StatusBadge order={o} />
              </td>
              <td className="price px-4 py-5">{o.totals && formatPrice(o.totals.total)}</td>
              <td className={`px-4 py-3 ${pinned}`}>
                <OrderActions key={o.status} order={o} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

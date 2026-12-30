"use client";

import { Search } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ModeLabel } from "@/components/admin/order-parts";
import { Empty, Failed, inputStyle, Loading, PageHead, Select, StatusBadge } from "@/components/admin/ui";
import { button } from "@/components/ui/button";
import { adminApi } from "@/lib/admin/client";
import { formatDateTime } from "@/lib/admin/dates";
import { showOrder, useOpenOrder } from "@/lib/admin/live";
import { paymentNames, statusNames } from "@/lib/admin/order-stage";
import type { StaffOrder } from "@/lib/admin/types";
import { formatPrice } from "@/lib/pricing";

interface Page {
  orders: StaffOrder[];
  nextCursor: string | null;
}
const blank = { q: "", status: "", mode: "", from: "", to: "" };

export function AllOrders() {
  const [filter, setFilter] = useState(blank);
  const [typed, setTyped] = useState("");
  const [page, setPage] = useState<{ filter: typeof blank; data?: Page; error?: string }>({ filter: blank });
  const [more, setMore] = useState(false);
  const open = useOpenOrder();

  const fetchPage = useCallback((f: typeof blank, cursor?: string) => {
    const chosen = Object.fromEntries(Object.entries(f).filter(([, v]) => v !== ""));
    return adminApi<Page>("/orders/search", { body: { ...chosen, cursor, limit: 25 } });
  }, []);

  const [version, setVersion] = useState(0);
  // Asks again after the panel closes, since the order may have changed there.
  const panelOpen = open !== null;
  useEffect(() => {
    if (panelOpen) return;
    let current = true;
    void fetchPage(filter).then((r) => {
      if (current) setPage(r.ok ? { filter, data: r.data } : { filter, error: r.message });
    });
    return () => {
      current = false;
    };
  }, [filter, fetchPage, version, panelOpen]);

  const loadMore = async () => {
    const cursor = page.data?.nextCursor;
    if (!cursor) return;
    setMore(true);
    const r = await fetchPage(filter, cursor);
    setMore(false);
    if (r.ok)
      setPage((p) =>
        p.filter === filter && p.data
          ? { filter, data: { orders: [...p.data.orders, ...r.data.orders], nextCursor: r.data.nextCursor } }
          : p,
      );
  };

  const change = (key: keyof typeof blank) => (e: { target: { value: string } }) => {
    const { value } = e.target;
    setFilter((f) => ({ ...f, [key]: value }));
  };
  const filtered = Object.values(filter).some((v) => v !== "");
  const { data, error } = page.filter === filter ? page : { data: undefined, error: undefined };

  return (
    <>
      <PageHead title="All Orders" />
      <div className="mb-5 flex flex-wrap items-end gap-3">
        <form
          role="search"
          className="flex w-full gap-2 sm:w-auto"
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            setFilter((f) => ({ ...f, q: typed.trim() }));
          }}
        >
          <input
            type="search"
            aria-label="Search by reference, name or number"
            placeholder="Reference, name or number"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            className={`${inputStyle} min-w-0 flex-1 sm:w-68`}
          />
          <button type="submit" aria-label="Search" className={button("outline", "sm", "px-3")}>
            <Search size={18} aria-hidden />
          </button>
        </form>
        <Select label="Status" value={filter.status} onChange={change("status")}>
          <option value="">Any status</option>
          {Object.entries(statusNames).map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </Select>
        <Select label="Order type" value={filter.mode} onChange={change("mode")}>
          <option value="">Delivery and pickup</option>
          <option value="delivery">Delivery</option>
          <option value="pickup">Pickup</option>
        </Select>
        <label className="flex items-center gap-2 text-sm text-muted">
          From
          <input type="date" value={filter.from} max={filter.to || undefined} onChange={change("from")} className={inputStyle} />
        </label>
        <label className="flex items-center gap-2 text-sm text-muted">
          To
          <input type="date" value={filter.to} min={filter.from || undefined} onChange={change("to")} className={inputStyle} />
        </label>
        {filtered && (
          <button
            type="button"
            onClick={() => {
              setTyped("");
              setFilter(blank);
            }}
            className={button("quiet", "sm", "underline")}
          >
            Clear
          </button>
        )}
      </div>

      {error ? (
        <Failed message={error} retry={() => setVersion((v) => v + 1)} />
      ) : !data ? (
        <Loading label="Loading orders…" />
      ) : data.orders.length === 0 ? (
        <Empty>{filtered ? "No orders match." : "No orders yet."}</Empty>
      ) : (
        <>
          <OrderTable orders={data.orders} />
          {data.nextCursor && (
            <div className="mt-5 text-center">
              <button type="button" disabled={more} onClick={() => void loadMore()} className={button("outline", "sm")}>
                {more ? "Loading…" : "Show more"}
              </button>
            </div>
          )}
        </>
      )}
    </>
  );
}

const itemCount = (o: StaffOrder) => {
  const n = o.items.reduce((sum, i) => sum + i.quantity, 0);
  return `${n} ${n === 1 ? "item" : "items"}`;
};

export function OrderTable({ orders }: { orders: StaffOrder[] }) {
  return (
    <>
      <ul className="divide-y divide-border rounded-md border border-border bg-surface md:hidden">
        {orders.map((o) => (
          <li key={o.id}>
            <button type="button" onClick={() => showOrder(o.id, o)} className="w-full space-y-1.5 px-4 py-3 text-left">
              <span className="flex items-center justify-between gap-3">
                <span className="font-bold">{o.reference}</span>
                <StatusBadge order={o} />
              </span>
              <span className="flex items-center justify-between gap-3 text-sm text-muted">
                <span>
                  {formatDateTime(o.placedAt)}, {o.mode}
                </span>
                {o.totals && <span className="price text-foreground">{formatPrice(o.totals.total)}</span>}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <div className="hidden overflow-x-auto rounded-md border border-border bg-surface md:block">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border text-muted">
            <tr>
              {["Order", "Placed", "Customer", "Type", "Items", "Status", "Payment"].map((h) => (
                <th key={h} scope="col" className="px-4 py-3 font-semibold">
                  {h}
                </th>
              ))}
              <th scope="col" className="px-4 py-3 text-right font-semibold">
                Total
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {orders.map((o) => (
              <tr key={o.id} className="hover:bg-foreground/3">
                <td className="px-4 py-1">
                  <button
                    type="button"
                    onClick={() => showOrder(o.id, o)}
                    className="min-h-11 font-bold whitespace-nowrap underline decoration-control underline-offset-4 hover:text-primary"
                  >
                    {o.reference}
                  </button>
                </td>
                <td className="px-4 py-1 whitespace-nowrap">{formatDateTime(o.placedAt)}</td>
                <td className="max-w-48 truncate px-4 py-1">{o.customer?.name}</td>
                <td className="px-4 py-1">
                  <ModeLabel order={o} />
                </td>
                <td className="px-4 py-1 whitespace-nowrap">{itemCount(o)}</td>
                <td className="px-4 py-1">
                  <StatusBadge order={o} />
                </td>
                <td className="px-4 py-1 whitespace-nowrap text-muted">{o.payment && paymentNames[o.payment.status]}</td>
                <td className="price px-4 py-1 text-right">{o.totals && formatPrice(o.totals.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

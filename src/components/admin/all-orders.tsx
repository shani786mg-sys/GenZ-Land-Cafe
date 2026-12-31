"use client";

import { Search } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { CustomerDetails, ItemList, localPhone, ModeLabel } from "@/components/admin/order-parts";
import { Empty, Failed, inputStyle, Loading, PageHead, Select, StatusBadge } from "@/components/admin/ui";
import { button } from "@/components/ui/button";
import { adminApi } from "@/lib/admin/client";
import { daysBefore, formatClock, formatDateTime, today } from "@/lib/admin/dates";
import { showOrder, useLive, useOpenOrder } from "@/lib/admin/live";
import { paymentNames, statusNames } from "@/lib/admin/order-stage";
import type { StaffOrder } from "@/lib/admin/types";
import { paymentLabels } from "@/lib/payment";
import { formatPrice } from "@/lib/pricing";

interface Page {
  orders: StaffOrder[];
  nextCursor: string | null;
}
const blank = { q: "", status: "", mode: "", days: "", from: "", to: "" };
type Filter = typeof blank;

const PAGE = 25;
const REFRESH_MS = 10_000;

/** Worked out for each request, so "Today" moves on at midnight on a screen left open. */
function rangeOf({ days, from, to }: Filter) {
  const now = today();
  if (days === "today") return { from: now, to: now };
  if (days === "yesterday") return { from: daysBefore(now, 1), to: daysBefore(now, 1) };
  if (days === "week") return { from: daysBefore(now, 6), to: now };
  return days === "custom" ? { from, to } : {};
}

/** Puts fresh rows on top of the older pages already loaded. Ids are in time order. */
function merge(fresh: Page, old: Page | undefined): Page {
  const last = fresh.orders.at(-1)?.id;
  const older = fresh.nextCursor && last ? (old?.orders.filter((o) => o.id < last) ?? []) : [];
  return older.length > 0 && old ? { orders: [...fresh.orders, ...older], nextCursor: old.nextCursor } : fresh;
}

export function AllOrders() {
  const [filter, setFilter] = useState(blank);
  const [typed, setTyped] = useState("");
  const [page, setPage] = useState<{ filter: Filter; data?: Page; error?: string; at?: number }>({ filter: blank });
  const [more, setMore] = useState(false);
  const open = useOpenOrder();

  const fetchPage = useCallback((f: Filter, limit: number, cursor?: string) => {
    const { q, status, mode } = f;
    const chosen = Object.fromEntries(Object.entries({ q, status, mode, ...rangeOf(f) }).filter(([, v]) => v !== ""));
    return adminApi<Page>("/orders/search", { body: { ...chosen, cursor, limit } });
  }, []);

  const [version, setVersion] = useState(0);
  const loaded = useRef(0);
  useEffect(() => {
    loaded.current = page.data?.orders.length ?? 0;
  }, [page]);
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") setVersion((v) => v + 1);
    }, REFRESH_MS);
    return () => clearInterval(timer);
  }, []);
  // The live feed runs on every staff page, so a new order or status shows here as soon as it does there.
  const changes = useLive()
    .orders.map((o) => `${o.id}${o.status}${o.readyAt}${o.payment?.status}`)
    .join();
  // Asks again after the panel closes, since the order may have changed there.
  const panelOpen = open !== null;
  useEffect(() => {
    if (panelOpen) return;
    let current = true;
    void fetchPage(filter, Math.min(Math.max(loaded.current, PAGE), 100)).then((r) => {
      if (!current) return;
      setPage((p) => {
        const old = p.filter === filter ? p : undefined;
        if (r.ok) return { filter, data: merge(r.data, old?.data), at: Date.now() };
        // A refresh that fails keeps what is on screen. The time shows how old it is.
        return old?.data ? old : { filter, error: r.message };
      });
    });
    return () => {
      current = false;
    };
  }, [filter, fetchPage, version, panelOpen, changes]);

  const loadMore = async () => {
    const cursor = page.data?.nextCursor;
    if (!cursor) return;
    setMore(true);
    const r = await fetchPage(filter, PAGE, cursor);
    setMore(false);
    if (r.ok)
      setPage((p) =>
        p.filter === filter && p.data
          ? { ...p, data: { orders: [...p.data.orders, ...r.data.orders], nextCursor: r.data.nextCursor } }
          : p,
      );
  };

  const change = (key: keyof typeof blank) => (e: { target: { value: string } }) => {
    const { value } = e.target;
    setFilter((f) => ({ ...f, [key]: value }));
  };
  const filtered = Object.values(filter).some((v) => v !== "");
  const { data, error, at } = page.filter === filter ? page : { data: undefined, error: undefined, at: undefined };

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
        <Select label="Dates" value={filter.days} onChange={change("days")}>
          <option value="">Any date</option>
          <option value="today">Today</option>
          <option value="yesterday">Yesterday</option>
          <option value="week">Last 7 days</option>
          <option value="custom">Choose dates</option>
        </Select>
        {filter.days === "custom" && (
          <>
            <label className="flex items-center gap-2 text-sm text-muted">
              From
              <input type="date" value={filter.from} max={filter.to || undefined} onChange={change("from")} className={inputStyle} />
            </label>
            <label className="flex items-center gap-2 text-sm text-muted">
              To
              <input type="date" value={filter.to} min={filter.from || undefined} onChange={change("to")} className={inputStyle} />
            </label>
          </>
        )}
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

      {at !== undefined && (
        <p className="mb-3 text-sm text-muted">Updates by itself. Last checked at {formatClock(at)}.</p>
      )}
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

const itemNames = (o: StaffOrder) => o.items.map((i) => `${i.quantity} × ${i.name}`).join(", ");

/** A list on phones and a table above that. `brief` keeps the list everywhere, for narrow places. */
export function OrderTable({ orders, brief = false }: { orders: StaffOrder[]; brief?: boolean }) {
  return (
    <>
      <ul className={`divide-y divide-border rounded-md border border-border bg-surface ${brief ? "" : "md:hidden"}`}>
        {orders.map((o) => (
          <li key={o.id}>
            <button type="button" onClick={() => showOrder(o.id, o)} className="w-full space-y-1.5 px-4 py-3 text-left hover:bg-foreground/3">
              <span className="flex items-center justify-between gap-3">
                <span className="font-bold">{o.reference}</span>
                <StatusBadge order={o} />
              </span>
              <span className="flex items-center justify-between gap-3 text-sm text-muted">
                <span>
                  {formatDateTime(o.placedAt)}, {o.mode}
                  {brief && o.customer && <span className="max-sm:hidden">, {o.customer.name}</span>}
                </span>
                {o.totals && <span className="price text-foreground">{formatPrice(o.totals.total)}</span>}
              </span>
              {!brief && (
                <span className="block space-y-0.5 text-sm">
                  {o.customer && !o.customer.removed && (
                    <span className="block break-words">
                      {o.customer.name}, {localPhone(o.customer.phone)}
                    </span>
                  )}
                  <span className="block break-words">{itemNames(o)}</span>
                  {o.payment && (
                    <span className="block text-muted">
                      {paymentLabels[o.payment.method]}, {paymentNames[o.payment.status].toLowerCase()}
                    </span>
                  )}
                </span>
              )}
            </button>
          </li>
        ))}
      </ul>
      <div className={`hidden overflow-x-auto rounded-md border border-border bg-surface ${brief ? "" : "md:block"}`}>
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border text-muted">
            <tr>
              {["Order", "Customer", "Items", "Type", "Payment", "Status"].map((h) => (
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
              <tr key={o.id} className="align-top hover:bg-foreground/3">
                <td className="px-4 pt-1 pb-3">
                  <button
                    type="button"
                    onClick={() => showOrder(o.id, o)}
                    className="min-h-11 font-bold whitespace-nowrap underline decoration-control underline-offset-4 hover:text-primary"
                  >
                    {o.reference}
                  </button>
                  <span className="block whitespace-nowrap text-muted">{formatDateTime(o.placedAt)}</span>
                </td>
                <td className="max-w-52 px-4 py-3.5">
                  <CustomerDetails order={o} />
                </td>
                <td className="min-w-52 px-4 py-3.5">
                  <ItemList order={o} />
                </td>
                <td className="px-4 py-3.5">
                  <ModeLabel order={o} />
                </td>
                <td className="px-4 py-3.5 whitespace-nowrap">
                  {o.payment && paymentLabels[o.payment.method]}
                  <span className="block text-muted">{o.payment && paymentNames[o.payment.status]}</span>
                </td>
                <td className="px-4 py-3.5">
                  <StatusBadge order={o} />
                </td>
                <td className="price px-4 py-3.5 text-right whitespace-nowrap">{o.totals && formatPrice(o.totals.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

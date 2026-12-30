import "server-only";
import type { DayTotals, Overview, Report } from "@/lib/admin/types";
import { dayStart, daysBefore, nextDay, today } from "@/lib/admin/dates";
import type { FulfilmentMode } from "@/lib/types";
import type { Admin } from "@/server/authorize";
import { db } from "@/server/db";
import { listOrders } from "@/server/orders";

/**
 * Sales are the totals of COMPLETED orders, counted on the day they were
 * completed. Nothing still open, cancelled or rejected is ever included. Days
 * run midnight to midnight in Lahore.
 */
async function dayTotals(from: string, to: string): Promise<DayTotals[]> {
  return db().$queryRaw<DayTotals[]>`
    WITH days AS (
      SELECT generate_series(${from}::date, ${to}::date, interval '1 day')::date AS day
    ), placed AS (
      SELECT (placed_at AT TIME ZONE 'Asia/Karachi')::date AS day, count(*) AS n
      FROM orders WHERE placed_at >= ${dayStart(from)} AND placed_at < ${dayStart(nextDay(to))}
      GROUP BY 1
    ), ended AS (
      SELECT (h.created_at AT TIME ZONE 'Asia/Karachi')::date AS day,
        count(*) FILTER (WHERE h.to_status = 'COMPLETED') AS completed,
        sum(o.total_minor) FILTER (WHERE h.to_status = 'COMPLETED') AS sales,
        count(*) FILTER (WHERE h.to_status = 'CANCELLED') AS cancelled,
        count(*) FILTER (WHERE h.to_status = 'REJECTED') AS rejected
      FROM order_status_history h JOIN orders o ON o.id = h.order_id
      WHERE h.to_status IN ('COMPLETED', 'CANCELLED', 'REJECTED')
        AND h.created_at >= ${dayStart(from)} AND h.created_at < ${dayStart(nextDay(to))}
      GROUP BY 1
    )
    SELECT to_char(d.day, 'YYYY-MM-DD') AS day,
      coalesce(p.n, 0)::int AS placed,
      coalesce(e.completed, 0)::int AS completed,
      coalesce(e.sales, 0)::float8 AS sales,
      coalesce(e.cancelled, 0)::int AS cancelled,
      coalesce(e.rejected, 0)::int AS rejected
    FROM days d LEFT JOIN placed p USING (day) LEFT JOIN ended e USING (day)
    ORDER BY d.day`;
}

const sum = (days: DayTotals[], key: Exclude<keyof DayTotals, "day">) =>
  days.reduce((total, d) => total + d[key], 0);

export async function getReport(from: string, to: string): Promise<Report> {
  const start = dayStart(from);
  const end = dayStart(nextDay(to));
  const days = await dayTotals(from, to);

  const [money] = await db().$queryRaw<
    { itemSales: number; discounts: number; deliveryCharges: number }[]
  >`
    SELECT coalesce(sum(o.subtotal_minor), 0)::float8 AS "itemSales",
      coalesce(sum(o.discount_minor), 0)::float8 AS discounts,
      coalesce(sum(o.delivery_fee_minor), 0)::float8 AS "deliveryCharges"
    FROM order_status_history h JOIN orders o ON o.id = h.order_id
    WHERE h.to_status = 'COMPLETED' AND h.created_at >= ${start} AND h.created_at < ${end}`;
  const refunds = await db().payment.aggregate({
    where: { status: "REFUNDED", updatedAt: { gte: start, lt: end } },
    _sum: { amountMinor: true },
  });

  // Today's name for the product when it still exists, so a rename doesn't split it.
  const items = await db().$queryRaw<
    { name: string; category: string; quantity: number; sales: number }[]
  >`
    SELECT coalesce(p.name, i.product_name) AS name, coalesce(c.name, i.category_name) AS category,
      sum(i.quantity)::int AS quantity, sum(i.line_total_minor)::float8 AS sales
    FROM order_status_history h
      JOIN order_items i ON i.order_id = h.order_id
      LEFT JOIN products p ON p.id = i.product_id
      LEFT JOIN categories c ON c.id = p.category_id
    WHERE h.to_status = 'COMPLETED' AND h.created_at >= ${start} AND h.created_at < ${end}
    GROUP BY i.product_id, 1, 2
    ORDER BY quantity DESC, sales DESC, name`;
  const categories = new Map<string, { name: string; quantity: number; sales: number }>();
  for (const item of items) {
    const c = categories.get(item.category) ?? { name: item.category, quantity: 0, sales: 0 };
    c.quantity += item.quantity;
    c.sales += item.sales;
    categories.set(item.category, c);
  }

  const modes = await db().$queryRaw<{ mode: FulfilmentMode; orders: number; sales: number }[]>`
    SELECT lower(o.fulfilment::text) AS mode, count(*)::int AS orders, sum(o.total_minor)::float8 AS sales
    FROM order_status_history h JOIN orders o ON o.id = h.order_id
    WHERE h.to_status = 'COMPLETED' AND h.created_at >= ${start} AND h.created_at < ${end}
    GROUP BY 1`;
  const cash = await db().$queryRaw<Report["cash"]>`
    SELECT p.method::text AS method,
      count(*) FILTER (WHERE p.status = 'PAID')::int AS recorded,
      coalesce(sum(p.amount_minor) FILTER (WHERE p.status = 'PAID'), 0)::float8 AS "recordedAmount",
      count(*) FILTER (WHERE p.status IN ('PENDING', 'FAILED'))::int AS open,
      coalesce(sum(p.amount_minor) FILTER (WHERE p.status IN ('PENDING', 'FAILED')), 0)::float8 AS "openAmount"
    FROM order_status_history h JOIN payments p ON p.order_id = h.order_id
    WHERE h.to_status = 'COMPLETED' AND h.created_at >= ${start} AND h.created_at < ${end}
      AND p.method IN ('CASH_ON_DELIVERY', 'CASH_AT_PICKUP')
    GROUP BY 1 ORDER BY 1`;

  return {
    from,
    to,
    days,
    totals: {
      placed: sum(days, "placed"),
      completed: sum(days, "completed"),
      cancelled: sum(days, "cancelled"),
      rejected: sum(days, "rejected"),
      sales: sum(days, "sales"),
      itemSales: money?.itemSales ?? 0,
      discounts: money?.discounts ?? 0,
      deliveryCharges: money?.deliveryCharges ?? 0,
      refunds: refunds._sum.amountMinor ?? 0,
    },
    bestSellers: items.slice(0, 10),
    categories: [...categories.values()].sort((a, b) => b.sales - a.sales),
    modes: (["delivery", "pickup"] as const).map(
      (mode) => modes.find((m) => m.mode === mode) ?? { mode, orders: 0, sales: 0 },
    ),
    cash,
  };
}

export async function getOverview(admin: Admin): Promise<Overview> {
  const day = today();
  const [open] = await db().$queryRaw<(Overview["open"] & { amount: number })[]>`
    SELECT count(*) FILTER (WHERE status = 'RECEIVED')::int AS new,
      count(*) FILTER (WHERE status = 'ACCEPTED')::int AS accepted,
      count(*) FILTER (WHERE status = 'PREPARING' AND ready_at IS NULL)::int AS preparing,
      count(*) FILTER (WHERE status = 'READY_FOR_PICKUP'
        OR (status = 'PREPARING' AND ready_at IS NOT NULL))::int AS ready,
      count(*) FILTER (WHERE status = 'OUT_FOR_DELIVERY')::int AS "outForDelivery",
      coalesce(sum(total_minor), 0)::float8 AS amount
    FROM orders WHERE status NOT IN ('COMPLETED', 'CANCELLED', 'REJECTED')`;
  const { amount = 0, ...counts } = open ?? {
    new: 0, accepted: 0, preparing: 0, ready: 0, outForDelivery: 0,
  };
  const days = await dayTotals(daysBefore(day, 13), day);
  const now = days.at(-1);
  const { orders: recent } = await listOrders(admin, { limit: 8 });

  let sales: Overview["sales"] = null;
  if (admin.permissions.has("reports.read")) {
    const unrecorded = await db().payment.aggregate({
      where: { status: { in: ["PENDING", "FAILED"] }, order: { status: "COMPLETED" } },
      _count: true,
      _sum: { amountMinor: true },
    });
    sales = {
      today: now?.sales ?? 0,
      days,
      unrecordedCash: { count: unrecorded._count, amount: unrecorded._sum.amountMinor ?? 0 },
    };
  }
  return {
    open: counts,
    openAmount: amount,
    today: {
      completed: now?.completed ?? 0,
      cancelled: now?.cancelled ?? 0,
      rejected: now?.rejected ?? 0,
    },
    recent,
    sales,
  };
}

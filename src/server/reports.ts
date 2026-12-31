import "server-only";
import type { DayTotals, Overview, Report } from "@/lib/admin/types";
import { dayStart, daysBefore, nextDay, today } from "@/lib/admin/dates";
import type { FulfilmentMode } from "@/lib/types";
import type { Admin } from "@/server/authorize";
import { db, type Tx } from "@/server/db";
import { liveCode, loadDeals } from "@/server/menu";
import { getAdminMenu } from "@/server/menu-admin";
import { listOrders } from "@/server/orders";
import { getSettings } from "@/server/restaurant-config";

/**
 * Sales are the totals of COMPLETED orders, counted on the day they were
 * completed. Nothing still open, cancelled or rejected is ever included. Days
 * run midnight to midnight in Lahore.
 */
async function dayTotals(tx: Tx, from: string, to: string) {
  return tx.$queryRaw<(DayTotals & { deliveries: number })[]>`
    WITH days AS (
      SELECT generate_series(${from}::date, ${to}::date, interval '1 day')::date AS day
    ), placed AS (
      SELECT (placed_at AT TIME ZONE 'Asia/Karachi')::date AS day, count(*) AS n,
        count(*) FILTER (WHERE fulfilment = 'DELIVERY') AS deliveries
      FROM orders WHERE source = 'ONLINE' AND placed_at >= ${dayStart(from)} AND placed_at < ${dayStart(nextDay(to))}
      GROUP BY 1
    ), ended AS (
      SELECT (h.created_at AT TIME ZONE 'Asia/Karachi')::date AS day,
        count(*) FILTER (WHERE h.to_status = 'COMPLETED') AS completed,
        sum(o.total_minor) FILTER (WHERE h.to_status = 'COMPLETED') AS sales,
        count(*) FILTER (WHERE h.to_status = 'CANCELLED') AS cancelled,
        count(*) FILTER (WHERE h.to_status = 'REJECTED') AS rejected
      FROM order_status_history h JOIN orders o ON o.id = h.order_id
      WHERE o.source = 'ONLINE' AND h.to_status IN ('COMPLETED', 'CANCELLED', 'REJECTED')
        AND h.created_at >= ${dayStart(from)} AND h.created_at < ${dayStart(nextDay(to))}
      GROUP BY 1
    )
    SELECT to_char(d.day, 'YYYY-MM-DD') AS day,
      coalesce(p.n, 0)::int AS placed,
      coalesce(p.deliveries, 0)::int AS deliveries,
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
  // A completion arriving halfway through the report must not change just one chart.
  return db().$transaction((tx) => onlineReport(tx, from, to), { isolationLevel: "RepeatableRead" });
}

async function onlineReport(tx: Tx, from: string, to: string): Promise<Report> {
  const start = dayStart(from);
  const end = dayStart(nextDay(to));
  const days = await dayTotals(tx, from, to);
  const delivery = days.reduce((n, d) => n + d.deliveries, 0);
  const placed = sum(days, "placed");
  const sales = sum(days, "sales");
  const completed = sum(days, "completed");
  const hours = from !== to ? [] : await tx.$queryRaw<Report["hours"]>`
    WITH events AS (
      SELECT placed_at AS at, 1 AS placed, 0 AS sales
      FROM orders WHERE source = 'ONLINE' AND placed_at >= ${start} AND placed_at < ${end}
      UNION ALL
      SELECT h.created_at, 0, o.total_minor
      FROM order_status_history h JOIN orders o ON o.id = h.order_id
      WHERE o.source = 'ONLINE' AND h.to_status = 'COMPLETED' AND h.created_at >= ${start} AND h.created_at < ${end}
    )
    SELECT slot AS hour, coalesce(sum(placed), 0)::int AS placed, coalesce(sum(sales), 0)::float8 AS sales
    FROM generate_series(0, 23) slot
    LEFT JOIN events ON extract(hour FROM events.at AT TIME ZONE 'Asia/Karachi') = slot
    WHERE ${start}::timestamptz + slot * interval '1 hour' <= now()
    GROUP BY slot ORDER BY slot`;

  const [money] = await tx.$queryRaw<
    { itemSales: number; discounts: number; deliveryCharges: number }[]
  >`
    SELECT coalesce(sum(o.subtotal_minor), 0)::float8 AS "itemSales",
      coalesce(sum(o.discount_minor), 0)::float8 AS discounts,
      coalesce(sum(o.delivery_fee_minor), 0)::float8 AS "deliveryCharges"
    FROM order_status_history h JOIN orders o ON o.id = h.order_id
    WHERE o.source = 'ONLINE' AND h.to_status = 'COMPLETED' AND h.created_at >= ${start} AND h.created_at < ${end}`;
  const refunds = await tx.payment.aggregate({
    where: { status: "REFUNDED", order: { source: "ONLINE" }, updatedAt: { gte: start, lt: end } },
    _sum: { amountMinor: true },
  });

  // Today's name for the product when it still exists, so a rename doesn't split it.
  const items = await tx.$queryRaw<
    { name: string; category: string; quantity: number; sales: number }[]
  >`
    SELECT coalesce(p.name, i.product_name) AS name, coalesce(c.name, i.category_name) AS category,
      sum(i.quantity)::int AS quantity, sum(i.line_total_minor)::float8 AS sales
    FROM order_status_history h
      JOIN orders o ON o.id = h.order_id
      JOIN order_items i ON i.order_id = h.order_id
      LEFT JOIN products p ON p.id = i.product_id
      LEFT JOIN categories c ON c.id = p.category_id
    WHERE o.source = 'ONLINE' AND h.to_status = 'COMPLETED' AND h.created_at >= ${start} AND h.created_at < ${end}
    GROUP BY i.product_id, 1, 2
    ORDER BY quantity DESC, sales DESC, name`;
  const categories = new Map<string, { name: string; quantity: number; sales: number }>();
  for (const item of items) {
    const c = categories.get(item.category) ?? { name: item.category, quantity: 0, sales: 0 };
    c.quantity += item.quantity;
    c.sales += item.sales;
    categories.set(item.category, c);
  }

  const modes = await tx.$queryRaw<{ mode: FulfilmentMode; orders: number; sales: number }[]>`
    SELECT lower(o.fulfilment::text) AS mode, count(*)::int AS orders, sum(o.total_minor)::float8 AS sales
    FROM order_status_history h JOIN orders o ON o.id = h.order_id
    WHERE o.source = 'ONLINE' AND h.to_status = 'COMPLETED' AND h.created_at >= ${start} AND h.created_at < ${end}
    GROUP BY 1`;
  const cash = await tx.$queryRaw<Report["cash"]>`
    SELECT p.method::text AS method,
      count(*) FILTER (WHERE p.status = 'PAID')::int AS recorded,
      coalesce(sum(p.amount_minor) FILTER (WHERE p.status = 'PAID'), 0)::float8 AS "recordedAmount",
      count(*) FILTER (WHERE p.status IN ('PENDING', 'FAILED'))::int AS open,
      coalesce(sum(p.amount_minor) FILTER (WHERE p.status IN ('PENDING', 'FAILED')), 0)::float8 AS "openAmount"
    FROM order_status_history h JOIN orders o ON o.id = h.order_id JOIN payments p ON p.order_id = h.order_id
    WHERE o.source = 'ONLINE' AND h.to_status = 'COMPLETED' AND h.created_at >= ${start} AND h.created_at < ${end}
      AND p.method IN ('CASH_ON_DELIVERY', 'CASH_AT_PICKUP')
    GROUP BY 1 ORDER BY 1`;

  return {
    from,
    to,
    days,
    hours,
    averageOrderValue: completed ? Math.round(sales / completed) : null,
    placedByMode: { delivery, pickup: placed - delivery },
    totals: {
      placed,
      completed,
      cancelled: sum(days, "cancelled"),
      rejected: sum(days, "rejected"),
      sales,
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

async function customerCounts(): Promise<Overview["customers"]> {
  // Rows emptied under the retention setting are no longer anyone.
  const where = { NOT: { phone: { startsWith: "removed-" } } };
  const since = dayStart(daysBefore(today(), 6));
  const [total, lastWeek] = await Promise.all([
    db().customer.count({ where }),
    db().customer.count({ where: { ...where, createdAt: { gte: since } } }),
  ]);
  return { total, lastWeek };
}

async function websiteCounts(now = new Date()): Promise<Overview["website"]> {
  const { products, categories } = await getAdminMenu();
  const live = new Set(categories.filter((c) => c.status === "published").map((c) => c.slug));
  const shown = products.filter((p) => p.status === "published" && live.has(p.category));
  const [liveDeals, codes] = await Promise.all([
    loadDeals(db(), now),
    db().promoCode.findMany({
      where: liveCode(now),
      select: { usageLimit: true, usedCount: true },
    }),
  ]);
  return {
    products: shown.length,
    soldOut: shown.filter((p) => !p.orderable).length,
    withoutPhoto: shown.filter((p) => p.image === null).length,
    categories: live.size,
    hiddenCategories: categories.filter((c) => c.status === "hidden").length,
    liveDeals: liveDeals.length,
    activePromoCodes: codes.filter((c) => c.usageLimit === null || c.usedCount < c.usageLimit).length,
  };
}

export async function getOverview(admin: Admin): Promise<Overview> {
  const day = today();
  const [open] = await db().$queryRaw<(Overview["open"] & { amount: number })[]>`
    SELECT count(*) FILTER (WHERE status = 'RECEIVED')::int AS new,
      count(*) FILTER (WHERE status = 'ACCEPTED')::int AS accepted,
      count(*) FILTER (WHERE status = 'PREPARING')::int AS preparing,
      count(*) FILTER (WHERE status = 'READY')::int AS ready,
      count(*) FILTER (WHERE status = 'OUT_FOR_DELIVERY')::int AS "outForDelivery",
      coalesce(sum(total_minor), 0)::float8 AS amount
    FROM orders WHERE source = 'ONLINE' AND status NOT IN ('COMPLETED', 'CANCELLED', 'REJECTED')`;
  const { amount = 0, ...counts } = open ?? {
    new: 0, accepted: 0, preparing: 0, ready: 0, outForDelivery: 0,
  };
  const days = await dayTotals(db(), daysBefore(day, 13), day);
  const now = days.at(-1);
  const { orders: recent } = await listOrders(admin, { limit: 8 });

  let sales: Overview["sales"] = null;
  if (admin.permissions.has("reports.read")) {
    const unrecorded = await db().payment.aggregate({
      where: { status: { in: ["PENDING", "FAILED"] }, order: { source: "ONLINE", status: "COMPLETED" } },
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
      placed: now?.placed ?? 0,
      completed: now?.completed ?? 0,
      cancelled: now?.cancelled ?? 0,
      rejected: now?.rejected ?? 0,
    },
    recent,
    customers: admin.permissions.has("customers.read") ? await customerCounts() : null,
    website: admin.permissions.has("menu.manage") ? await websiteCounts() : null,
    setup: admin.permissions.has("settings.manage") ? (await getSettings()).checklist : null,
    sales,
  };
}

import "server-only";
import { createHash, createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { Prisma } from "@/generated/prisma/client";
import type {
  FulfilmentMode,
  OrderStatus,
  PaymentStatus,
  TrackedOrder,
} from "@/lib/types";
import type { StaffOrder } from "@/lib/admin/types";
import { dayStart, nextDay } from "@/lib/admin/dates";
import type { Admin } from "@/server/authorize";
import { db, type Tx } from "@/server/db";
import { env } from "@/server/env";
import { ApiError, notFound } from "@/server/http";
import { canMovePayment, nextStatuses, permissionFor } from "@/server/order-status";
import { priceCart } from "@/server/quote";
import type { OrderInput } from "@/server/schemas";

// ---------- References and access ----------

/** No I, L, O or U: easy to read out over the phone */
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const newReference = () =>
  `GZ-${Array.from({ length: 8 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("")}`;

/**
 * Proof that the holder placed the order. Derived rather than stored, so a
 * database leak does not hand out access and a retry gets the same token back.
 */
export const orderToken = (orderId: string) =>
  createHmac("sha256", env().ORDER_TOKEN_SECRET).update(`order:${orderId}`).digest("base64url");

function tokenMatches(orderId: string, token: string): boolean {
  const expected = Buffer.from(orderToken(orderId));
  const given = Buffer.from(token);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

const mode = (fulfilment: "DELIVERY" | "PICKUP"): FulfilmentMode =>
  fulfilment === "PICKUP" ? "pickup" : "delivery";

// ---------- Placing an order ----------

export interface PlacedOrder {
  reference: string;
  token: string;
  status: OrderStatus;
  total: number;
  /** True when this request repeated an earlier one */
  replayed: boolean;
}

const hashOf = (input: OrderInput) => createHash("sha256").update(JSON.stringify(input)).digest("hex");

const placed = (
  order: { id: string; reference: string; status: OrderStatus; totalMinor: number },
  replayed: boolean,
): PlacedOrder => ({
  reference: order.reference,
  token: orderToken(order.id),
  status: order.status,
  total: order.totalMinor,
  replayed,
});

async function findRepeat(key: string, requestHash: string): Promise<PlacedOrder | null> {
  const earlier = await db().order.findUnique({ where: { idempotencyKey: key } });
  if (!earlier) return null;
  if (earlier.requestHash === requestHash) return placed(earlier, true);
  // An earlier attempt went through although the customer never saw the reply,
  // and the order was edited since. Never create a second one silently.
  throw new ApiError(
    409,
    "ORDER_ALREADY_PLACED",
    "Your earlier attempt went through, so we didn't place a second order.",
    { order: placed(earlier, true) },
  );
}

/** Reasons nobody can order right now, whatever is in the cart */
const blockStatus: Record<string, number> = { ORDERING_OFF: 503, RESTAURANT_CLOSED: 409 };

async function createOnce(
  input: OrderInput,
  idempotencyKey: string,
  requestHash: string,
  now: Date,
): Promise<PlacedOrder> {
  return db().$transaction(async (tx) => {
    const { quote, rows, ordering, promo } = await priceCart(input, { tx, now });

    // A sold-out item also lowers the subtotal, so it is reported before a minimum is.
    const shut = quote.blocks.find((b) => b.code in blockStatus);
    if (!shut && quote.items.some((i) => i.problem || i.previousUnitPrice !== null))
      throw new ApiError(409, "CART_CHANGED", "Some items changed. Review your order.", { quote });
    const block = shut ?? quote.blocks[0];
    if (block)
      throw new ApiError(blockStatus[block.code] ?? 422, block.code, block.message, { quote });

    const { subtotal, discount, deliveryFee, total } = quote.totals;
    const { branch } = ordering;
    // Both were checked above. This keeps an unknown charge from ever becoming Rs 0.
    if (!branch || deliveryFee === null)
      throw new ApiError(422, "ZONE_UNSUPPORTED", "We don't deliver to that area yet.");
    if (total !== input.expectedTotal)
      throw new ApiError(409, "TOTAL_CHANGED", "The total changed. Review your order.", { quote });
    if (!ordering.info.paymentMethods[input.mode].includes(input.paymentMethod))
      throw new ApiError(422, "PAYMENT_UNAVAILABLE", "That payment method isn't available.");

    const zone =
      input.mode === "delivery"
        ? ordering.zoneRows.find((z) => z.slug === input.zoneId)
        : undefined;

    const customer = await tx.customer.upsert({
      where: { phone: input.customer.phone },
      create: input.customer,
      // The number isn't verified, so an order can't rewrite an existing record.
      update: {},
    });
    if (zone) {
      const address = {
        customerId: customer.id,
        zoneId: zone.id,
        line: input.address,
        details: input.addressDetails,
      };
      await tx.customerAddress.upsert({
        where: { customerId_zoneId_line_details: address },
        create: address,
        update: { lastUsedAt: now },
      });
    }

    if (promo) {
      // Counted in the same statement that checks the limit, so it can't be overrun.
      const claimed = await tx.$executeRaw`
        UPDATE promo_codes SET used_count = used_count + 1
        WHERE id = ${promo.id}::uuid AND active
          AND (usage_limit IS NULL OR used_count < usage_limit)`;
      const used = await tx.promoRedemption.count({
        where: { promoCodeId: promo.id, customerId: customer.id },
      });
      if (claimed === 0 || (promo.perCustomerLimit !== null && used >= promo.perCustomerLimit))
        throw new ApiError(422, "INVALID_PROMO", "That promo code can't be used again.");
    }

    const order = await tx.order.create({
      data: {
        reference: newReference(),
        branchId: branch.id,
        customerId: customer.id,
        fulfilment: input.mode === "pickup" ? "PICKUP" : "DELIVERY",
        customerName: input.customer.name,
        customerPhone: input.customer.phone,
        deliveryZoneId: zone?.id,
        deliveryZoneName: zone?.name,
        addressLine: zone && input.address,
        addressDetails: zone && (input.addressDetails || null),
        instructions: input.instructions || null,
        currency: "PKR",
        subtotalMinor: subtotal,
        discountMinor: discount,
        deliveryFeeMinor: deliveryFee,
        totalMinor: total,
        estimatedMinutes: quote.estimatedMinutes,
        idempotencyKey,
        requestHash,
        placedAt: now,
        items: { create: input.items.map((item, i) => snapshot(item, rows[i], quote.items[i], i)) },
        history: { create: { toStatus: "RECEIVED", createdAt: now } },
        payments: {
          create: { method: input.paymentMethod, amountMinor: total, currency: "PKR" },
        },
        ...(promo && {
          redemption: {
            create: { promoCodeId: promo.id, customerId: customer.id, discountMinor: discount },
          },
        }),
      },
    });
    return placed(order, false);
  });
}

/** Copies names and prices, so later menu edits never touch this order. */
function snapshot(
  item: OrderInput["items"][number],
  row: Awaited<ReturnType<typeof priceCart>>["rows"][number],
  quoted: { unitPrice: number | null; lineTotal: number | null } | undefined,
  position: number,
) {
  if (!row || quoted?.unitPrice == null || quoted.lineTotal === null)
    throw new Error("Tried to save an item that was not priced");
  const variant = row.variants.find((v) => v.code === item.variantId);
  const addOns = row.addOns.filter((a) => item.addOnIds.includes(a.addOn.code));
  return {
    position,
    productId: row.id,
    variantId: variant?.id,
    productName: row.name,
    categoryName: row.category.itemLabel,
    variantName: variant?.name,
    variantDetail: variant?.detail,
    unitPriceMinor: quoted.unitPrice,
    quantity: item.quantity,
    lineTotalMinor: quoted.lineTotal,
    instructions: item.instructions || null,
    customizations: {
      create: [
        ...addOns.map(({ addOn }) => ({
          kind: "ADD_ON" as const,
          addOnId: addOn.id,
          name: addOn.name,
          priceMinor: addOn.priceMinor,
        })),
        ...row.components.map(({ component, quantity }) => ({
          kind: "INCLUDED" as const,
          name: component.name,
          quantity,
        })),
      ],
    },
  };
}

/**
 * Places an order at most once per idempotency key. Two identical requests at the
 * same moment race for the unique key: one wins, the other returns its order.
 */
export async function placeOrder(
  input: OrderInput,
  idempotencyKey: string,
  now = new Date(),
): Promise<PlacedOrder> {
  const requestHash = hashOf(input);
  for (let attempt = 0; ; attempt++) {
    const repeat = await findRepeat(idempotencyKey, requestHash);
    if (repeat) return repeat;
    try {
      return await createOnce(input, idempotencyKey, requestHash, now);
    } catch (error) {
      const collided =
        error instanceof Prisma.PrismaClientKnownRequestError &&
        (error.code === "P2002" || error.code === "P2034");
      if (!collided || attempt >= 3) throw error;
    }
  }
}

// ---------- Tracking ----------

const orderInclude = {
  items: { orderBy: { position: "asc" }, include: { customizations: true } },
  history: { orderBy: { createdAt: "asc" } },
  payments: { orderBy: { createdAt: "desc" }, take: 1 },
} satisfies Prisma.OrderInclude;
type OrderRow = Prisma.OrderGetPayload<{ include: typeof orderInclude }>;

const staffInclude = {
  ...orderInclude,
  history: { orderBy: { createdAt: "asc" }, include: { changedBy: { select: { name: true } } } },
} satisfies Prisma.OrderInclude;
type StaffRow = Prisma.OrderGetPayload<{ include: typeof staffInclude }>;

const itemDetail = (item: OrderRow["items"][number]): string | null =>
  [
    // "Strawberry" is both a chiller and a shake.
    item.categoryName === item.productName ? null : item.categoryName,
    [item.variantName, item.variantDetail].filter(Boolean).join(" "),
    ...item.customizations.map((c) => (c.kind === "INCLUDED" ? `${c.quantity} × ${c.name}` : c.name)),
  ]
    .filter(Boolean)
    .join(" · ") || null;

function toTracked(order: OrderRow): TrackedOrder {
  const payment = order.payments[0];
  return {
    reference: order.reference,
    status: order.status,
    mode: mode(order.fulfilment),
    zoneName: order.deliveryZoneName,
    placedAt: order.placedAt.toISOString(),
    estimatedMinutes: order.estimatedMinutes,
    items: order.items.map((i) => ({
      name: i.productName,
      detail: itemDetail(i),
      quantity: i.quantity,
      lineTotal: i.lineTotalMinor,
      instructions: i.instructions,
    })),
    totals: {
      subtotal: order.subtotalMinor,
      discount: order.discountMinor,
      deliveryFee: order.deliveryFeeMinor,
      total: order.totalMinor,
    },
    payment: payment ? { method: payment.method, status: payment.status } : null,
    history: order.history.map((h) => ({ status: h.toStatus, at: h.createdAt.toISOString() })),
  };
}

/** The same answer whether the order is missing or the proof is wrong. */
const noSuchOrder = () =>
  new ApiError(404, "ORDER_NOT_FOUND", "We couldn't find an order with those details.");

export async function trackByToken(reference: string, token: string): Promise<TrackedOrder> {
  const order = await db().order.findUnique({ where: { reference }, include: orderInclude });
  if (!order || !tokenMatches(order.id, token)) throw noSuchOrder();
  return toTracked(order);
}

export async function trackByPhone(reference: string, phone: string) {
  const order = await db().order.findUnique({ where: { reference }, include: orderInclude });
  if (!order || order.customerPhone !== phone) throw noSuchOrder();
  return { order: toTracked(order), token: orderToken(order.id) };
}

// ---------- Staff ----------

/** Roles that can't see amounts only cook, so they only get orders to cook. */
const COOKING: OrderStatus[] = ["ACCEPTED", "PREPARING"];
const OPEN: OrderStatus[] = ["RECEIVED", ...COOKING, "READY_FOR_PICKUP", "OUT_FOR_DELIVERY"];

const visible = (admin: Admin, wanted?: OrderStatus[]): OrderStatus[] | undefined =>
  admin.permissions.has("orders.amounts")
    ? wanted
    : COOKING.filter((s) => !wanted || wanted.includes(s));

export interface OrderFilter {
  status?: OrderStatus;
  mode?: FulfilmentMode;
  /** Calendar days in Lahore, inclusive */
  from?: string;
  to?: string;
  /** A reference, or a name or number for staff who may see customers */
  q?: string;
  cursor?: string;
  limit: number;
}

function matching(admin: Admin, q: string | undefined): Prisma.OrderWhereInput {
  if (!q) return {};
  const or: Prisma.OrderWhereInput[] = [{ reference: { contains: q.toUpperCase() } }];
  if (admin.permissions.has("customers.read")) {
    // Numbers are stored as +923001234567 but typed as 0300 1234567.
    const digits = q.replace(/\D/g, "").replace(/^(0092|92|0)/, "");
    if (digits.length >= 4) or.push({ customerPhone: { contains: digits } });
    if (/\p{L}{2}/u.test(q)) or.push({ customerName: { contains: q, mode: "insensitive" } });
  }
  return { OR: or };
}

export async function listOrders(admin: Admin, filter: OrderFilter) {
  const rows = await db().order.findMany({
    where: {
      status: { in: visible(admin, filter.status && [filter.status]) },
      fulfilment: filter.mode && (filter.mode === "pickup" ? "PICKUP" : "DELIVERY"),
      placedAt: {
        gte: filter.from ? dayStart(filter.from) : undefined,
        lt: filter.to ? dayStart(nextDay(filter.to)) : undefined,
      },
      ...matching(admin, filter.q),
    },
    // uuid v7 ids are time-ordered, so they double as the cursor
    orderBy: { id: "desc" },
    take: filter.limit + 1,
    ...(filter.cursor && { cursor: { id: filter.cursor }, skip: 1 }),
    include: staffInclude,
  });
  const page = rows.slice(0, filter.limit);
  return {
    orders: page.map((o) => toStaffOrder(o, admin)),
    nextCursor: rows.length > filter.limit ? (page.at(-1)?.id ?? null) : null,
  };
}

/** Every unfinished order, longest wait first. */
export async function listOpenOrders(admin: Admin): Promise<StaffOrder[]> {
  const rows = await db().order.findMany({
    where: { status: { in: visible(admin, OPEN) } },
    orderBy: { placedAt: "asc" },
    take: 300,
    include: staffInclude,
  });
  return rows.map((o) => toStaffOrder(o, admin));
}

/** Kitchen staff get the food, not the money or the customer's details. */
function toStaffOrder(order: StaffRow, admin: Admin): StaffOrder {
  const { items, totals, payment, ...tracked } = toTracked(order);
  const amounts = admin.permissions.has("orders.amounts");
  const customers = admin.permissions.has("customers.read");
  // Delivery notes often repeat the address.
  const showNote = tracked.mode === "pickup" || customers;
  return {
    id: order.id,
    ...tracked,
    items: items.map((i) => ({ ...i, lineTotal: amounts ? i.lineTotal : null })),
    totals: amounts ? totals : null,
    payment: amounts ? payment : null,
    history: order.history.map((h) => ({
      status: h.toStatus,
      at: h.createdAt.toISOString(),
      by: h.changedBy?.name ?? null,
      note: customers ? h.note : null,
    })),
    instructions: showNote ? order.instructions : null,
    hiddenNote: !showNote && order.instructions !== null,
    acknowledged: order.acknowledgedAt !== null,
    readyAt: order.readyAt?.toISOString() ?? null,
    canMarkReady:
      order.status === "PREPARING" && !order.readyAt && admin.permissions.has("orders.prepare"),
    nextStatuses: nextStatuses(order.status, tracked.mode).filter((to) => {
      const needed = permissionFor(order.status, to, tracked.mode);
      return needed !== null && admin.permissions.has(needed);
    }),
    customer: customers
      ? {
          name: order.customerName,
          phone: order.customerPhone,
          address: order.addressLine,
          addressDetails: order.addressDetails,
          removed: order.anonymizedAt !== null,
        }
      : null,
  };
}

export async function getStaffOrder(admin: Admin, id: string): Promise<StaffOrder> {
  const order = await db().order.findUnique({ where: { id }, include: staffInclude });
  if (!order) throw notFound("That order");
  return toStaffOrder(order, admin);
}

const log = (
  tx: Tx,
  admin: Admin,
  action: string,
  entityId: string,
  metadata: Prisma.InputJsonObject,
) =>
  tx.activityLog.create({
    data: { adminUserId: admin.id, action, entityType: "order", entityId, metadata },
  });

export async function changeOrderStatus(
  admin: Admin,
  id: string,
  change: { status: OrderStatus; expectedStatus: OrderStatus; note?: string },
) {
  await db().$transaction(async (tx) => {
    const order = await tx.order.findUnique({ where: { id } });
    if (!order) throw notFound("That order");
    if (order.status !== change.expectedStatus)
      throw new ApiError(409, "STATUS_CONFLICT", "Someone else already updated this order.", {
        status: order.status,
      });

    const needed = permissionFor(order.status, change.status, mode(order.fulfilment));
    if (!needed)
      throw new ApiError(
        409,
        "INVALID_TRANSITION",
        `An order can't go from ${order.status} to ${change.status}.`,
        { allowed: nextStatuses(order.status, mode(order.fulfilment)) },
      );
    if (!admin.permissions.has(needed))
      throw new ApiError(403, "FORBIDDEN", "Your role can't make this change.");

    // Only one of two simultaneous updates can match the old status.
    const { count } = await tx.order.updateMany({
      where: { id, status: order.status },
      data: {
        status: change.status,
        ...(change.status === "READY_FOR_PICKUP" && { readyAt: new Date() }),
        // Answering an order also counts as having seen it.
        ...(order.status === "RECEIVED" &&
          !order.acknowledgedAt && { acknowledgedAt: new Date(), acknowledgedById: admin.id }),
      },
    });
    if (count === 0)
      throw new ApiError(409, "STATUS_CONFLICT", "Someone else already updated this order.");

    await tx.orderStatusHistory.create({
      data: {
        orderId: id,
        fromStatus: order.status,
        toStatus: change.status,
        changedById: admin.id,
        note: change.note || null,
      },
    });
    if (change.status === "REJECTED" || change.status === "CANCELLED") {
      // Money already taken stays PAID until a refund is actually recorded.
      await tx.payment.updateMany({
        where: { orderId: id, status: { in: ["PENDING", "FAILED"] } },
        data: { status: "CANCELLED" },
      });
    }
    await log(tx, admin, "order.status", id, { from: order.status, to: change.status });
  });
  return getStaffOrder(admin, id);
}

/**
 * The kitchen is done. A pickup moves on to READY_FOR_PICKUP. A delivery stays
 * PREPARING for the customer until it leaves, and is flagged ready for dispatch.
 */
export async function markReady(admin: Admin, id: string) {
  const order = await db().order.findUnique({ where: { id } });
  if (!order) throw notFound("That order");
  if (order.fulfilment === "PICKUP")
    return changeOrderStatus(admin, id, { status: "READY_FOR_PICKUP", expectedStatus: "PREPARING" });
  await db().$transaction(async (tx) => {
    const { count } = await tx.order.updateMany({
      where: { id, status: "PREPARING", readyAt: null },
      data: { readyAt: new Date() },
    });
    if (count === 0)
      throw new ApiError(409, "STATUS_CONFLICT", "Someone else already updated this order.", {
        status: order.status,
      });
    await log(tx, admin, "order.ready", id, {});
  });
  return getStaffOrder(admin, id);
}

/** Stops the new-order alert for everyone. The first person to open it counts. */
export async function acknowledgeOrder(admin: Admin, id: string) {
  await db().order.updateMany({
    where: { id, acknowledgedAt: null },
    data: { acknowledgedAt: new Date(), acknowledgedById: admin.id },
  });
  return getStaffOrder(admin, id);
}

/** Staff record what really happened with the cash. Nothing is marked paid by itself. */
export async function changePayment(
  admin: Admin,
  orderId: string,
  change: { status: Extract<PaymentStatus, "PAID" | "FAILED" | "REFUNDED">; note?: string },
) {
  await db().$transaction(async (tx) => {
    const payment = await tx.payment.findFirst({
      where: { orderId },
      orderBy: { createdAt: "desc" },
    });
    if (!payment) throw notFound("That payment");
    if (payment.method !== "CASH_ON_DELIVERY" && payment.method !== "CASH_AT_PICKUP")
      throw new ApiError(409, "PROVIDER_MANAGED", "Only the payment provider can update this payment.");
    if (!canMovePayment(payment.status, change.status))
      throw new ApiError(
        409,
        "INVALID_TRANSITION",
        `A payment can't go from ${payment.status} to ${change.status}.`,
      );
    const { count } = await tx.payment.updateMany({
      where: { id: payment.id, status: payment.status },
      data: {
        status: change.status,
        ...(change.status === "PAID" && { paidAt: new Date() }),
        ...(change.status === "FAILED" && { failureReason: change.note || null }),
      },
    });
    if (count === 0)
      throw new ApiError(409, "STATUS_CONFLICT", "Someone else already updated this payment.");
    await log(tx, admin, "payment.status", orderId, { from: payment.status, to: change.status });
  });
  return getStaffOrder(admin, orderId);
}

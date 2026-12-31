import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { GET as getMe } from "@/app/api/v1/admin/me/route";
import { GET as getSwitch, PATCH as setSwitch } from "@/app/api/v1/admin/ordering/route";
import { GET as listOrders } from "@/app/api/v1/admin/orders/route";
import { POST as searchOrders } from "@/app/api/v1/admin/orders/search/route";
import { GET as getOrder } from "@/app/api/v1/admin/orders/[id]/route";
import { PATCH as setPayment } from "@/app/api/v1/admin/orders/[id]/payment/route";
import { PATCH as setStatus } from "@/app/api/v1/admin/orders/[id]/status/route";
import { PATCH as setAvailability } from "@/app/api/v1/admin/products/[id]/availability/route";
import { GET as authGet, POST as authPost } from "@/app/api/auth/[...all]/route";
import { orderStatuses, type FulfilmentMode, type OrderStatus } from "@/lib/types";
import { db } from "@/server/db";
import { permissionFor } from "@/server/order-status";
import { applyVerifiedPosStatus } from "@/server/order-transitions";
import { orderToken, trackByPhone, trackByToken } from "@/server/orders";
import type { RoleKey } from "@/server/permissions";
import { deliveryOrder, freshIp, openRestaurant, params, PASSWORD, post, read, request, resetDatabase, signIn } from "./helpers";

type Session = { cookie: string };
const staff = {} as Record<RoleKey, Session>;
let id = "";

beforeAll(async () => {
  await resetDatabase();
  for (const role of ["SUPER_ADMIN", "RESTAURANT_MANAGER", "ORDER_MANAGER", "KITCHEN_STAFF", "DELIVERY_MANAGER"] as const)
    staff[role] = await signIn(role);
  await openRestaurant();
});

beforeEach(async () => {
  await db().$executeRaw`DELETE FROM rate_limits`;
  const { data } = await post(deliveryOrder);
  id = (await db().order.findUniqueOrThrow({ where: { reference: data.reference } })).id;
});

const patch = (headers: Session | undefined, body: unknown) => request("/", { method: "PATCH", headers, body });
const move = async (who: RoleKey, expectedStatus: OrderStatus, status: OrderStatus, note = "Kitchen closed early") =>
  read(await setStatus(patch(staff[who], { status, expectedStatus, note }), params({ id })));

describe("access", () => {
  it("refuses every staff endpoint without a session", async () => {
    const context = params({ id });
    const responses = await Promise.all([
      getMe(request("/"), {}),
      getSwitch(request("/"), {}),
      setSwitch(patch(undefined, { enabled: false }), {}),
      listOrders(request("/"), {}),
      getOrder(request("/"), context),
      setStatus(patch(undefined, { status: "ACCEPTED", expectedStatus: "RECEIVED" }), context),
      setPayment(patch(undefined, { status: "PAID" }), context),
      setAvailability(patch(undefined, { available: false }), params({ id: "plain-fries" })),
      getMe(request("/", { headers: { cookie: "genz-staff.session_token=forged.signature" } }), {}),
    ]);
    expect(responses.map((r) => r.status)).toEqual(responses.map(() => 401));
  });

  it("has no public sign-up", async () => {
    const body = { name: "Intruder", email: "intruder@example.test", password: PASSWORD };
    const response = await authPost(request("/api/auth/sign-up/email", { body }));
    expect(response.status).toBeGreaterThanOrEqual(400);
    expect(await db().adminUser.count({ where: { email: body.email } })).toBe(0);
  });

  it("stores only password hashes and slows down guessing", async () => {
    const accounts = await db().adminAccount.findMany();
    expect(accounts.every((a) => a.password && !a.password.includes(PASSWORD))).toBe(true);
    const headers = { "x-forwarded-for": freshIp() };
    const attempt = () =>
      authPost(request("/api/auth/sign-in/email", { headers, body: { email: "super_admin@example.test", password: "wrong password!" } }));
    const statuses = [];
    for (let i = 0; i < 7; i++) statuses.push((await attempt()).status);
    expect(statuses.slice(0, 5)).toEqual([401, 401, 401, 401, 401]);
    expect(statuses.at(-1)).toBe(429);
  });

  it("lets a whole shift sign in from the café's one address", async () => {
    const headers = { "x-forwarded-for": freshIp() };
    const attempt = (email: string, password: string) =>
      authPost(request("/api/auth/sign-in/email", { headers, body: { email, password } }));
    for (let i = 0; i < 12; i++) expect((await attempt("order_manager@example.test", PASSWORD)).status).toBe(200);
    // One account being guessed doesn't lock out a colleague, only itself.
    for (let i = 0; i < 6; i++) await attempt("order_manager@example.test", "wrong password!");
    expect((await attempt("order_manager@example.test", PASSWORD)).status).toBe(429);
    expect((await attempt("Super_Admin@example.test", PASSWORD)).status).toBe(200);
  });

  it("locks out a disabled account at once, including its open sessions", async () => {
    const where = { email: "kitchen_staff@example.test" };
    await db().adminUser.update({ where, data: { active: false } });
    expect((await getMe(request("/", { headers: staff.KITCHEN_STAFF }), {})).status).toBe(401);
    await expect(signIn("KITCHEN_STAFF")).rejects.toThrow("401");
    await db().adminUser.update({ where, data: { active: true } });
  });

  it("does not expose the session to scripts", async () => {
    const response = await authPost(
      request("/api/auth/sign-in/email", { body: { email: "super_admin@example.test", password: PASSWORD } }),
    );
    expect(response.headers.getSetCookie()[0]).toMatch(/HttpOnly/i);
    const session = await authGet(request("/api/auth/get-session", { headers: staff.SUPER_ADMIN }));
    expect(JSON.stringify(await session.json())).not.toContain("scrypt");
  });

  it("gives kitchen staff the food but not the customer", async () => {
    const context = params({ id });
    const kitchen = await read(await getOrder(request("/", { headers: staff.KITCHEN_STAFF }), context));
    expect(kitchen.data.customer).toBeNull();
    expect(JSON.stringify(kitchen.data)).not.toMatch(/3001234567|Test Street/);
    const manager = await read(await getOrder(request("/", { headers: staff.ORDER_MANAGER }), context));
    expect(manager.data.customer.phone).toBe("+923001234567");
  });

  it("keeps each role to its own actions", async () => {
    expect((await move("KITCHEN_STAFF", "RECEIVED", "ACCEPTED")).status).toBe(403);
    expect((await move("DELIVERY_MANAGER", "RECEIVED", "CANCELLED")).status).toBe(403);
    expect((await setSwitch(patch(staff.ORDER_MANAGER, { enabled: false }), {})).status).toBe(403);
    expect((await setPayment(patch(staff.KITCHEN_STAFF, { status: "PAID" }), params({ id }))).status).toBe(403);
  });
});

describe("order workflow", () => {
  it("runs a delivery from received to completed and records who did what", async () => {
    expect((await move("ORDER_MANAGER", "RECEIVED", "ACCEPTED")).status).toBe(200);
    expect((await move("KITCHEN_STAFF", "ACCEPTED", "PREPARING")).status).toBe(200);
    expect((await move("KITCHEN_STAFF", "PREPARING", "READY")).status).toBe(200);
    expect((await move("DELIVERY_MANAGER", "READY", "OUT_FOR_DELIVERY")).status).toBe(200);
    const done = await move("DELIVERY_MANAGER", "OUT_FOR_DELIVERY", "COMPLETED");
    expect(done.data).toMatchObject({ status: "COMPLETED", nextStatuses: [], payment: { status: "PENDING" } });
    const history = await db().orderStatusHistory.findMany({ where: { orderId: id }, orderBy: { createdAt: "asc" }, include: { changedBy: true } });
    expect(history.map((h) => [h.fromStatus, h.toStatus, h.changedBy?.roleKey ?? null])).toEqual([
      [null, "RECEIVED", null],
      ["RECEIVED", "ACCEPTED", "ORDER_MANAGER"],
      ["ACCEPTED", "PREPARING", "KITCHEN_STAFF"],
      ["PREPARING", "READY", "KITCHEN_STAFF"],
      ["READY", "OUT_FOR_DELIVERY", "DELIVERY_MANAGER"],
      ["OUT_FOR_DELIVERY", "COMPLETED", "DELIVERY_MANAGER"],
    ]);
    expect(await db().activityLog.count({ where: { entityId: id, action: "order.status" } })).toBe(5);
    const tracked = await trackByToken(done.data.reference, orderToken(id));
    expect(tracked.status).toBe("COMPLETED");
    expect(tracked.history).toEqual(history.map((h) => ({ status: h.toStatus, at: h.createdAt.toISOString() })));
  });

  it("allows exactly the approved transitions", () => {
    const all = orderStatuses;
    const allowed = (mode: FulfilmentMode) =>
      all.flatMap((from) => all.filter((to) => permissionFor(from, to, mode)).map((to) => `${from}>${to}`));
    const shared = [
      "RECEIVED>ACCEPTED", "RECEIVED>REJECTED", "RECEIVED>CANCELLED", "ACCEPTED>PREPARING",
      "ACCEPTED>CANCELLED", "PREPARING>CANCELLED", "PREPARING>READY", "READY>CANCELLED",
    ];
    expect(allowed("delivery").sort()).toEqual([
      ...shared, "READY>OUT_FOR_DELIVERY", "OUT_FOR_DELIVERY>COMPLETED", "OUT_FOR_DELIVERY>CANCELLED",
    ].sort());
    expect(allowed("pickup").sort()).toEqual([...shared, "READY>COMPLETED"].sort());
  });

  it("refuses skipped steps, wrong modes and finished orders", async () => {
    expect((await move("SUPER_ADMIN", "RECEIVED", "COMPLETED")).error.code).toBe("INVALID_TRANSITION");
    await move("SUPER_ADMIN", "RECEIVED", "ACCEPTED");
    await move("SUPER_ADMIN", "ACCEPTED", "PREPARING");
    expect((await move("SUPER_ADMIN", "PREPARING", "OUT_FOR_DELIVERY")).error.code).toBe("INVALID_TRANSITION");
    expect((await move("SUPER_ADMIN", "PREPARING", "CANCELLED")).data.payment.status).toBe("CANCELLED");
    expect((await move("SUPER_ADMIN", "CANCELLED", "ACCEPTED")).error.code).toBe("INVALID_TRANSITION");
  });

  it("deduplicates verified POS events, rejects conflicts, and keeps staff metadata private", async () => {
    const event = {
      orderId: id, eventId: `test:${id}`,
      change: { expectedStatus: "RECEIVED", status: "ACCEPTED", note: "Internal note" },
    } as const;
    const spoof = await setStatus(patch(staff.ORDER_MANAGER, { ...event.change, posEventId: event.eventId }), params({ id }));
    expect(spoof.status).toBe(422);
    const results = await Promise.all([applyVerifiedPosStatus(event), applyVerifiedPosStatus(event)]);
    expect(results.map((r) => r.replayed).sort()).toEqual([false, true]);
    const staffView = (await read(await getOrder(request("/", { headers: staff.ORDER_MANAGER }), params({ id })))).data;
    expect(staffView.history.at(-1)).toMatchObject({ by: "External POS", note: "Internal note" });
    expect(staffView.items[0]).toMatchObject({ unitPrice: 19_900, lineTotal: 59_700 });
    const { order } = await trackByPhone(staffView.reference, staffView.customer.phone);
    expect(order.status).toBe("ACCEPTED");
    expect(order.history).toHaveLength(2);
    expect(order.history.at(-1)).toEqual({ status: "ACCEPTED", at: staffView.history.at(-1).at });
    await expect(applyVerifiedPosStatus({
      ...event, change: { expectedStatus: "ACCEPTED", status: "PREPARING" },
    })).rejects.toMatchObject({ code: "EVENT_CONFLICT" });
    await expect(applyVerifiedPosStatus({
      ...event, eventId: "test:skip", change: { expectedStatus: "ACCEPTED", status: "READY" },
    })).rejects.toMatchObject({ code: "INVALID_TRANSITION" });
    expect((await move("ORDER_MANAGER", "ACCEPTED", "CANCELLED")).status).toBe(200);
    expect(await applyVerifiedPosStatus(event)).toEqual({ replayed: true });
    const final = await trackByToken(staffView.reference, orderToken(id));
    expect(final.status).toBe("CANCELLED");
    expect(final.history.map((h) => h.status)).toEqual(["RECEIVED", "ACCEPTED", "CANCELLED"]);
    expect(await db().activityLog.count({ where: { entityId: id, action: "order.status" } })).toBe(2);
  });

  it("lets only one of two staff members win", async () => {
    const results = await Promise.all([move("ORDER_MANAGER", "RECEIVED", "ACCEPTED"), move("RESTAURANT_MANAGER", "RECEIVED", "REJECTED")]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await db().orderStatusHistory.count({ where: { orderId: id } })).toBe(2);
  });

  it("records cash only when staff say so, and refunds only paid orders", async () => {
    const pay = async (status: string) => read(await setPayment(patch(staff.ORDER_MANAGER, { status }), params({ id })));
    expect((await pay("REFUNDED")).error.code).toBe("INVALID_TRANSITION");
    expect((await pay("PAID")).data.payment.status).toBe("PAID");
    expect((await pay("PAID")).error.code).toBe("INVALID_TRANSITION");
    expect((await pay("REFUNDED")).data.payment.status).toBe("REFUNDED");
  });

  it("cannot rewrite history, even directly in the database", async () => {
    await expect(db().orderStatusHistory.updateMany({ data: { note: "edited" } })).rejects.toThrow();
    await expect(db().orderStatusHistory.deleteMany({ where: { orderId: id } })).rejects.toThrow();
    await expect(db().order.update({ where: { id }, data: { totalMinor: 1 } })).rejects.toThrow();
  });

  it("pages through orders", async () => {
    const list = async (query: string) =>
      (await read(await listOrders(request(`/api/v1/admin/orders?${query}`, { headers: staff.ORDER_MANAGER }), {}))).data;
    const first = await list("limit=1");
    const second = await list(`limit=1&cursor=${first.nextCursor}`);
    expect(first.orders[0].id).toBe(id);
    expect(second.orders[0].id).not.toBe(id);
    expect((await list("status=REJECTED&limit=5")).orders.every((o: { status: string }) => o.status === "REJECTED")).toBe(true);
  });

  it("finds orders by customer, type and day in Lahore", async () => {
    const find = async (body: object, who = staff.ORDER_MANAGER) =>
      (await read(await searchOrders(request("/", { headers: who, body: { limit: 100, ...body } }), {}))).data.orders.map(
        (o: { reference: string }) => o.reference,
      );
    const customer = { name: "Zainab Finder", phone: "0321 7654321" };
    const delivery = (await post({ ...deliveryOrder, customer })).data.reference;
    const pickup = (
      await post({ ...deliveryOrder, customer, mode: "pickup", zoneId: null, address: "", paymentMethod: "CASH_AT_PICKUP", expectedTotal: 59_700 })
    ).data.reference;

    expect(await find({ q: "zainab" })).toEqual([pickup, delivery]);
    for (const q of ["0321 7654321", "+92 321 7654321", "7654321"]) expect(await find({ q })).toEqual([pickup, delivery]);
    expect(await find({ q: delivery.toLowerCase() })).toEqual([delivery]);
    expect(await find({ q: "zainab", mode: "delivery" })).toEqual([delivery]);
    expect(await find({ q: "zainab", mode: "pickup" })).toEqual([pickup]);
    // Kitchen staff can't see customers, so they can't look them up either.
    expect(await find({ q: "zainab" }, staff.KITCHEN_STAFF)).toEqual([]);

    // Just before and just after midnight in Lahore, which is 19:00 UTC
    await db().$executeRaw`UPDATE orders SET placed_at = '2026-03-09T18:59:59Z' WHERE reference = ${delivery}`;
    await db().$executeRaw`UPDATE orders SET placed_at = '2026-03-09T19:00:00Z' WHERE reference = ${pickup}`;
    expect(await find({ from: "2026-03-09", to: "2026-03-09" })).toEqual([delivery]);
    expect(await find({ from: "2026-03-10", to: "2026-03-10" })).toEqual([pickup]);
    expect(await find({ from: "2026-03-09", to: "2026-03-10" })).toEqual([pickup, delivery]);
  });

  it("marks items sold out for customers", async () => {
    const context = params({ id: "plain-fries" });
    expect((await read(await setAvailability(patch(staff.KITCHEN_STAFF, { available: false }), context))).data.available).toBe(false);
    expect((await post(deliveryOrder)).status).toBe(409);
    await setAvailability(patch(staff.KITCHEN_STAFF, { available: true }), context);
  });
});

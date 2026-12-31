import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET as viewOrder } from "@/app/api/v1/orders/[reference]/route";
import { POST as createOrder } from "@/app/api/v1/orders/route";
import { POST as validateDelivery } from "@/app/api/v1/delivery/validate/route";
import { POST as quoteCart } from "@/app/api/v1/cart/quote/route";
import { POST as trackOrder } from "@/app/api/v1/orders/track/route";
import { dayNames, localTime } from "@/lib/hours";
import { db } from "@/server/db";
import { switchOrdering } from "@/server/ordering-switch";
import { saveConfig } from "@/server/restaurant-config";
import { deliveryOrder, openRestaurant, params, post, read, request, resetDatabase, signIn, testConfig } from "./helpers";

const pickupOrder = {
  ...deliveryOrder,
  mode: "pickup",
  zoneId: null,
  address: "",
  paymentMethod: "CASH_AT_PICKUP",
  items: [{ productId: "broast", variantId: "half", addOnIds: [], quantity: 1, instructions: "Extra crispy" }],
  expectedTotal: 119_900,
};

beforeEach(async () => {
  await resetDatabase();
  await signIn("RESTAURANT_MANAGER");
  await openRestaurant();
});

describe("placing an order", () => {
  it("checks the pin on validation, quote and placement, including after a radius change", async () => {
    const coverage = { latitude: 31.37, longitude: 74.37, radiusKm: 5 };
    await saveConfig({ coverage }, null);
    const inside = { latitude: 31.414, longitude: 74.37 };
    const outside = { latitude: 31.415, longitude: 74.37 };
    const body = { ...deliveryOrder, location: inside };
    const validate = async (location: typeof inside) =>
      read(await validateDelivery(request("/", { body: { zoneId: deliveryOrder.zoneId, location } }), {}));
    expect((await validate(inside)).status).toBe(200);
    expect((await validate(outside)).error.code).toBe("ZONE_UNSUPPORTED");
    expect((await post(deliveryOrder)).error.code).toBe("LOCATION_REQUIRED");
    expect((await post({ ...body, location: { ...inside, latitude: 91 } })).error.code).toBe("VALIDATION_FAILED");
    expect((await post({ ...body, location: outside, distanceKm: 0 })).error.code).toBe("ZONE_UNSUPPORTED");
    const quote = await read(await quoteCart(request("/", { body }), {}));
    expect(quote.data).toMatchObject({ ready: true, estimatedMinutes: 45 });
    await saveConfig({ coverage: { ...coverage, radiusKm: 4 } }, null);
    expect((await post(body)).error.code).toBe("ZONE_UNSUPPORTED");
    expect(await db().order.count()).toBe(0);
    await saveConfig({ coverage }, null);
    expect((await post({ ...body, items: [{ ...body.items[0], quantity: 2 }] })).error.code).toBe("BELOW_MINIMUM");
    expect((await post(body)).status).toBe(201);
    expect(await db().order.findFirst()).toMatchObject({ deliveryLatitude: inside.latitude, deliveryLongitude: inside.longitude });
    expect((await post(pickupOrder)).status).toBe(201);
  });

  it("keeps a development setup closed under production, even with the switch on", async () => {
    await db().restaurantSettings.update({ where: { id: 1 }, data: { developmentOnly: true } });
    vi.stubEnv("NODE_ENV", "production");
    try {
      await expect(switchOrdering({ enabled: true }, null)).rejects.toMatchObject({ code: "NOT_READY" });
      expect((await post(pickupOrder)).error.code).toBe("ORDERING_OFF");
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("creates a delivery order as Received with an unpaid cash payment", async () => {
    const { status, data } = await post(deliveryOrder);
    expect(status).toBe(201);
    expect(data).toMatchObject({ status: "RECEIVED", total: 69_700, replayed: false });
    expect(data.reference).toMatch(/^GZ-[0-9A-HJKMNP-TV-Z]{8}$/);
    const order = await db().order.findUniqueOrThrow({
      where: { reference: data.reference },
      include: { items: true, history: true, payments: true },
    });
    expect(order).toMatchObject({
      fulfilment: "DELIVERY",
      customerPhone: "+923001234567",
      deliveryZoneName: "Test Zone",
      subtotalMinor: 59_700,
      deliveryFeeMinor: 10_000,
      totalMinor: 69_700,
    });
    expect(order.items[0]).toMatchObject({ productName: "Plain Fries", unitPriceMinor: 19_900, lineTotalMinor: 59_700 });
    expect(order.history).toMatchObject([{ fromStatus: null, toStatus: "RECEIVED", changedById: null }]);
    expect(order.payments).toMatchObject([{ method: "CASH_ON_DELIVERY", status: "PENDING", paidAt: null }]);
  });

  it("creates a pickup order without an address or charge", async () => {
    const { status, data } = await post(pickupOrder);
    expect(status).toBe(201);
    const order = await db().order.findUniqueOrThrow({ where: { reference: data.reference }, include: { items: true } });
    expect(order).toMatchObject({ fulfilment: "PICKUP", addressLine: null, deliveryFeeMinor: 0, totalMinor: 119_900 });
    expect(order.items[0]).toMatchObject({ variantName: "Half", variantDetail: "4 pcs", instructions: "Extra crispy" });
  });

  it("keeps the names and prices of the day after the menu changes", async () => {
    const { data } = await post(deliveryOrder);
    await db().product.update({ where: { slug: "plain-fries" }, data: { name: "New Fries", priceMinor: 99_900 } });
    const view = await read(
      await viewOrder(
        request("/", { headers: { "x-order-token": data.token } }),
        params({ reference: data.reference }),
      ),
    );
    expect(view.data.items[0]).toMatchObject({ name: "Plain Fries", lineTotal: 59_700 });
  });

  it("refuses a tampered or outdated total", async () => {
    const result = await post({ ...deliveryOrder, expectedTotal: 100 });
    expect(result).toMatchObject({ status: 409, error: { code: "TOTAL_CHANGED" } });
    expect(result.error.details.quote.totals.total).toBe(69_700);
    const cheap = { ...deliveryOrder, items: [{ ...deliveryOrder.items[0], expectedUnitPrice: 1 }] };
    expect((await post(cheap)).error.code).toBe("CART_CHANGED");
    expect(await db().order.count()).toBe(0);
  });

  it("refuses unavailable items and invalid variants", async () => {
    await db().product.update({ where: { slug: "plain-fries" }, data: { available: false } });
    expect((await post(deliveryOrder)).error.code).toBe("CART_CHANGED");
    const invalid = { ...pickupOrder, items: [{ ...pickupOrder.items[0], variantId: "giant" }] };
    expect((await post(invalid)).error.code).toBe("CART_CHANGED");
  });

  it.each([
    ["a landline number", { customer: { name: "Test Customer", phone: "042 1234567" } }, "customer.phone"],
    ["no name", { customer: { name: " ", phone: "03001234567" } }, "customer.name"],
    ["no address", { address: "" }, "address"],
  ])("refuses %s and names the field", async (_what, change, field) => {
    const { status, error } = await post({ ...deliveryOrder, ...change });
    expect(status).toBe(422);
    expect(error.details.fields.map((f: { field: string }) => f.field)).toContain(field);
  });

  it("refuses unsupported areas, and online payment methods even if enabled", async () => {
    expect((await post({ ...deliveryOrder, zoneId: "mars" })).error.code).toBe("ZONE_UNSUPPORTED");
    await db().paymentMethodSetting.updateMany({ data: { enabled: true } });
    for (const paymentMethod of ["CARD", "JAZZCASH", "EASYPAISA", "CASH_AT_PICKUP"])
      expect((await post({ ...deliveryOrder, paymentMethod })).error.code).toBe("PAYMENT_UNAVAILABLE");
  });

  it("refuses orders while closed or switched off", async () => {
    const today = localTime(new Date(), "Asia/Karachi").day;
    const farDay = dayNames[(today + 3) % 7] as (typeof dayNames)[number];
    await openRestaurant({ hours: [{ days: [farDay], opens: "10:00", closes: "11:00" }] });
    const closed = await post(deliveryOrder);
    expect(closed.error.code).toBe("RESTAURANT_CLOSED");
    expect(closed.error.message).toContain(farDay);
    await switchOrdering({ enabled: false }, null);
    expect(await post(deliveryOrder)).toMatchObject({ status: 503, error: { code: "ORDERING_OFF" } });
    expect(await db().order.count()).toBe(0);
  });

  it("cannot be switched on before it is set up", async () => {
    await resetDatabase();
    await expect(switchOrdering({ enabled: true }, null)).rejects.toMatchObject({ code: "NOT_READY" });
    // Even a direct database edit does not open it.
    await db().restaurantSettings.update({ where: { id: 1 }, data: { orderingEnabled: true } });
    expect((await post(deliveryOrder)).error.code).toBe("ORDERING_OFF");
    await expect(openRestaurant({ deliveryZones: [], pickupEnabled: testConfig.pickupEnabled })).rejects.toMatchObject({
      code: "NOT_READY",
    });
  });
});

describe("duplicate prevention", () => {
  it("returns the same order for a repeated request", async () => {
    const key = randomUUID();
    const first = await post(deliveryOrder, key);
    const again = await post(deliveryOrder, key);
    expect(again).toMatchObject({ status: 200, data: { reference: first.data.reference, token: first.data.token, replayed: true } });
    expect(await db().order.count()).toBe(1);
  });

  it("creates one order from ten simultaneous clicks", async () => {
    const key = randomUUID();
    const results = await Promise.all(Array.from({ length: 10 }, () => post(deliveryOrder, key)));
    expect(new Set(results.map((r) => r.data?.reference)).size).toBe(1);
    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    expect(await db().order.count()).toBe(1);
    expect(await db().payment.count()).toBe(1);
  });

  it("points an edited retry to the order that already went through", async () => {
    const key = randomUUID();
    const first = await post(deliveryOrder, key);
    const edited = await post({ ...deliveryOrder, instructions: "Ring twice" }, key);
    expect(edited).toMatchObject({ status: 409, error: { code: "ORDER_ALREADY_PLACED" } });
    expect(edited.error.details.order.reference).toBe(first.data.reference);
    expect(await db().order.count()).toBe(1);
  });

  it("requires a key, and lets different customers order at the same time", async () => {
    expect((await post(deliveryOrder, "not-a-uuid")).error.code).toBe("IDEMPOTENCY_KEY_REQUIRED");
    const results = await Promise.all(
      Array.from({ length: 5 }, (_, i) =>
        post({ ...deliveryOrder, customer: { name: "Test Customer", phone: `0300123456${i}` } }),
      ),
    );
    expect(results.every((r) => r.status === 201)).toBe(true);
  });

  it("never gives a single-use promo code to two orders at once", async () => {
    await db().promoCode.create({ data: { code: "ONCE", active: true, type: "FIXED", value: 10_000, usageLimit: 1 } });
    const body = { ...deliveryOrder, promoCode: "ONCE", expectedTotal: 59_700 };
    const results = await Promise.all([post(body), post(body), post(body)]);
    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    expect(await db().order.count()).toBe(1);
  });
});

describe("tracking", () => {
  const view = async (reference: string, token?: string) =>
    read(await viewOrder(request("/", { headers: token ? { "x-order-token": token } : {} }), params({ reference })));
  const track = async (reference: string, phone: string) =>
    read(await trackOrder(request("/", { body: { reference, phone } }), {}));

  it("needs the token, or the reference with the right number", async () => {
    const { data } = await post(deliveryOrder);
    const other = await post(pickupOrder);
    expect((await view(data.reference, data.token)).data.status).toBe("RECEIVED");
    for (const token of [undefined, "wrong", other.data.token])
      expect((await view(data.reference, token)).error.code).toBe("ORDER_NOT_FOUND");
    expect((await track(data.reference, "+92 300 1234567")).data.token).toBe(data.token);
    const wrong = await track(data.reference, "03009999999");
    const missing = await track("GZ-00000000", "03001234567");
    expect(wrong.error.message).toBe(missing.error.message);
    expect(wrong.status).toBe(404);
  });

  it("never shows the customer's name, number or address", async () => {
    const { data } = await post({ ...deliveryOrder, instructions: "Blue gate" });
    const text = JSON.stringify((await view(data.reference, data.token)).data);
    for (const secret of ["Test Customer", "3001234567", "Test Street", "Blue gate"]) expect(text).not.toContain(secret);
  });

  it("stops guessing after ten tries per order", async () => {
    const { data } = await post(deliveryOrder);
    for (let i = 0; i < 10; i++) expect((await track(data.reference, `0300000000${i}`)).status).toBe(404);
    expect((await track(data.reference, "03001234567")).status).toBe(429);
  });
});

describe("request safety", () => {
  const raw = (init: RequestInit) =>
    createOrder(
      new Request("http://localhost:3000/api/v1/orders", {
        method: "POST",
        ...init,
        headers: { host: "localhost:3000", "idempotency-key": randomUUID(), "content-type": "application/json", ...init.headers },
      }),
      {},
    );

  it("refuses other websites, oversized bodies, broken JSON and other content types", async () => {
    const body = JSON.stringify(deliveryOrder);
    expect((await raw({ body, headers: { origin: "https://evil.example" } })).status).toBe(403);
    expect((await raw({ body: JSON.stringify({ x: "a".repeat(40_000) }) })).status).toBe(413);
    expect((await raw({ body: "{" })).status).toBe(400);
    expect((await raw({ body, headers: { "content-type": "text/plain" } })).status).toBe(415);
  });

  it("hides customer details from errors and logs when the database fails", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const failure = Object.assign(new Error("failed for +923001234567 Test Customer"), {
      name: "PrismaClientUnknownRequestError",
    });
    const spy = vi.spyOn(db(), "$transaction").mockRejectedValue(failure);
    const { status, error } = await post(deliveryOrder);
    const logged = JSON.stringify(log.mock.calls);
    spy.mockRestore();
    log.mockRestore();
    expect(status).toBe(500);
    expect(error).toMatchObject({ code: "INTERNAL_ERROR" });
    expect(logged).toContain(error.requestId);
    expect(JSON.stringify(error) + logged).not.toMatch(/3001234567|Test Customer/);
  });
});

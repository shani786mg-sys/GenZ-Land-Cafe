import { beforeAll, describe, expect, it } from "vitest";
import { POST as quoteCart } from "@/app/api/v1/cart/quote/route";
import { POST as validateDelivery } from "@/app/api/v1/delivery/validate/route";
import { normalizePhone } from "@/lib/checkout-validation";
import { isOpen, nextOpening } from "@/lib/hours";
import { db } from "@/server/db";
import { openRestaurant, read, request, resetDatabase, signIn } from "./helpers";

const item = (productId: string, extra: object = {}) => ({ productId, quantity: 1, ...extra });
const quote = async (body: object) =>
  read(await quoteCart(request("/api/v1/cart/quote", { body: { mode: "pickup", ...body } }), {}));

beforeAll(async () => {
  await resetDatabase();
  await signIn("RESTAURANT_MANAGER");
  await openRestaurant();
});

describe("cart check", () => {
  it("prices each variant from the database", async () => {
    const { data } = await quote({
      items: [item("creamy-tikka", { variantId: "large", quantity: 2 }), item("broast", { variantId: "half" })],
    });
    expect(data.items.map((i: { unitPrice: number }) => i.unitPrice)).toEqual([139_900, 119_900]);
    expect(data.totals).toEqual({ subtotal: 399_700, discount: 0, deliveryFee: 0, total: 399_700 });
    expect(data).toMatchObject({ ready: true, estimatedMinutes: 25 });
  });

  it("ignores prices sent by the browser and reports the difference", async () => {
    const { data } = await quote({ items: [item("plain-fries", { expectedUnitPrice: 100, unitPrice: 1 })] });
    expect(data.items[0]).toMatchObject({ unitPrice: 19_900, previousUnitPrice: 100 });
    expect(data.items[0].message).toContain("Rs 199");
    expect(data.ready).toBe(false);
  });

  it.each([
    ["nope", {}, "PRODUCT_NOT_FOUND"],
    ["broast", {}, "VARIANT_REQUIRED"],
    ["broast", { variantId: "giant" }, "INVALID_VARIANT"],
    ["plain-fries", { variantId: "large" }, "INVALID_VARIANT"],
    ["plain-fries", { addOnIds: ["gold-leaf"] }, "INVALID_ADD_ON"],
  ])("explains a bad item: %s %o", async (id, extra, problem) => {
    const { data } = await quote({ items: [item(id, extra)] });
    expect(data.items[0]).toMatchObject({ problem, unitPrice: null });
    expect(data.items[0].message).toBeTruthy();
    expect(data.ready).toBe(false);
  });

  it("notices sold-out products and variants", async () => {
    await db().product.update({ where: { slug: "saucy-wings" }, data: { available: false } });
    await db().productVariant.updateMany({
      where: { code: "full", product: { slug: "broast" } },
      data: { available: false },
    });
    const { data } = await quote({
      items: [item("saucy-wings"), item("broast", { variantId: "full" }), item("plain-fries")],
    });
    expect(data.items.map((i: { problem: string }) => i.problem)).toEqual([
      "PRODUCT_UNAVAILABLE", "VARIANT_UNAVAILABLE", null,
    ]);
    expect(data.totals.subtotal).toBe(19_900);
  });

  it("applies the zone's charge, free-delivery step and minimum", async () => {
    const delivery = { mode: "delivery", zoneId: "test-zone" };
    const small = await quote({ ...delivery, items: [item("plain-fries")] });
    expect(small.data.blocks[0].code).toBe("BELOW_MINIMUM");
    const normal = await quote({ ...delivery, items: [item("plain-fries", { quantity: 3 })] });
    expect(normal.data.totals).toMatchObject({ deliveryFee: 10_000, total: 69_700 });
    expect(normal.data.estimatedMinutes).toBe(45);
    const large = await quote({ ...delivery, items: [item("plain-fries", { quantity: 11 })] });
    expect(large.data.totals.deliveryFee).toBe(0);
  });

  it("never guesses a charge for an unknown area", async () => {
    const { data } = await quote({ mode: "delivery", zoneId: "mars", items: [item("plain-fries")] });
    expect(data.totals.deliveryFee).toBeNull();
    expect(data.blocks[0].code).toBe("ZONE_UNSUPPORTED");
    const check = (zoneId: string) =>
      validateDelivery(request("/api/v1/delivery/validate", { body: { zoneId, subtotal: 60_000 } }), {});
    expect((await read(await check("mars"))).error.code).toBe("ZONE_UNSUPPORTED");
    expect((await read(await check("test-zone"))).data).toMatchObject({ deliveryFee: 10_000, meetsMinimum: true });
  });

  it.each([
    [{ items: [] }],
    [{ items: [item("plain-fries", { quantity: 0 })] }],
    [{ items: [item("plain-fries", { quantity: 51 })] }],
    [{ items: [item("plain-fries", { quantity: 1.5 })] }],
    [{ items: [item("'; DROP TABLE orders; --")] }],
  ])("rejects malformed input %#", async (body) => {
    expect((await quote(body)).error.code).toBe("VALIDATION_FAILED");
  });

  it("applies promo codes on the server only", async () => {
    await db().promoCode.create({ data: { code: "TEST10", active: true, type: "PERCENT", value: 10, minSubtotalMinor: 30_000 } });
    const items = [item("plain-fries", { quantity: 3 })];
    expect((await quote({ items, promoCode: "test10" })).data.totals).toMatchObject({ discount: 6000, total: 53_700 });
    expect((await quote({ items, promoCode: "FAKE" })).data.blocks[0].code).toBe("INVALID_PROMO");
    expect((await quote({ items: [item("plain-fries")], promoCode: "TEST10" })).data.totals.discount).toBe(0);
  });
});

describe("Pakistani mobile numbers", () => {
  it.each(["03001234567", "0300 1234567", "0300-1234567", "+92 300 1234567", "923001234567", "00923001234567"])(
    "normalizes %s",
    (value) => expect(normalizePhone(value)).toBe("+923001234567"),
  );
  it.each(["", "0421234567", "0300123456", "030012345678", "+1 300 1234567", "0300123456a"])(
    "refuses %j",
    (value) => expect(normalizePhone(value)).toBeNull(),
  );
});

describe("opening hours in Karachi time", () => {
  // Friday 6 pm to 2 am
  const shift = [{ day: 5, opensAt: 18 * 60, closesAt: 2 * 60 }];
  const zone = "Asia/Karachi";
  const at = (iso: string) => new Date(`${iso}+05:00`);
  it("handles shifts that run past midnight", () => {
    expect(isOpen(shift, at("2027-01-01T17:59"), zone)).toBe(false);
    expect(isOpen(shift, at("2027-01-01T18:00"), zone)).toBe(true);
    expect(isOpen(shift, at("2027-01-02T01:59"), zone)).toBe(true);
    expect(isOpen(shift, at("2027-01-02T02:00"), zone)).toBe(false);
  });
  it("names the next opening", () => {
    expect(nextOpening(shift, at("2027-01-01T12:00"), zone)).toBe("today at 6:00 pm");
    expect(nextOpening(shift, at("2027-01-02T12:00"), zone)).toBe("Friday at 6:00 pm");
    expect(nextOpening([], at("2027-01-02T12:00"), zone)).toBeNull();
  });
});

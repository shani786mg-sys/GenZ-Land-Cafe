import sharp from "sharp";
import { beforeEach, describe, expect, it } from "vitest";
import { DELETE as removeImage, PUT as setImage } from "@/app/api/v1/admin/deals/[id]/image/route";
import { PATCH as setDeal } from "@/app/api/v1/admin/deals/[id]/route";
import { GET as listOffers, POST as addDeal } from "@/app/api/v1/admin/deals/route";
import { PATCH as setProduct } from "@/app/api/v1/admin/products/[id]/route";
import { PATCH as setCode } from "@/app/api/v1/admin/promo-codes/[id]/route";
import { POST as addCode } from "@/app/api/v1/admin/promo-codes/route";
import { POST as quoteCart } from "@/app/api/v1/cart/quote/route";
import { bestDiscount } from "@/lib/offers";
import type { Deal } from "@/lib/types";
import { db } from "@/server/db";
import { loadStorefront } from "@/server/menu";
import type { RoleKey } from "@/server/permissions";
import { deliveryOrder, freshIp, openRestaurant, params, post, read, request, resetDatabase, signIn } from "./helpers";

let staff: Partial<Record<RoleKey, { cookie: string }>>;
beforeEach(async () => {
  await resetDatabase();
  staff = { RESTAURANT_MANAGER: await signIn("RESTAURANT_MANAGER") };
  await openRestaurant();
});

const as = (body?: unknown, method?: string, who: RoleKey = "RESTAURANT_MANAGER") =>
  request("/", { headers: staff[who], body, method });
const create = async (body: unknown) => read(await addDeal(as(body), {}));
const edit = async (id: string, body: unknown) => read(await setDeal(as(body, "PATCH"), params({ id })));
const createCode = async (code: string, details: object = {}) => read(await addCode(as({ code, details: { ...codeTerms, ...details } }), {}));
const editCode = async (id: string, body: unknown) => read(await setCode(as(body, "PATCH"), params({ id })));
const live = async (body: object) => {
  const { data, error } = await create(body);
  if (error) throw new Error(JSON.stringify(error));
  return (await edit(data.id, { active: true })).data;
};
const liveCode = async (code: string, details: object = {}) => {
  const { data, error } = await createCode(code, details);
  if (error) throw new Error(JSON.stringify(error));
  return (await editCode(data.id, { active: true })).data;
};

const hour = 3_600_000;
const at = (hours: number) => new Date(Date.now() + hours * hour).toISOString();
const base = { description: null, startsAt: null, endsAt: null };
const discount = { ...base, title: "Fries offer", kind: "percent", value: 10, productIds: ["plain-fries"], minSubtotal: 0, maxDiscount: null };
const wholeMenu = { ...discount, title: "Everything", productIds: null };
const codeTerms = { kind: "percent", value: 10, productIds: null, minSubtotal: 0, maxDiscount: null, usageLimit: null, perCustomerLimit: null, startsAt: null, endsAt: null };
/** Rs 199 × 2 + Rs 1,199 one by one: Rs 1,597 */
const combo = {
  ...base, title: "Broast Box", kind: "combo", price: 140_000,
  items: [{ productId: "plain-fries", variantId: null, quantity: 2 }, { productId: "broast", variantId: "half", quantity: 1 }],
};

const fries = (quantity = 1) => ({ productId: "plain-fries", quantity });
const quote = async (items: object[], promoCode?: string) =>
  (await read(await quoteCart(request("/", { body: { mode: "pickup", items, promoCode } }), {}))).data;
const pickup = (items: object[], expectedTotal: number, extra: object = {}) =>
  post({ ...deliveryOrder, mode: "pickup", zoneId: null, address: "", paymentMethod: "CASH_AT_PICKUP", items, expectedTotal, ...extra });

describe("what customers see", () => {
  it("shows nothing until a deal is switched on, and only between its dates", async () => {
    const shown = async () => (await loadStorefront()).deals.map((d) => d.id);
    const { data, status } = await create(discount);
    expect(status).toBe(201);
    expect(data).toMatchObject({ id: "fries-offer", status: "off", active: false });
    expect(await shown()).toEqual([]);
    expect((await quote([fries()])).totals.discount).toBe(0);

    expect((await edit(data.id, { active: true })).data.status).toBe("live");
    expect(await shown()).toEqual(["fries-offer"]);
    const starts = at(1);
    expect((await edit(data.id, { details: { ...discount, startsAt: starts } })).data.status).toBe("scheduled");
    expect(await shown()).toEqual([]);
    expect((await loadStorefront()).changesAt).toBe(starts);
    // Time passes and it ends by itself, still switched on.
    await db().deal.updateMany({ data: { startsAt: new Date(at(-2)), endsAt: new Date(at(-1)) } });
    expect(await shown()).toEqual([]);
    expect((await quote([fries()])).totals.discount).toBe(0);
    expect((await edit(data.id, { active: false })).data.status).toBe("off");
    expect((await edit(data.id, { active: true })).error.code).toBe("ENDED");
    expect((await edit(data.id, { archived: true })).data.status).toBe("archived");
    expect((await edit(data.id, { active: true })).error.code).toBe("ARCHIVED");
    expect((await edit(data.id, { archived: false })).data).toMatchObject({ status: "off", active: false });
  });

  it("never sends promo codes to the browser, only whether one works", async () => {
    expect((await loadStorefront()).acceptsCodes).toBe(false);
    await liveCode("SECRET15", { usageLimit: 1 });
    const data = await loadStorefront();
    expect(data.acceptsCodes).toBe(true);
    expect(JSON.stringify(data)).not.toContain("SECRET15");
    await db().promoCode.updateMany({ data: { usedCount: 1 } });
    expect((await loadStorefront()).acceptsCodes).toBe(false);
  });

  it("drops a deal whose products are all off the menu", async () => {
    const deal = await live(discount);
    await db().product.update({ where: { slug: "plain-fries" }, data: { active: false } });
    expect((await loadStorefront()).deals).toEqual([]);
    const { data } = await read(await listOffers(as(), {}));
    expect(data.deals[0]).toMatchObject({ id: deal.id, problem: expect.stringContaining("None of its products") });
  });
});

describe("discounts at checkout", () => {
  it("takes the discount off on the server and keeps it on the order", async () => {
    await live(discount);
    // 10% of Rs 199 is Rs 19.90, rounded to Rs 20 in the customer's favour
    expect((await quote([fries(3)])).totals).toMatchObject({ subtotal: 59_700, discount: 6000, total: 53_700 });
    expect((await pickup([fries(3)], 59_700)).error.code).toBe("TOTAL_CHANGED");
    const { status, data } = await pickup([fries(3)], 53_700);
    expect(status).toBe(201);
    await edit("fries-offer", { archived: true });
    const order = await db().order.findUniqueOrThrow({ where: { reference: data.reference } });
    expect(order).toMatchObject({ discountMinor: 6000, discountLabel: "Fries offer", totalMinor: 53_700 });
    expect((await pickup([fries(3)], 53_700)).error.code).toBe("TOTAL_CHANGED");
  });

  it("applies minimums and caps", async () => {
    await live({ ...wholeMenu, value: 50, minSubtotal: 50_000, maxDiscount: 20_000 });
    expect((await quote([fries(2)])).totals.discount).toBe(0);
    expect((await quote([fries(3)])).totals.discount).toBe(20_000);
  });

  it("gives the biggest saving, never two at once", async () => {
    await live({ ...discount, kind: "fixed", value: 5000 });
    await live({ ...discount, title: "Smaller" });
    await live({ ...wholeMenu, value: 20 });
    const code = await liveCode("TINY", { value: 5 });
    const best = await quote([fries(3)], "TINY");
    expect(best).toMatchObject({ totals: { discount: 15_000 }, discount: { label: "Fries offer", fromCode: false }, blocks: [] });
    // A code that wasn't what saved the money isn't used up.
    expect((await pickup([fries(3)], 44_700, { promoCode: "TINY" })).status).toBe(201);
    expect(await db().promoCode.findUniqueOrThrow({ where: { id: code.id } })).toMatchObject({ usedCount: 0 });

    await editCode(code.id, { details: { ...codeTerms, value: 50 } });
    expect((await pickup([fries(2)], 19_900, { promoCode: "tiny" })).status).toBe(201);
    expect(await db().promoCode.findUniqueOrThrow({ where: { id: code.id } })).toMatchObject({ usedCount: 1 });
    expect(await db().order.findFirst({ orderBy: { placedAt: "desc" } })).toMatchObject({ discountLabel: "Code TINY" });
  });

  it("refuses codes that are off, over, too small an order or for other products", async () => {
    const { data } = await createCode("SOON");
    const reason = async (items = [fries()]) => (await quote(items, "SOON")).blocks[0]?.message ?? null;
    expect(await reason()).toMatch(/isn't valid/);
    await editCode(data.id, { active: true });
    expect(await reason()).toBeNull();
    await editCode(data.id, { details: { ...codeTerms, startsAt: at(1) } });
    expect(await reason()).toMatch(/isn't valid/);
    await editCode(data.id, { details: { ...codeTerms, minSubtotal: 100_000 } });
    expect(await reason()).toMatch(/Rs 1,000 or more/);
    await editCode(data.id, { details: { ...codeTerms, productIds: ["broast"] } });
    expect(await reason()).toMatch(/doesn't cover/);
    await editCode(data.id, { archived: true });
    expect(await reason()).toMatch(/isn't valid/);
    expect((await pickup([fries()], 17_900, { promoCode: "SOON" })).status).not.toBe(201);
    expect(await db().order.count()).toBe(0);
  });

  it("holds a code to its limit per customer", async () => {
    await liveCode("ONEEACH", { perCustomerLimit: 1 });
    expect((await pickup([fries()], 17_900, { promoCode: "ONEEACH" })).status).toBe(201);
    expect((await pickup([fries()], 17_900, { promoCode: "ONEEACH" })).status).not.toBe(201);
    const customer = { name: "Someone Else", phone: "03007654321" };
    expect((await pickup([fries()], 17_900, { promoCode: "ONEEACH", customer })).status).toBe(201);
  });

  it("slows down guessing codes", async () => {
    const ip = freshIp();
    const guess = async (promoCode?: string) =>
      (await quoteCart(request("/", { headers: { "x-forwarded-for": ip }, body: { mode: "pickup", items: [fries()], promoCode } }), {})).status;
    const results = [];
    for (let i = 0; i < 32; i++) results.push(await guess(`GUESS${i}`));
    expect(results.filter((s) => s === 200)).toHaveLength(30);
    expect(results.at(-1)).toBe(429);
    // Everyone else's cart, and this one without a code, still work.
    expect(await guess()).toBe(200);
  });
});

describe("combos", () => {
  const box = { productId: "broast-box", quantity: 1 };

  it("sells the parts as one item at the combo price", async () => {
    const { data } = await create(combo);
    expect(data).toMatchObject({ id: "broast-box", price: 140_000, regularPrice: 159_700, status: "off" });
    expect((await pickup([box], 140_000)).status).toBe(409);
    await edit(data.id, { active: true });
    const { products, deals } = await loadStorefront();
    expect(deals[0]).toMatchObject({ kind: "combo", productId: "broast-box", regularPrice: 159_700 });
    expect(products.find((p) => p.id === "broast-box")).toMatchObject({
      category: "deals", type: "combo", basePrice: 140_000, available: true,
      includes: [{ name: "Plain Fries", quantity: 2 }, { name: "Broast (Half)", quantity: 1 }],
    });
    const placed = await pickup([box], 140_000);
    expect(placed.status).toBe(201);
    const order = await db().order.findUniqueOrThrow({
      where: { reference: placed.data.reference },
      include: { items: { include: { customizations: true } } },
    });
    expect(order.items[0]).toMatchObject({ productName: "Broast Box", unitPriceMinor: 140_000 });
    expect(order.items[0]!.customizations.map((o) => `${o.quantity} ${o.name}`).sort()).toEqual(["1 Broast (Half)", "2 Plain Fries"]);
  });

  it("can't be ordered once its deal ends or a part runs out", async () => {
    await live(combo);
    const available = async () => (await loadStorefront()).products.find((p) => p.id === "broast-box")?.available;
    expect(await available()).toBe(true);
    await db().productVariant.updateMany({ where: { code: "half", product: { slug: "broast" } }, data: { available: false } });
    expect(await available()).toBe(false);
    expect((await pickup([box], 140_000)).status).toBe(409);
    await db().productVariant.updateMany({ data: { available: true } });
    await db().deal.updateMany({ data: { endsAt: new Date(at(-1)) } });
    expect(await available()).toBeUndefined();
    expect((await pickup([box], 140_000)).status).toBe(409);
  });

  it("isn't discounted further", async () => {
    await live(combo);
    await live({ ...wholeMenu, value: 50 });
    await liveCode("HALF", { value: 50 });
    expect((await quote([box])).totals).toMatchObject({ discount: 0, total: 140_000 });
    expect((await quote([box, fries()])).totals.discount).toBe(10_000);
    expect((await quote([box], "HALF")).blocks[0].code).toBe("INVALID_PROMO");
  });

  it("has to be a real saving, with every size chosen", async () => {
    expect((await create({ ...combo, price: 159_700 })).error).toMatchObject({ code: "NOT_A_DEAL", message: expect.stringContaining("Rs 1,597") });
    const [first, second] = combo.items;
    expect((await create({ ...combo, items: [first, { ...second, variantId: null }] })).error.code).toBe("VARIANT_REQUIRED");
    expect((await create({ ...combo, items: [{ ...first, quantity: 1 }] })).status).toBe(422);
    expect((await create({ ...combo, items: [first, { ...second, productId: "nothing" }] })).error.code).toBe("MENU_CHANGED");
    await live(combo);
    expect((await create({ ...combo, title: "Nested", items: [first, { productId: "broast-box", variantId: null, quantity: 1 }] })).error.code).toBe("MENU_CHANGED");
    // Cheaper parts later on: the manager is told.
    await db().product.update({ where: { slug: "plain-fries" }, data: { priceMinor: 5000 } });
    expect((await read(await listOffers(as(), {}))).data.deals[0].problem).toMatch(/same or less/);
  });

  it("is managed with the deals, not as a menu product", async () => {
    await live(combo);
    expect((await read(await setProduct(as({ name: "Sneaky" }, "PATCH"), params({ id: "broast-box" })))).status).toBe(404);
    const { data } = await edit("broast-box", { details: { ...combo, title: "Big Box", price: 130_000 } });
    expect(data).toMatchObject({ id: "broast-box", title: "Big Box", price: 130_000, status: "live" });
    expect((await loadStorefront()).products.find((p) => p.id === "broast-box")).toMatchObject({ name: "Big Box", basePrice: 130_000 });
    expect((await edit("broast-box", { details: discount })).error.code).toBe("KIND_FIXED");
  });
});

describe("mistakes and permissions", () => {
  it("refuses discounts that would give food away", async () => {
    const refused = [
      { ...discount, value: 100 },
      { ...discount, value: 0 },
      { ...discount, kind: "fixed", value: 5050 },
      { ...discount, productIds: [] },
      { ...discount, maxDiscount: 10_000 },
      { ...wholeMenu, kind: "fixed", value: 20_000, minSubtotal: 20_000 },
      { ...discount, startsAt: at(2), endsAt: at(1) },
      { ...discount, price: 1 },
    ];
    for (const body of refused) expect((await create(body)).status, JSON.stringify(body)).toBe(422);
    expect((await create({ ...discount, kind: "fixed", value: 19_900 })).error.code).toBe("TOO_MUCH_OFF");
    expect((await createCode("BIG", { kind: "fixed", value: 20_000 })).status).toBe(422);
    expect(await db().deal.count()).toBe(0);
  });

  it("never makes an item free, even if its price drops later", async () => {
    await live({ ...discount, kind: "fixed", value: 15_000 });
    await db().product.update({ where: { slug: "plain-fries" }, data: { priceMinor: 15_000 } });
    expect((await quote([fries()])).totals).toMatchObject({ discount: 0, total: 15_000 });
  });

  it("keeps names and codes unique, and used codes above their count", async () => {
    await create(discount);
    expect((await create({ ...discount, title: "FRIES offer" })).error.code).toBe("NAME_TAKEN");
    const { data } = await createCode("eid20");
    expect(data.code).toBe("EID20");
    await editCode(data.id, { archived: true });
    expect((await createCode("EID20")).error.code).toBe("CODE_TAKEN");
    await editCode(data.id, { archived: false });
    await db().promoCode.updateMany({ data: { usedCount: 5 } });
    expect((await editCode(data.id, { details: { ...codeTerms, usageLimit: 4 } })).error.code).toBe("LIMIT_TOO_LOW");
    expect((await editCode("not-an-id", { active: true })).status).toBe(404);
  });

  it("is only for staff who manage the menu, and is logged", async () => {
    expect((await addDeal(request("/", { body: discount }), {})).status).toBe(401);
    staff.KITCHEN_STAFF = await signIn("KITCHEN_STAFF");
    expect((await addDeal(as(discount, "POST", "KITCHEN_STAFF"), {})).status).toBe(403);
    expect((await listOffers(as(undefined, "GET", "KITCHEN_STAFF"), {})).status).toBe(403);
    await live(discount);
    const log = await db().activityLog.findMany({ where: { entityType: "deal" }, orderBy: { createdAt: "asc" } });
    expect(log.map((l) => l.action)).toEqual(["deal.created", "deal.changed"]);
  });

  it("keeps a deal's photo while other photos are cleaned up", async () => {
    const upload = async (color: string) =>
      new Request("http://localhost:3000/", {
        method: "PUT",
        headers: { host: "localhost:3000", origin: "http://localhost:3000", ...staff.RESTAURANT_MANAGER },
        body: new Uint8Array(await sharp({ create: { width: 400, height: 400, channels: 3, background: color } }).png().toBuffer()),
      });
    await create(discount);
    await create(combo);
    const one = await read(await setImage(await upload("#a53"), params({ id: "fries-offer" })));
    expect(one.data.image).toMatch(/^\/media\/.+\.webp$/);
    const two = await read(await setImage(await upload("#35a"), params({ id: "broast-box" })));
    expect(two.data.image).not.toBe(one.data.image);
    expect(await db().deal.findUnique({ where: { slug: "fries-offer" } })).toMatchObject({ imageUrl: one.data.image });
    expect(await db().mediaAsset.count()).toBe(2);
    expect((await read(await removeImage(as(undefined, "DELETE"), params({ id: "broast-box" })))).data.image).toBeNull();
  });
});

it("never takes off more than the discounted items cost", () => {
  const fixed: Deal = {
    id: "x", kind: "fixed", title: "X", description: null, image: null, productId: null, regularPrice: null,
    value: 50_000, productIds: null, minSubtotal: 0, maxDiscount: null, endsAt: null,
  };
  const lines = [
    { productId: "a", combo: false, unitPrice: 10_000, quantity: 1 },
    { productId: "b", combo: true, unitPrice: 90_000, quantity: 1 },
  ];
  expect(bestDiscount([fixed], lines, 100_000)?.amount).toBe(10_000);
});

import sharp from "sharp";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PUT as setCategoryImage } from "@/app/api/v1/admin/categories/[slug]/image/route";
import { PATCH as setCategory } from "@/app/api/v1/admin/categories/[slug]/route";
import { POST as addCategory } from "@/app/api/v1/admin/categories/route";
import { GET as menu } from "@/app/api/v1/admin/menu/route";
import { PATCH as setAvailability } from "@/app/api/v1/admin/products/[id]/availability/route";
import { PUT as setImage } from "@/app/api/v1/admin/products/[id]/image/route";
import { PATCH as setProduct } from "@/app/api/v1/admin/products/[id]/route";
import { PUT as setProductOrder } from "@/app/api/v1/admin/products/order/route";
import { POST as addProduct } from "@/app/api/v1/admin/products/route";
import { db } from "@/server/db";
import { loadStorefront } from "@/server/menu";
import type { RoleKey } from "@/server/permissions";
import { seed } from "../prisma/seed";
import { deliveryOrder, openRestaurant, params, post, read, request, resetDatabase, signIn } from "./helpers";

const staff = {} as Record<RoleKey, { cookie: string }>;
const pickup = { ...deliveryOrder, mode: "pickup", zoneId: null, address: "", paymentMethod: "CASH_AT_PICKUP" };

beforeAll(async () => {
  await resetDatabase();
  for (const role of ["SUPER_ADMIN", "RESTAURANT_MANAGER", "KITCHEN_STAFF"] as const) staff[role] = await signIn(role);
  await openRestaurant();
});
beforeEach(() => db().$executeRaw`DELETE FROM rate_limits`);

const as = (who: RoleKey, body?: unknown, method?: string) => request("/", { headers: staff[who], body, method });
const product = async (slug: string) => (await loadStorefront()).products.find((p) => p.id === slug);

describe("adding, archiving and ordering", () => {
  const edit = async (slug: string, body: unknown) =>
    read(await setProduct(as("RESTAURANT_MANAGER", body, "PATCH"), params({ id: slug })));
  const add = async (body: unknown) => read(await addProduct(as("RESTAURANT_MANAGER", body), {}));
  const category = async (slug: string, body: unknown) =>
    read(await setCategory(as("RESTAURANT_MANAGER", body, "PATCH"), params({ slug })));
  const upload = async () =>
    new Request("http://localhost:3000/", {
      method: "PUT",
      headers: { host: "localhost:3000", origin: "http://localhost:3000", ...staff.RESTAURANT_MANAGER },
      body: new Uint8Array(await sharp({ create: { width: 500, height: 500, channels: 3, background: "#a53" } }).png().toBuffer()),
    });
  const single = (price: number) => ({ kind: "single", price });

  it("adds a product hidden, then shows it", async () => {
    const { status, data } = await add({ name: "100% Loaded Fries", category: "starters", description: " Hot ", pricing: single(45_000) });
    expect(status).toBe(201);
    expect(data).toMatchObject({ id: "100-loaded-fries", status: "hidden", price: 45_000, description: "Hot", image: null });
    expect(await product(data.id)).toBeUndefined();
    expect((await post({ ...pickup, items: [{ productId: data.id, quantity: 1 }], expectedTotal: 45_000 })).status).toBe(409);
    await edit(data.id, { active: true });
    expect(await product(data.id)).toMatchObject({ basePrice: 45_000, available: true });
    expect((await add({ name: "100% LOADED fries", category: "starters", pricing: single(100) })).error.code).toBe("NAME_TAKEN");
    // % is only a letter here, not "anything"
    expect((await add({ name: "100_ Loaded Fries", category: "starters", pricing: single(100) })).status).toBe(201);
  });

  it("gives every product its own id, which a new name doesn't change", async () => {
    const one = await add({ name: "Plain Fries", category: "burgers", pricing: single(10_000) });
    expect(one.data.id).not.toBe("plain-fries");
    expect((await edit(one.data.id, { name: "Side Fries" })).data).toMatchObject({ id: one.data.id, name: "Side Fries" });
    expect((await add({ name: "پراٹھا", category: "burgers", pricing: single(10_000) })).data.id).toMatch(/^[a-z0-9-]+$/);
    const twins = await Promise.all([1, 2].map(() => add({ name: "Twin", category: "burgers", pricing: single(10_000) })));
    expect(twins.map((t) => t.status).sort()).toEqual([201, 409]);
  });

  it("changes sizes without touching orders that used them", async () => {
    const pizza = (await loadStorefront()).products.find((p) => p.type === "size")!;
    const rows = await db().productVariant.findMany({ where: { product: { slug: pizza.id } }, orderBy: { displayOrder: "asc" } });
    const [small, medium, large] = pizza.variants;
    const placed = await post({ ...pickup, items: [{ productId: pizza.id, variantId: small!.id, quantity: 1 }], expectedTotal: small!.price });
    expect(placed.status).toBe(201);
    const keep = (v: typeof small) => ({ id: v!.id, name: v!.name, detail: v!.detail, price: v!.price });

    const { data } = await edit(pizza.id, {
      pricing: { kind: "size", options: [keep(large), { name: "Party", detail: '18"', price: 350_000 }, keep(medium)] },
    });
    expect(data.variants.map((v: { id: string }) => v.id)).toEqual([large!.id, "party", medium!.id]);
    expect((await product(pizza.id))?.variants).toHaveLength(3);
    const gone = await post({ ...pickup, items: [{ productId: pizza.id, variantId: small!.id, quantity: 1 }], expectedTotal: small!.price });
    expect(gone.status).toBe(409);
    const line = await db().orderItem.findFirstOrThrow({ where: { order: { reference: placed.data.reference } } });
    expect(line).toMatchObject({ variantId: rows[0]!.id, variantName: small!.name, unitPriceMinor: small!.price });

    // The seed doesn't bring back what staff removed, and the same name brings back the same row.
    await seed();
    expect((await product(pizza.id))?.variants.map((v) => v.id)).toEqual([large!.id, "party", medium!.id]);
    const { name, detail, price } = small!;
    await edit(pizza.id, { pricing: { kind: "size", options: [{ name, detail, price }, keep(medium), keep(large)] } });
    expect(await product(pizza.id)).toEqual(pizza);
    const after = await db().productVariant.findMany({ where: { product: { slug: pizza.id }, active: true }, orderBy: { displayOrder: "asc" } });
    expect(after.map((v) => v.id)).toEqual(rows.map((v) => v.id));
  });

  it("switches between one price and portions", async () => {
    const options = [{ name: "Half", detail: "4 pcs", price: 50_000 }, { name: "Full", detail: "8 pcs", price: 90_000 }];
    const { data } = await edit("plain-fries", { pricing: { kind: "portion", options } });
    expect(data).toMatchObject({ type: "quantity", variantLabel: "Portion", price: null });
    expect(await product("plain-fries")).toMatchObject({ basePrice: 50_000, variants: [{ id: "half" }, { id: "full" }] });
    expect((await edit("plain-fries", { pricing: single(19_900) })).data).toMatchObject({ type: "fixed", price: 19_900, variants: [], variantLabel: null });
  });

  it("archives a product and restores it as it was, hidden", async () => {
    await setImage(await upload(), params({ id: "plain-fries" }));
    const id = (await db().product.findUniqueOrThrow({ where: { slug: "plain-fries" } })).id;
    const image = (await product("plain-fries"))?.image;
    expect((await edit("plain-fries", { archived: true })).data.status).toBe("archived");
    expect(await product("plain-fries")).toBeUndefined();
    expect((await post(deliveryOrder)).status).toBe(409);
    expect((await edit("plain-fries", { active: true })).error.code).toBe("ARCHIVED");
    expect((await setAvailability(as("KITCHEN_STAFF", { available: false }, "PATCH"), params({ id: "plain-fries" }))).status).toBe(404);
    expect(JSON.stringify((await read(await menu(as("KITCHEN_STAFF"), {}))).data)).not.toContain('"plain-fries"');
    await seed();
    expect(await product("plain-fries")).toBeUndefined();
    expect((await edit("plain-fries", { archived: false })).data).toMatchObject({ status: "hidden", price: 19_900 });
    await edit("plain-fries", { active: true });
    expect((await product("plain-fries"))?.image).toEqual(image);
    expect((await db().product.findUniqueOrThrow({ where: { slug: "plain-fries" } })).id).toBe(id);
    expect((await post(deliveryOrder)).status).toBe(201);
  });

  it("reorders the items of one category", async () => {
    const listed = async () =>
      (await read(await menu(as("SUPER_ADMIN"), {}))).data.products
        .filter((p: { category: string; status: string }) => p.category === "starters" && p.status !== "archived")
        .map((p: { id: string }) => p.id) as string[];
    const ids = await listed();
    const put = async (list: string[]) => setProductOrder(as("SUPER_ADMIN", { category: "starters", ids: list }, "PUT"), {});
    expect((await put(ids.slice(1))).status).toBe(409);
    expect((await put([...ids.slice(1), ids[1]!])).status).toBe(409);
    expect((await put([...ids].reverse())).status).toBe(200);
    expect(await listed()).toEqual([...ids].reverse());
    expect((await loadStorefront()).products.filter((p) => p.category === "starters").at(-1)?.id).toBe(ids[0]);
    await put(ids);
  });

  it("adds a category that needs a photo and an item before customers see it", async () => {
    const created = await read(await addCategory(as("RESTAURANT_MANAGER", { name: "Rice Bowls", itemLabel: "Rice bowl" }), {}));
    expect(created).toMatchObject({ status: 201, data: { slug: "rice-bowls", status: "hidden", image: null } });
    expect((await read(await addCategory(as("RESTAURANT_MANAGER", { name: "rice bowls", itemLabel: "Bowl" }), {}))).error.code).toBe("NAME_TAKEN");
    expect((await category("rice-bowls", { active: true })).error.code).toBe("PHOTO_REQUIRED");
    expect((await setCategoryImage(await upload(), params({ slug: "rice-bowls" }))).status).toBe(200);
    expect((await category("rice-bowls", { active: true })).status).toBe(200);
    const shown = async () => (await loadStorefront()).categories.map((c) => c.slug);
    expect(await shown()).not.toContain("rice-bowls");
    const bowl = await add({ name: "Chicken Bowl", category: "rice-bowls", pricing: single(60_000) });
    await edit(bowl.data.id, { active: true });
    expect((await shown()).at(-1)).toBe("rice-bowls");

    // Archiving takes its items along and leaves them as they are.
    expect((await category("rice-bowls", { archived: true })).status).toBe(200);
    expect(await product(bowl.data.id)).toBeUndefined();
    expect((await add({ name: "Beef Bowl", category: "rice-bowls", pricing: single(60_000) })).error.code).toBe("ARCHIVED");
    await category("rice-bowls", { archived: false });
    expect(await product(bowl.data.id)).toBeUndefined();
    await category("rice-bowls", { active: true });
    expect(await product(bowl.data.id)).toBeDefined();

    // Moving it keeps its id and price.
    expect((await edit(bowl.data.id, { category: "burgers" })).data).toMatchObject({ id: bowl.data.id, category: "burgers", price: 60_000 });
    expect(await shown()).not.toContain("rice-bowls");
  });
});

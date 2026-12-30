import { beforeAll, describe, expect, it } from "vitest";
import { menuCategories, menuProducts } from "../prisma/menu";
import { seed } from "../prisma/seed";
import { GET as getCategories } from "@/app/api/v1/categories/route";
import { GET as getDeals } from "@/app/api/v1/deals/route";
import { GET as getProducts } from "@/app/api/v1/products/route";
import { GET as getProduct } from "@/app/api/v1/products/[id]/route";
import { GET as getAvailability } from "@/app/api/v1/products/[id]/availability/route";
import { GET as getVariants } from "@/app/api/v1/products/[id]/variants/route";
import { db } from "@/server/db";
import { params, read, request, resetDatabase } from "./helpers";

const products = async (query = "") => read(await getProducts(request(`/api/v1/products${query}`), {}));
const ids = (data: { id: string }[]) => data.map((p) => p.id);

beforeAll(resetDatabase);

describe("menu", () => {
  it("serves every approved product with its printed price, in paisa", async () => {
    const { data } = await products();
    expect(ids(data)).toEqual(menuProducts.map((p) => p.slug));
    for (const [i, p] of menuProducts.entries()) {
      expect(data[i].name).toBe(p.name);
      if (p.variants.length === 0) expect(data[i].basePrice).toBe((p.price ?? NaN) * 100);
      expect(data[i].variants.map((v: { price: number }) => v.price)).toEqual(
        p.variants.map((v) => v.price * 100),
      );
    }
  });

  it("lists categories in menu order with counts", async () => {
    const { data } = await read(await getCategories(request("/api/v1/categories"), {}));
    expect(data.map((c: { slug: string }) => c.slug)).toEqual(menuCategories.map((c) => c.slug));
    expect(data.reduce((n: number, c: { productCount: number }) => n + c.productCount, 0)).toBe(45);
  });

  it("filters by category and searches", async () => {
    const pizzas = await products("?category=classic-pizzas");
    expect(pizzas.data.every((p: { category: string }) => p.category === "classic-pizzas")).toBe(true);
    expect(ids((await products("?q=strawberry%20shake")).data)).not.toContain("strawberry-chiller");
    expect(ids((await products("?q=fries&category=starters")).data)).toContain("plain-fries");
    expect((await products("?category=sushi")).status).toBe(404);
    expect((await products("?category=Bad%20Slug!")).status).toBe(422);
  });

  it("returns one product, its variants and its availability", async () => {
    const context = params({ id: "broast" });
    const one = await read(await getProduct(request("/api/v1/products/broast"), context));
    expect(one.data.variants).toHaveLength(3);
    const variants = await read(await getVariants(request("/"), context));
    expect(variants.data).toMatchObject({ label: "Portion", variants: [{ id: "quarter", price: 64_900 }, {}, {}] });
    const availability = await read(await getAvailability(request("/"), context));
    expect(availability.data.available).toBe(true);
    expect((await getProduct(request("/"), params({ id: "nope" }))).status).toBe(404);
  });

  it("has no deals, because none are approved", async () => {
    expect((await read(await getDeals(request("/api/v1/deals"), {}))).data).toEqual([]);
  });

  it("can be seeded again without duplicates and without undoing later edits", async () => {
    const plainFries = { where: { slug: "plain-fries" } };
    await db().product.update({ ...plainFries, data: { priceMinor: 21_000 } });
    await seed();
    expect(await db().product.count()).toBe(45);
    expect(await db().productVariant.count()).toBe(48);
    expect((await db().product.findUniqueOrThrow(plainFries)).priceMinor).toBe(21_000);
    await seed({ resetMenu: true });
    expect((await db().product.findUniqueOrThrow(plainFries)).priceMinor).toBe(19_900);
  });
});

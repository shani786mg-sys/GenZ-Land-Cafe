import "server-only";
import { cache } from "react";
import type { Prisma } from "@/generated/prisma/client";
import { createCatalog } from "@/lib/catalog";
import type { Product, ProductType, StorefrontData } from "@/lib/types";
import { db, type Tx } from "@/server/db";
import { loadOrdering } from "@/server/ordering";

export const productInclude = {
  category: true,
  images: { orderBy: { displayOrder: "asc" }, take: 1 },
  variants: { orderBy: { displayOrder: "asc" } },
  addOns: { orderBy: { displayOrder: "asc" }, include: { addOn: true } },
  components: { include: { component: { include: { variants: true } } } },
} satisfies Prisma.ProductInclude;

export type ProductRow = Prisma.ProductGetPayload<{ include: typeof productInclude }>;

export const orderable = (row: ProductRow): boolean =>
  row.available &&
  row.category.active &&
  (row.variants.length > 0 ? row.variants.some((v) => v.available) : row.priceMinor !== null) &&
  // A combo is only as available as what goes into it.
  row.components.every(({ component: c }) => c.available && c.active);

export function toProduct(row: ProductRow): Product {
  const variants = row.variants.map((v) => ({
    id: v.code,
    name: v.name,
    ...(v.detail && { detail: v.detail }),
    price: v.priceMinor,
    available: v.available,
  }));
  const offered = variants.filter((v) => v.available);
  const photo = row.images[0];
  return {
    id: row.slug,
    name: row.name,
    category: row.category.slug,
    categoryLabel: row.category.itemLabel,
    type: row.type.toLowerCase() as ProductType,
    description: row.description,
    serving: row.serving,
    image: photo ? { src: photo.url, alt: photo.alt } : null,
    basePrice:
      variants.length > 0
        ? Math.min(...(offered.length > 0 ? offered : variants).map((v) => v.price))
        : (row.priceMinor ?? 0),
    variantLabel: row.variantLabel,
    variants,
    addOns: row.addOns
      .filter((a) => a.addOn.available)
      .map(({ addOn }) => ({ id: addOn.code, name: addOn.name, price: addOn.priceMinor })),
    includes: row.components.map(({ component, quantity }) => ({
      productId: component.slug,
      name: component.name,
      quantity,
    })),
    available: orderable(row),
    featured: row.featured,
  };
}

/** The whole menu as customers see it. */
export async function loadStorefront(tx: Tx = db(), now = new Date()): Promise<StorefrontData> {
  const [categories, rows, deals, ordering] = await Promise.all([
    tx.category.findMany({ where: { active: true }, orderBy: { displayOrder: "asc" } }),
    tx.product.findMany({
      where: { active: true, category: { active: true } },
      orderBy: [{ category: { displayOrder: "asc" } }, { displayOrder: "asc" }],
      include: productInclude,
    }),
    tx.deal.findMany({
      where: {
        approvedAt: { not: null, lte: now },
        AND: [
          { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
          { OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
        ],
      },
      include: { product: true },
      orderBy: { createdAt: "asc" },
    }),
    loadOrdering(tx),
  ]);
  return {
    categories: categories.map((c) => ({
      slug: c.slug,
      name: c.name,
      itemLabel: c.itemLabel,
      image: c.imageUrl,
      imageAlt: c.imageAlt,
      displayOrder: c.displayOrder,
    })),
    products: rows.map(toProduct),
    deals: deals.map((d) => ({ id: d.slug, title: d.title, productId: d.product.slug })),
    ordering: ordering.info,
  };
}

/** One load per page render, however many components ask. */
export const getStorefront = cache(() => loadStorefront());
export const getCatalog = cache(async () => createCatalog(await getStorefront()));

import "server-only";
import { cache } from "react";
import type { Prisma } from "@/generated/prisma/client";
import { createCatalog } from "@/lib/catalog";
import type { Deal, Product, ProductType, StorefrontData } from "@/lib/types";
import { db, type Tx } from "@/server/db";
import { loadOrdering } from "@/server/ordering";

export const productInclude = {
  category: true,
  images: { orderBy: { displayOrder: "asc" }, take: 1 },
  variants: { where: { active: true }, orderBy: { displayOrder: "asc" } },
  addOns: { orderBy: { displayOrder: "asc" }, include: { addOn: true } },
  components: {
    orderBy: { id: "asc" },
    include: { variant: true, component: { include: { category: true, variants: { where: { active: true } } } } },
  },
} satisfies Prisma.ProductInclude;

export type ProductRow = Prisma.ProductGetPayload<{ include: typeof productInclude }>;
type Part = ProductRow["components"][number];

/** Whether a combo's part can be made, in the size the combo promises */
export const partAvailable = ({ component: c, variant }: Part): boolean =>
  c.active &&
  c.available &&
  c.category?.active === true &&
  (variant ? variant.active && variant.available : c.variants.length === 0 && c.priceMinor !== null);

export const partName = ({ component, variant }: Part): string =>
  variant ? `${component.name} (${variant.name})` : component.name;

/** What the parts cost one by one today */
export const partsPrice = (parts: Part[]): number =>
  parts.reduce((sum, p) => sum + (p.variant?.priceMinor ?? p.component.priceMinor ?? 0) * p.quantity, 0);

export const orderable = (row: ProductRow): boolean =>
  row.available &&
  // A combo has no category: its deal decides when it is sold.
  (row.category === null || row.category.active) &&
  (row.variants.length > 0 ? row.variants.some((v) => v.available) : row.priceMinor !== null) &&
  // A combo is only as available as what goes into it.
  row.components.every(partAvailable);

/** Deals running at this moment */
export const liveDeal = (now: Date) =>
  ({
    active: true,
    archivedAt: null,
    AND: [
      { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
      { OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
    ],
  }) satisfies Prisma.DealWhereInput;

/** Everything customers can order from now: the menu, and combos while their deal runs. */
export const onSale = (now: Date) =>
  ({
    active: true,
    OR: [{ category: { active: true } }, { type: "COMBO", categoryId: null, deals: { some: liveDeal(now) } }],
  }) satisfies Prisma.ProductWhereInput;

export const dealInclude = {
  products: { include: { product: { include: { category: true } } } },
  product: { include: productInclude },
} satisfies Prisma.DealInclude;
type DealRow = Prisma.DealGetPayload<{ include: typeof dealInclude }>;

export const toDeal = (row: DealRow): Deal => ({
  id: row.slug,
  kind: row.discountType === "PERCENT" ? "percent" : row.discountType === "FIXED" ? "fixed" : "combo",
  title: row.title,
  description: row.description,
  image: row.imageUrl ?? row.product?.images[0]?.url ?? null,
  productId: row.product?.slug ?? null,
  regularPrice: row.product ? partsPrice(row.product.components) : null,
  value: row.value,
  productIds:
    row.wholeMenu || row.product
      ? null
      : row.products.filter(({ product: p }) => p.active && p.category?.active).map((p) => p.product.slug),
  minSubtotal: row.minSubtotalMinor,
  maxDiscount: row.maxDiscountMinor,
  endsAt: row.endsAt?.toISOString() ?? null,
});

/** The deals to show and charge by. A discount whose products are all off the menu is no offer. */
export async function loadDeals(tx: Tx, now: Date): Promise<Deal[]> {
  const rows = await tx.deal.findMany({ where: liveDeal(now), include: dealInclude, orderBy: { createdAt: "asc" } });
  return rows.map(toDeal).filter((d) => d.productIds === null || d.productIds.length > 0);
}

/** Promo codes that can be used at this moment, apart from limits per customer and used-up codes */
export const liveCode = (now: Date) => liveDeal(now) satisfies Prisma.PromoCodeWhereInput;

/** The next moment a deal starts or ends by itself */
async function nextChange(tx: Tx, now: Date): Promise<string | null> {
  const on = { active: true, archivedAt: null };
  const [starts, ends] = await Promise.all([
    tx.deal.aggregate({ where: { ...on, startsAt: { gt: now } }, _min: { startsAt: true } }),
    tx.deal.aggregate({ where: { ...on, endsAt: { gt: now } }, _min: { endsAt: true } }),
  ]);
  const times = [starts._min.startsAt, ends._min.endsAt].flatMap((d) => (d ? [d.getTime()] : []));
  return times.length > 0 ? new Date(Math.min(...times)).toISOString() : null;
}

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
    category: row.category?.slug ?? "deals",
    categoryLabel: row.category?.itemLabel ?? "Combo",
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
    includes: row.components.map((part) => ({
      productId: part.component.slug,
      name: partName(part),
      quantity: part.quantity,
    })),
    available: orderable(row),
    featured: row.featured,
  };
}

/** The whole menu as customers see it. */
export async function loadStorefront(tx: Tx = db(), now = new Date()): Promise<StorefrontData> {
  const [categories, rows, deals, codes, changesAt, ordering] = await Promise.all([
    // A category with nothing in it would only lead customers to an empty page.
    tx.category.findMany({
      where: { active: true, products: { some: { active: true } } },
      orderBy: { displayOrder: "asc" },
    }),
    tx.product.findMany({
      where: onSale(now),
      orderBy: [{ category: { displayOrder: "asc" } }, { displayOrder: "asc" }],
      include: productInclude,
    }),
    loadDeals(tx, now),
    tx.promoCode.findMany({ where: liveCode(now), select: { usageLimit: true, usedCount: true } }),
    nextChange(tx, now),
    loadOrdering(tx),
  ]);
  return {
    categories: categories.map((c) => ({
      slug: c.slug,
      name: c.name,
      itemLabel: c.itemLabel,
      // The database refuses to show a category without one.
      image: c.imageUrl ?? "",
      imageAlt: c.imageAlt,
      displayOrder: c.displayOrder,
    })),
    products: rows.map(toProduct),
    deals,
    acceptsCodes: codes.some((c) => c.usageLimit === null || c.usedCount < c.usageLimit),
    changesAt,
    ordering: ordering.info,
  };
}

/** One load per page render, however many components ask. */
export const getStorefront = cache(() => loadStorefront());
export const getCatalog = cache(async () => createCatalog(await getStorefront()));

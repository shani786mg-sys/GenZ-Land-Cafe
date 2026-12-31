import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import type { AdminDeal, AdminOffers, AdminPromoCode, OfferStatus } from "@/lib/admin/types";
import { formatPrice } from "@/lib/pricing";
import { freeSlug, slugify } from "@/lib/slug";
import type { Admin } from "@/server/authorize";
import { db, type Tx } from "@/server/db";
import { ApiError, notFound } from "@/server/http";
import { savePhoto, type Photo } from "@/server/media";
import { dealInclude, partAvailable, partName, partsPrice, toDeal } from "@/server/menu";
import { changes, lockMenu, log } from "@/server/menu-admin";
import type {
  CodeDetails,
  ComboDetails,
  DealChange,
  DealDetails,
  DiscountDetails,
  PromoCodeChange,
} from "@/server/schemas";

type Listing = { active: boolean; archivedAt: Date | null; startsAt: Date | null; endsAt: Date | null };

const statusOf = (row: Listing, now: Date): OfferStatus =>
  row.archivedAt
    ? "archived"
    : !row.active
      ? "off"
      : row.endsAt && row.endsAt <= now
        ? "ended"
        : row.startsAt && row.startsAt > now
          ? "scheduled"
          : "live";

const codeInclude = { products: { include: { product: { select: { slug: true } } } } } satisfies Prisma.PromoCodeInclude;
type DealRow = Prisma.DealGetPayload<{ include: typeof dealInclude }>;
type CodeRow = Prisma.PromoCodeGetPayload<{ include: typeof codeInclude }>;

function problemWith(row: DealRow): string | null {
  if (row.product) {
    const { components, priceMinor } = row.product;
    const missing = components.filter((p) => !partAvailable(p)).map(partName);
    if (missing.length > 0) return `Not available now: ${missing.join(", ")}.`;
    if (partsPrice(components) <= (priceMinor ?? 0)) return "Its items now cost the same or less bought one by one.";
    return null;
  }
  if (row.wholeMenu) return null;
  const listed = row.products.filter(({ product: p }) => p.active && p.category?.active);
  if (listed.length === 0) return "None of its products are on the website.";
  return listed.every(({ product: p }) => !p.available) ? "All its products are sold out." : null;
}

const toAdminDeal = (row: DealRow, now: Date): AdminDeal => ({
  ...toDeal(row),
  status: statusOf(row, now),
  active: row.active,
  // Everything that was chosen, including what customers can't see at the moment
  productIds: row.wholeMenu || row.product ? null : row.products.map((p) => p.product.slug),
  price: row.product?.priceMinor ?? null,
  items: (row.product?.components ?? []).map((p) => ({
    productId: p.component.slug,
    variantId: p.variant?.code ?? null,
    name: partName(p),
    quantity: p.quantity,
    price: p.variant?.priceMinor ?? p.component.priceMinor ?? 0,
  })),
  startsAt: row.startsAt?.toISOString() ?? null,
  problem: problemWith(row),
});

const toAdminCode = (row: CodeRow, now: Date): AdminPromoCode => {
  const status = statusOf(row, now);
  return {
    id: row.id,
    code: row.code,
    kind: row.type === "PERCENT" ? "percent" : "fixed",
    value: row.value,
    status: status === "live" && row.usageLimit !== null && row.usedCount >= row.usageLimit ? "used-up" : status,
    active: row.active,
    productIds: row.wholeMenu ? null : row.products.map((p) => p.product.slug),
    minSubtotal: row.minSubtotalMinor,
    maxDiscount: row.maxDiscountMinor,
    usageLimit: row.usageLimit,
    usedCount: row.usedCount,
    perCustomerLimit: row.perCustomerLimit,
    startsAt: row.startsAt?.toISOString() ?? null,
    endsAt: row.endsAt?.toISOString() ?? null,
  };
};

export async function getAdminOffers(now = new Date()): Promise<AdminOffers> {
  const [deals, codes] = await Promise.all([
    db().deal.findMany({ include: dealInclude, orderBy: { createdAt: "desc" } }),
    db().promoCode.findMany({ include: codeInclude, orderBy: { createdAt: "desc" } }),
  ]);
  return { deals: deals.map((d) => toAdminDeal(d, now)), codes: codes.map((c) => toAdminCode(c, now)) };
}

async function getAdminDeal(slug: string): Promise<AdminDeal> {
  const row = await db().deal.findUnique({ where: { slug }, include: dealInclude });
  if (!row) throw notFound("That deal");
  return toAdminDeal(row, new Date());
}

async function getAdminCode(id: string): Promise<AdminPromoCode> {
  const row = await db().promoCode.findUnique({ where: { id }, include: codeInclude });
  if (!row) throw notFound("That promo code");
  return toAdminCode(row, new Date());
}

// ---------- Checks ----------

/** Archived offers come back switched off. An ended one needs new dates before it can run. */
function listing(row: Listing, change: { active?: boolean; archived?: boolean }, endsAt: Date | null) {
  if (row.archivedAt && change.archived !== false)
    throw new ApiError(409, "ARCHIVED", "This is archived. Restore it first.");
  if (change.archived) return { active: false, archivedAt: new Date() };
  const active = change.active ?? row.active;
  if (active && change.active && endsAt && endsAt <= new Date())
    throw new ApiError(422, "ENDED", "Its end date has passed. Choose a later one first.");
  return { active, archivedAt: null };
}

async function findProducts(tx: Tx, slugs: string[]) {
  const rows = await tx.product.findMany({
    where: { slug: { in: slugs }, archivedAt: null, categoryId: { not: null } },
    include: { variants: { where: { active: true } } },
  });
  if (rows.length !== new Set(slugs).size)
    throw new ApiError(409, "MENU_CHANGED", "One of the products isn't on the menu any more. Reload and choose again.");
  return rows;
}

/** Links each part to a real item and size, and makes sure the combo really saves money. */
async function comboParts(tx: Tx, { items, price }: ComboDetails) {
  const products = await findProducts(tx, items.map((i) => i.productId));
  let separately = 0;
  const parts = items.map((item) => {
    const product = products.find((p) => p.slug === item.productId)!;
    const variant = product.variants.find((v) => v.code === item.variantId);
    if (product.variants.length > 0 && !variant)
      throw new ApiError(422, "VARIANT_REQUIRED", `Choose which ${product.variantLabel?.toLowerCase() ?? "option"} of ${product.name} the combo has.`);
    if (product.variants.length === 0 && item.variantId)
      throw new ApiError(409, "MENU_CHANGED", `${product.name} no longer comes in different options. Reload and try again.`);
    separately += (variant?.priceMinor ?? product.priceMinor ?? 0) * item.quantity;
    return { componentId: product.id, variantId: variant?.id ?? null, quantity: item.quantity };
  });
  if (price >= separately)
    throw new ApiError(422, "NOT_A_DEAL", `These items cost ${formatPrice(separately)} bought one by one. A combo has to cost less.`);
  return parts;
}

/** An amount off each item must leave something to pay on the cheapest one. */
async function discountProducts(tx: Tx, d: Pick<DiscountDetails, "kind" | "value" | "productIds">, perItem: boolean) {
  if (d.productIds === null) return [];
  const products = await findProducts(tx, d.productIds);
  if (d.kind === "fixed" && perItem) {
    for (const p of products) {
      const lowest = p.variants.length > 0 ? Math.min(...p.variants.map((v) => v.priceMinor)) : (p.priceMinor ?? 0);
      if (d.value >= lowest)
        throw new ApiError(422, "TOO_MUCH_OFF", `${p.name} costs from ${formatPrice(lowest)}, so ${formatPrice(d.value)} off would make it free.`);
    }
  }
  return products.map((p) => ({ productId: p.id }));
}

const discountData = (d: Pick<DiscountDetails, "productIds" | "minSubtotal" | "maxDiscount" | "startsAt" | "endsAt">) => ({
  wholeMenu: d.productIds === null,
  minSubtotalMinor: d.minSubtotal,
  maxDiscountMinor: d.maxDiscount,
  startsAt: d.startsAt,
  endsAt: d.endsAt,
});

/** The terms as one flat record, so the activity log can show what changed. */
const terms = (o: AdminDeal | AdminPromoCode): Record<string, string | number | boolean | null> => ({
  ...("title" in o && {
    title: o.title,
    description: o.description,
    price: o.price,
    items: o.items.map((i) => `${i.quantity} × ${i.name}`).join(", "),
  }),
  ...("code" in o && { usageLimit: o.usageLimit, perCustomerLimit: o.perCustomerLimit }),
  value: o.value,
  products: o.productIds ? [...o.productIds].sort().join(", ") : null,
  minSubtotal: o.minSubtotal,
  maxDiscount: o.maxDiscount,
  startsAt: o.startsAt,
  endsAt: o.endsAt,
  active: o.active,
  archived: o.status === "archived",
});

function difference(before: AdminDeal | AdminPromoCode, after: AdminDeal | AdminPromoCode) {
  const { from, to, note } = changes();
  const next = terms(after);
  for (const [key, value] of Object.entries(terms(before))) note(key, value, next[key]);
  return { from, to };
}

// ---------- Deals ----------

async function checkTitle(tx: Tx, title: string, except?: string) {
  const others = await tx.deal.findMany({ where: { archivedAt: null, id: { not: except } }, select: { title: true } });
  if (others.some((o) => o.title.toLowerCase() === title.toLowerCase()))
    throw new ApiError(409, "NAME_TAKEN", `There is already a deal called “${title}”.`);
}

/** Starts switched off, so it can be checked and given a photo first. */
export async function createDeal(admin: Admin, d: DealDetails): Promise<AdminDeal> {
  const slug = await db().$transaction(async (tx) => {
    await lockMenu(tx);
    await checkTitle(tx, d.title);
    // A combo is a product as well, so its id must be free in both places.
    const used = await Promise.all([
      tx.deal.findMany({ select: { slug: true } }),
      tx.product.findMany({ select: { slug: true } }),
    ]);
    const slug = freeSlug(slugify(d.title) || "deal", new Set(used.flat().map((r) => r.slug)));
    const text = { slug, title: d.title, description: d.description || null };
    if (d.kind === "combo") {
      const parts = await comboParts(tx, d);
      await tx.deal.create({
        data: {
          ...text,
          startsAt: d.startsAt,
          endsAt: d.endsAt,
          product: {
            create: {
              slug,
              name: d.title,
              description: d.description || null,
              type: "COMBO",
              priceMinor: d.price,
              displayOrder: 0,
              components: { create: parts },
            },
          },
        },
      });
    } else {
      const products = await discountProducts(tx, d, true);
      await tx.deal.create({
        data: {
          ...text,
          ...discountData(d),
          discountType: d.kind === "percent" ? "PERCENT" : "FIXED",
          value: d.value,
          products: { create: products },
        },
      });
    }
    const made = await tx.deal.findUniqueOrThrow({ where: { slug }, include: dealInclude });
    await log(tx, admin, "deal.created", "deal", slug, { to: { kind: d.kind, ...terms(toAdminDeal(made, new Date())) } });
    return slug;
  });
  return getAdminDeal(slug);
}

/** Orders keep their own copy of prices and discounts, so nothing here reaches past orders. */
export async function changeDeal(admin: Admin, slug: string, change: DealChange): Promise<AdminDeal> {
  await db().$transaction(async (tx) => {
    await lockMenu(tx);
    const row = await tx.deal.findUnique({ where: { slug }, include: dealInclude });
    if (!row) throw notFound("That deal");
    const before = toAdminDeal(row, new Date());
    const d = change.details;
    if (d && (d.kind === "combo") !== (before.kind === "combo"))
      throw new ApiError(422, "KIND_FIXED", "A combo can't become a discount, or the other way round. Make a new deal.");
    const { active, archivedAt } = listing(row, change, d ? d.endsAt : row.endsAt);
    if (!archivedAt && (row.archivedAt || (d && d.title !== row.title))) await checkTitle(tx, d?.title ?? row.title, row.id);

    if (d?.kind === "combo" && row.productId) {
      const parts = await comboParts(tx, d);
      await tx.comboItem.deleteMany({ where: { comboId: row.productId } });
      await tx.product.update({
        where: { id: row.productId },
        data: { name: d.title, description: d.description || null, priceMinor: d.price, components: { create: parts } },
      });
      await tx.productImage.updateMany({ where: { productId: row.productId, alt: row.title }, data: { alt: d.title } });
    } else if (d && d.kind !== "combo") {
      const products = await discountProducts(tx, d, true);
      await tx.dealProduct.deleteMany({ where: { dealId: row.id } });
      await tx.deal.update({
        where: { id: row.id },
        data: {
          ...discountData(d),
          discountType: d.kind === "percent" ? "PERCENT" : "FIXED",
          value: d.value,
          products: { create: products },
        },
      });
    }
    await tx.deal.update({
      where: { id: row.id },
      data: {
        active,
        archivedAt,
        ...(d && { title: d.title, description: d.description || null, startsAt: d.startsAt, endsAt: d.endsAt }),
      },
    });
    const after = await tx.deal.findUniqueOrThrow({ where: { slug }, include: dealInclude });
    const changed = difference(before, toAdminDeal(after, new Date()));
    if (Object.keys(changed.to).length > 0) await log(tx, admin, "deal.changed", "deal", slug, changed);
  });
  return getAdminDeal(slug);
}

export async function setDealPhoto(admin: Admin, slug: string, photo: Photo | null): Promise<AdminDeal> {
  await db().$transaction(async (tx) => {
    const row = await tx.deal.findUnique({ where: { slug } });
    if (!row) throw notFound("That deal");
    if (row.archivedAt) throw new ApiError(409, "ARCHIVED", "This is archived. Restore it first.");
    const { productId } = row;
    if (productId) await tx.productImage.deleteMany({ where: { productId } });
    const url = photo && (await savePhoto(tx, admin, photo));
    if (!productId) await tx.deal.update({ where: { id: row.id }, data: { imageUrl: url } });
    else if (url) await tx.productImage.create({ data: { productId, url, alt: row.title } });
    await log(tx, admin, photo ? "deal.photo" : "deal.photo_removed", "deal", slug);
  });
  return getAdminDeal(slug);
}

// ---------- Promo codes ----------

const codeData = (d: CodeDetails) => ({
  ...discountData(d),
  type: d.kind === "percent" ? ("PERCENT" as const) : ("FIXED" as const),
  value: d.value,
  usageLimit: d.usageLimit,
  perCustomerLimit: d.perCustomerLimit,
});

/** Starts switched off. */
export async function createPromoCode(admin: Admin, code: string, d: CodeDetails): Promise<AdminPromoCode> {
  const id = await db().$transaction(async (tx) => {
    await lockMenu(tx);
    // Archived ones count too: an old code must not come back meaning something else.
    if (await tx.promoCode.findUnique({ where: { code } }))
      throw new ApiError(409, "CODE_TAKEN", `${code} already exists. Look under Archived if you can't see it.`);
    const products = await discountProducts(tx, d, false);
    const row = await tx.promoCode.create({
      data: { code, ...codeData(d), products: { create: products } },
      include: codeInclude,
    });
    await log(tx, admin, "promo.created", "promo_code", code, { to: { kind: d.kind, ...terms(toAdminCode(row, new Date())) } });
    return row.id;
  });
  return getAdminCode(id);
}

/** The code itself never changes. Customers may already have it. */
export async function changePromoCode(admin: Admin, id: string, change: PromoCodeChange): Promise<AdminPromoCode> {
  await db().$transaction(async (tx) => {
    await lockMenu(tx);
    // Locked, so an order can't use it up while the limit is being lowered.
    await tx.$executeRaw`SELECT 1 FROM promo_codes WHERE id = ${id}::uuid FOR UPDATE`;
    const row = await tx.promoCode.findUnique({ where: { id }, include: codeInclude });
    if (!row) throw notFound("That promo code");
    const d = change.details;
    const { active, archivedAt } = listing(row, change, d ? d.endsAt : row.endsAt);
    if (d?.usageLimit != null && d.usageLimit < row.usedCount)
      throw new ApiError(422, "LIMIT_TOO_LOW", `It has already been used ${row.usedCount} times. Use that number or more.`);
    if (d) {
      const products = await discountProducts(tx, d, false);
      await tx.promoCodeProduct.deleteMany({ where: { promoCodeId: id } });
      await tx.promoCode.update({ where: { id }, data: { ...codeData(d), products: { create: products } } });
    }
    const after = await tx.promoCode.update({ where: { id }, data: { active, archivedAt }, include: codeInclude });
    const changed = difference(toAdminCode(row, new Date()), toAdminCode(after, new Date()));
    if (Object.keys(changed.to).length > 0) await log(tx, admin, "promo.changed", "promo_code", row.code, changed);
  });
  return getAdminCode(id);
}

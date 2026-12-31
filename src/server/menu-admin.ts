import "server-only";
import type { Prisma, ProductVariant } from "@/generated/prisma/client";
import type { AdminCategory, AdminMenu, AdminProduct, MenuStatus } from "@/lib/admin/types";
import { freeSlug, slugify } from "@/lib/slug";
import type { ProductType } from "@/lib/types";
import type { Admin } from "@/server/authorize";
import { db, type Tx } from "@/server/db";
import { ApiError, notFound } from "@/server/http";
import { savePhoto, type Photo } from "@/server/media";
import { orderable, productInclude, type ProductRow } from "@/server/menu";
import type { CategoryChange, NewCategory, NewProduct, Pricing, ProductChange } from "@/server/schemas";

const statusOf = (row: { active: boolean; archivedAt: Date | null }): MenuStatus =>
  row.archivedAt ? "archived" : row.active ? "published" : "hidden";

/** Combos are products too, but they are managed with the deals. */
const onMenu = { categoryId: { not: null } } as const;

const toAdminProduct = (row: ProductRow): AdminProduct => ({
  id: row.slug,
  name: row.name,
  status: statusOf(row),
  category: row.category?.slug ?? "",
  categoryName: row.category?.name ?? "",
  type: row.type.toLowerCase() as ProductType,
  description: row.description,
  serving: row.serving,
  price: row.variants.length > 0 ? null : row.priceMinor,
  variantLabel: row.variantLabel,
  variants: row.variants.map((v) => ({
    id: v.code,
    name: v.name,
    detail: v.detail,
    price: v.priceMinor,
    available: v.available,
  })),
  available: row.available,
  orderable: orderable(row),
  featured: row.featured,
  image: row.images[0]?.url ?? null,
});

const countItems = { _count: { select: { products: { where: { archivedAt: null } } } } } as const;

const toAdminCategory = (
  c: Prisma.CategoryGetPayload<{ include: typeof countItems }>,
): AdminCategory => ({
  slug: c.slug,
  name: c.name,
  itemLabel: c.itemLabel,
  image: c.imageUrl,
  status: statusOf(c),
  products: c._count.products,
});

/** `everything` adds what is hidden or archived, for people who can edit the menu. */
export async function getAdminMenu({ everything = true } = {}): Promise<AdminMenu> {
  const [categories, products] = await Promise.all([
    db().category.findMany({
      where: everything ? {} : { archivedAt: null },
      orderBy: [{ displayOrder: "asc" }, { slug: "asc" }],
      include: countItems,
    }),
    db().product.findMany({
      where: everything ? onMenu : { active: true, category: { archivedAt: null } },
      orderBy: [{ category: { displayOrder: "asc" } }, { displayOrder: "asc" }, { slug: "asc" }],
      include: productInclude,
    }),
  ]);
  return { categories: categories.map(toAdminCategory), products: products.map(toAdminProduct) };
}

export async function getAdminProduct(slug: string): Promise<AdminProduct> {
  const row = await db().product.findUnique({ where: { slug, ...onMenu }, include: productInclude });
  if (!row) throw notFound("That product");
  return toAdminProduct(row);
}

export async function getAdminCategory(slug: string): Promise<AdminCategory> {
  const row = await db().category.findUnique({ where: { slug }, include: countItems });
  if (!row) throw notFound("That category");
  return toAdminCategory(row);
}

// ---------- Shared by every change ----------

/** Menu edits run one at a time, so ids, names and positions can't collide. */
export const lockMenu = (tx: Tx) => tx.$executeRaw`SELECT pg_advisory_xact_lock(724001)`;

export const log = (
  tx: Tx,
  admin: Admin,
  action: string,
  entityType: "product" | "category" | "deal" | "promo_code",
  entityId: string,
  metadata: Prisma.InputJsonObject = {},
) => tx.activityLog.create({ data: { adminUserId: admin.id, action, entityType, entityId, metadata } });

export type Value = string | number | boolean | null;
/** Collects what really changed, with the old and the new value. */
export function changes() {
  const from: Record<string, Value> = {};
  const to: Record<string, Value> = {};
  return {
    from,
    to,
    note(key: string, before: Value, after: Value | undefined) {
      if (after === undefined || before === after) return;
      from[key] = before;
      to[key] = after;
    },
  };
}
type Note = ReturnType<typeof changes>["note"];

const archivedError = () => new ApiError(409, "ARCHIVED", "This is archived. Restore it first.");
const nameTaken = (name: string, where: string) =>
  new ApiError(409, "NAME_TAKEN", `${where} already has “${name}”. Use a different name.`);

/** Archived things come back hidden, so nothing reappears on the website by surprise. */
function listing(row: { active: boolean; archivedAt: Date | null }, change: { active?: boolean; archived?: boolean }) {
  if (row.archivedAt && change.archived !== false) throw archivedError();
  if (change.archived) return { active: false, archivedAt: new Date() };
  return { active: change.active ?? row.active, archivedAt: null };
}

async function usableCategory(tx: Tx, slug: string) {
  const category = await tx.category.findUnique({ where: { slug } });
  if (!category) throw notFound("That category");
  if (category.archivedAt) throw new ApiError(409, "ARCHIVED", `${category.name} is archived. Choose another category.`);
  return category;
}

const sameName = (rows: { name: string }[], name: string) =>
  rows.some((r) => r.name.toLowerCase() === name.toLowerCase());

async function checkProductName(tx: Tx, name: string, category: { id: string; name: string }, except?: string) {
  const others = await tx.product.findMany({
    where: { categoryId: category.id, archivedAt: null, id: { not: except } },
    select: { name: true },
  });
  if (sameName(others, name)) throw nameTaken(name, category.name);
}

async function checkCategoryName(tx: Tx, name: string, except?: string) {
  const others = await tx.category.findMany({
    where: { archivedAt: null, id: { not: except } },
    select: { name: true },
  });
  if (sameName(others, name)) throw nameTaken(name, "The menu");
}

const lastProduct = async (tx: Tx, categoryId: string) =>
  ((await tx.product.aggregate({ where: { categoryId }, _max: { displayOrder: true } }))._max.displayOrder ?? 0) + 1;
const lastCategory = async (tx: Tx) =>
  ((await tx.category.aggregate({ _max: { displayOrder: true } }))._max.displayOrder ?? 0) + 1;

const sameItems = (known: string[], sent: string[]) =>
  known.length === sent.length && new Set(sent).size === sent.length && known.every((k) => sent.includes(k));

// ---------- Products ----------

/**
 * Replaces a product's price or its whole option list. An option left out is
 * switched off, never deleted, so past orders stay linked to it. Adding it again
 * under the same name brings that same option back.
 */
async function setPricing(
  tx: Tx,
  product: { id: string; type: string; priceMinor: number | null; variants: ProductVariant[] },
  pricing: Pricing,
  note: Note,
) {
  const current = product.variants
    .filter((v) => v.active)
    .sort((a, b) => a.displayOrder - b.displayOrder);
  // What a combo or an item with extras is doesn't depend on how it is priced.
  const type = (next: "FIXED" | "SIZE" | "QUANTITY") =>
    product.type === "COMBO" || product.type === "CUSTOMIZABLE" ? undefined : next;
  const label = (v: { name: string; detail?: string | null }) => [v.name, v.detail].filter(Boolean).join(" ");
  const codes: string[] = [];

  if (pricing.kind === "single") {
    note("price", current.length > 0 ? null : product.priceMinor, pricing.price);
  } else {
    const taken = new Set(pricing.options.flatMap((o) => o.id ?? []));
    if ([...taken].some((id) => !current.some((v) => v.code === id)))
      throw new ApiError(409, "MENU_CHANGED", "These options were changed by someone else. Reload and try again.");
    if (current.length === 0) note("price", product.priceMinor, null);
    for (const [i, o] of pricing.options.entries()) {
      const code = o.id ?? freeSlug(slugify(o.name) || "option", taken);
      taken.add(code);
      codes.push(code);
      const old = product.variants.find((v) => v.code === code);
      const data = { name: o.name, detail: o.detail || null, priceMinor: o.price, displayOrder: i + 1, active: true };
      note(`option:${code}`, old?.active ? label(old) : null, label(data));
      note(`price:${code}`, old?.active ? old.priceMinor : null, o.price);
      if (old)
        await tx.productVariant.update({
          where: { id: old.id },
          data: { ...data, ...(!old.active && { available: true }) },
        });
      else await tx.productVariant.create({ data: { productId: product.id, code, ...data } });
    }
  }
  for (const v of current.filter((c) => !codes.includes(c.code))) {
    note(`option:${v.code}`, label(v), null);
    note(`price:${v.code}`, v.priceMinor, null);
  }
  note("options", current.map((v) => v.code).join(", "), codes.join(", "));
  await tx.productVariant.updateMany({
    where: { productId: product.id, active: true, code: { notIn: codes } },
    data: { active: false },
  });
  return pricing.kind === "single"
    ? { priceMinor: pricing.price, variantLabel: null, type: type("FIXED") }
    : pricing.kind === "size"
      ? { priceMinor: null, variantLabel: "Size", type: type("SIZE") }
      : { priceMinor: null, variantLabel: "Portion", type: type("QUANTITY") };
}

/** Starts hidden, so it can be checked and given a photo before customers see it. */
export async function createProduct(admin: Admin, input: NewProduct) {
  const slug = await db().$transaction(async (tx) => {
    await lockMenu(tx);
    const category = await usableCategory(tx, input.category);
    await checkProductName(tx, input.name, category);
    // "order" is an address of the staff API.
    const taken = new Set(["order", ...(await tx.product.findMany({ select: { slug: true } })).map((p) => p.slug)]);
    const base = slugify(input.name) || slugify(category.itemLabel) || "item";
    // "Strawberry" the shake and "Strawberry" the chiller read better than "strawberry-2".
    const slug = freeSlug(taken.has(base) ? slugify(`${base} ${category.itemLabel}`) : base, taken);
    const row = await tx.product.create({
      data: {
        slug,
        name: input.name,
        type: "FIXED",
        description: input.description || null,
        serving: input.serving || null,
        featured: input.featured ?? false,
        active: false,
        displayOrder: await lastProduct(tx, category.id),
        categoryId: category.id,
      },
    });
    const { note, to } = changes();
    note("name", null, row.name);
    note("category", null, category.slug);
    await tx.product.update({
      where: { id: row.id },
      data: await setPricing(tx, { ...row, variants: [] }, input.pricing, note),
    });
    await log(tx, admin, "menu.product_created", "product", slug, { to });
    return slug;
  });
  return getAdminProduct(slug);
}

/**
 * Edits a product. Its id never changes, and orders keep their own copy of names
 * and prices, so nothing here reaches past orders. The activity log keeps both
 * the old and new values.
 */
export async function changeProduct(admin: Admin, slug: string, change: ProductChange) {
  await db().$transaction(async (tx) => {
    await lockMenu(tx);
    const row = await tx.product.findUnique({ where: { slug, ...onMenu }, include: { category: true, variants: true } });
    if (!row?.category) throw notFound("That product");
    const { active, archivedAt } = listing(row, change);
    const restored = row.archivedAt !== null && archivedAt === null;
    const moved = change.category !== undefined && change.category !== row.category.slug;
    const category = moved ? await usableCategory(tx, change.category!) : row.category;
    const name = change.name ?? row.name;
    if (!archivedAt && (restored || moved || name !== row.name)) await checkProductName(tx, name, category, row.id);

    const { from, to, note } = changes();
    note("status", statusOf(row), statusOf({ active, archivedAt }));
    note("name", row.name, change.name);
    note("category", row.category.slug, category.slug);
    note("description", row.description, change.description === undefined ? undefined : change.description || null);
    note("serving", row.serving, change.serving === undefined ? undefined : change.serving || null);
    note("featured", row.featured, change.featured);
    const pricing = change.pricing && (await setPricing(tx, row, change.pricing, note));
    if (Object.keys(to).length === 0) return;
    await tx.product.update({
      where: { id: row.id },
      data: {
        name,
        active,
        archivedAt,
        categoryId: category.id,
        description: change.description === undefined ? undefined : change.description || null,
        serving: change.serving === undefined ? undefined : change.serving || null,
        featured: change.featured,
        ...pricing,
        ...((moved || restored) && { displayOrder: await lastProduct(tx, category.id) }),
      },
    });
    // Our own photo text is the item's name. Text someone wrote by hand stays.
    if (name !== row.name)
      await tx.productImage.updateMany({ where: { productId: row.id, alt: row.name }, data: { alt: name } });
    await log(tx, admin, "menu.product", "product", slug, { from, to });
  });
  return getAdminProduct(slug);
}

export async function setAvailability(admin: Admin, slug: string, available: boolean, variantId?: string) {
  await db().$transaction(async (tx) => {
    const { count } = variantId
      ? await tx.productVariant.updateMany({
          where: { code: variantId, active: true, product: { slug, archivedAt: null, ...onMenu } },
          data: { available },
        })
      : await tx.product.updateMany({ where: { slug, archivedAt: null, ...onMenu }, data: { available } });
    if (count === 0) throw notFound(variantId ? "That option" : "That product");
    await log(tx, admin, "menu.availability", "product", slug, { available, ...(variantId && { variantId }) });
  });
  return getAdminProduct(slug);
}

export async function setProductPhoto(admin: Admin, slug: string, photo: Photo | null) {
  await db().$transaction(async (tx) => {
    const row = await tx.product.findUnique({ where: { slug, ...onMenu } });
    if (!row) throw notFound("That product");
    if (row.archivedAt) throw archivedError();
    await tx.productImage.deleteMany({ where: { productId: row.id } });
    if (photo) {
      const url = await savePhoto(tx, admin, photo);
      await tx.productImage.create({ data: { productId: row.id, url, alt: row.name } });
    }
    await log(tx, admin, photo ? "menu.photo" : "menu.photo_removed", "product", slug);
  });
  return getAdminProduct(slug);
}

/** Needs every item of the category exactly once, so a stale screen can't drop one. */
export async function orderProducts(admin: Admin, category: string, ids: string[]) {
  await db().$transaction(async (tx) => {
    await lockMenu(tx);
    const rows = await tx.product.findMany({
      where: { category: { slug: category }, archivedAt: null },
      select: { slug: true },
    });
    if (!sameItems(rows.map((r) => r.slug), ids))
      throw new ApiError(409, "MENU_CHANGED", "The items in this category changed. Reload and try again.");
    for (const [i, slug] of ids.entries())
      await tx.product.update({ where: { slug }, data: { displayOrder: i + 1 } });
    await log(tx, admin, "menu.product_order", "category", category, { ids });
  });
}

// ---------- Categories ----------

/** Starts hidden. It can be shown once it has a photo. */
export async function createCategory(admin: Admin, input: NewCategory) {
  const slug = await db().$transaction(async (tx) => {
    await lockMenu(tx);
    await checkCategoryName(tx, input.name);
    const taken = new Set(["order", ...(await tx.category.findMany({ select: { slug: true } })).map((c) => c.slug)]);
    const slug = freeSlug(slugify(input.name) || "category", taken);
    await tx.category.create({
      data: { slug, ...input, imageAlt: input.name, active: false, displayOrder: await lastCategory(tx) },
    });
    await log(tx, admin, "menu.category_created", "category", slug, { to: input });
    return slug;
  });
  return getAdminCategory(slug);
}

/** Hiding or archiving a category takes its items off the website and leaves them untouched. */
export async function changeCategory(admin: Admin, slug: string, change: CategoryChange) {
  await db().$transaction(async (tx) => {
    await lockMenu(tx);
    const row = await tx.category.findUnique({ where: { slug } });
    if (!row) throw notFound("That category");
    const { active, archivedAt } = listing(row, change);
    const restored = row.archivedAt !== null && archivedAt === null;
    const name = change.name ?? row.name;
    if (active && !row.imageUrl) throw new ApiError(422, "PHOTO_REQUIRED", "Add a photo before showing this category.");
    if (!archivedAt && (restored || name !== row.name)) await checkCategoryName(tx, name, row.id);

    const { from, to, note } = changes();
    note("status", statusOf(row), statusOf({ active, archivedAt }));
    note("name", row.name, change.name);
    note("itemLabel", row.itemLabel, change.itemLabel);
    if (Object.keys(to).length === 0) return;
    await tx.category.update({
      where: { id: row.id },
      data: {
        name,
        active,
        archivedAt,
        itemLabel: change.itemLabel,
        ...(name !== row.name && row.imageAlt === row.name && { imageAlt: name }),
        ...(restored && { displayOrder: await lastCategory(tx) }),
      },
    });
    await log(tx, admin, "menu.category", "category", slug, { from, to });
  });
}

export async function setCategoryPhoto(admin: Admin, slug: string, photo: Photo) {
  await db().$transaction(async (tx) => {
    const row = await tx.category.findUnique({ where: { slug } });
    if (!row) throw notFound("That category");
    if (row.archivedAt) throw archivedError();
    const imageUrl = await savePhoto(tx, admin, photo);
    await tx.category.update({ where: { slug }, data: { imageUrl, imageAlt: row.name } });
    await log(tx, admin, "menu.photo", "category", slug);
  });
}

/** Needs every category that isn't archived exactly once, so a stale screen can't drop one. */
export async function orderCategories(admin: Admin, slugs: string[]) {
  await db().$transaction(async (tx) => {
    await lockMenu(tx);
    const rows = await tx.category.findMany({ where: { archivedAt: null }, select: { slug: true } });
    if (!sameItems(rows.map((r) => r.slug), slugs))
      throw new ApiError(409, "MENU_CHANGED", "The categories changed. Reload and try again.");
    for (const [i, slug] of slugs.entries())
      await tx.category.update({ where: { slug }, data: { displayOrder: i + 1 } });
    await log(tx, admin, "menu.category_order", "category", "all", { slugs });
  });
}

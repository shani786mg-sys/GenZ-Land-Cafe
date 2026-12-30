import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import type { AdminMenu, AdminProduct } from "@/lib/admin/types";
import type { ProductType } from "@/lib/types";
import type { Admin } from "@/server/authorize";
import { db, type Tx } from "@/server/db";
import { ApiError, notFound } from "@/server/http";
import { savePhoto, type Photo } from "@/server/media";
import { orderable, productInclude, type ProductRow } from "@/server/menu";
import type { ProductChange } from "@/server/schemas";

const toAdminProduct = (row: ProductRow): AdminProduct => ({
  id: row.slug,
  name: row.name,
  category: row.category.slug,
  categoryName: row.category.name,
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

export async function getAdminMenu(): Promise<AdminMenu> {
  const [categories, products] = await Promise.all([
    db().category.findMany({
      orderBy: { displayOrder: "asc" },
      include: { _count: { select: { products: { where: { active: true } } } } },
    }),
    db().product.findMany({
      where: { active: true },
      orderBy: [{ category: { displayOrder: "asc" } }, { displayOrder: "asc" }],
      include: productInclude,
    }),
  ]);
  return {
    categories: categories.map((c) => ({
      slug: c.slug,
      name: c.name,
      itemLabel: c.itemLabel,
      image: c.imageUrl,
      active: c.active,
      products: c._count.products,
    })),
    products: products.map(toAdminProduct),
  };
}

export async function getAdminProduct(slug: string): Promise<AdminProduct> {
  const row = await db().product.findFirst({ where: { slug, active: true }, include: productInclude });
  if (!row) throw notFound("That product");
  return toAdminProduct(row);
}

const log = (
  tx: Tx,
  admin: Admin,
  action: string,
  entityType: "product" | "category",
  entityId: string,
  metadata: Prisma.InputJsonObject = {},
) => tx.activityLog.create({ data: { adminUserId: admin.id, action, entityType, entityId, metadata } });

/**
 * Edits a product. Orders keep their own copy of names and prices, so nothing
 * here reaches past orders. The activity log keeps both the old and new values.
 */
export async function changeProduct(admin: Admin, slug: string, change: ProductChange) {
  await db().$transaction(async (tx) => {
    const row = await tx.product.findFirst({ where: { slug, active: true }, include: { variants: true } });
    if (!row) throw notFound("That product");
    if (change.price !== undefined && row.variants.length > 0)
      throw new ApiError(422, "PRICED_BY_OPTION", "This item is priced by option. Change the option's price.");

    const from: Record<string, string | number | boolean | null> = {};
    const to: typeof from = {};
    const note = (key: string, before: (typeof from)[string], after: (typeof from)[string]) => {
      if (before === after) return;
      from[key] = before;
      to[key] = after;
    };
    if (change.name !== undefined) note("name", row.name, change.name);
    if (change.description !== undefined) note("description", row.description, change.description || null);
    if (change.featured !== undefined) note("featured", row.featured, change.featured);
    if (change.price !== undefined) note("price", row.priceMinor, change.price);
    for (const v of change.variants ?? []) {
      const existing = row.variants.find((x) => x.code === v.id);
      if (!existing) throw notFound("That option");
      note(`price:${v.id}`, existing.priceMinor, v.price);
      await tx.productVariant.update({ where: { id: existing.id }, data: { priceMinor: v.price } });
    }
    if (Object.keys(to).length === 0) return;
    await tx.product.update({
      where: { id: row.id },
      data: {
        name: change.name,
        description: change.description === undefined ? undefined : change.description || null,
        featured: change.featured,
        priceMinor: change.price,
      },
    });
    await log(tx, admin, "menu.product", "product", slug, { from, to });
  });
  return getAdminProduct(slug);
}

export async function setProductPhoto(admin: Admin, slug: string, photo: Photo | null) {
  await db().$transaction(async (tx) => {
    const row = await tx.product.findFirst({ where: { slug, active: true } });
    if (!row) throw notFound("That product");
    await tx.productImage.deleteMany({ where: { productId: row.id } });
    if (photo) {
      const url = await savePhoto(tx, admin, photo);
      await tx.productImage.create({ data: { productId: row.id, url, alt: row.name } });
    }
    await log(tx, admin, photo ? "menu.photo" : "menu.photo_removed", "product", slug);
  });
  return getAdminProduct(slug);
}

export async function changeCategory(
  admin: Admin,
  slug: string,
  change: { name?: string; itemLabel?: string; active?: boolean },
) {
  await db().$transaction(async (tx) => {
    const { count } = await tx.category.updateMany({ where: { slug }, data: change });
    if (count === 0) throw notFound("That category");
    await log(tx, admin, "menu.category", "category", slug, { to: change });
  });
}

export async function setCategoryPhoto(admin: Admin, slug: string, photo: Photo) {
  await db().$transaction(async (tx) => {
    const row = await tx.category.findUnique({ where: { slug } });
    if (!row) throw notFound("That category");
    const imageUrl = await savePhoto(tx, admin, photo);
    await tx.category.update({ where: { slug }, data: { imageUrl, imageAlt: row.name } });
    await log(tx, admin, "menu.photo", "category", slug);
  });
}

/** Needs every category exactly once, so a stale screen can't drop one. */
export async function orderCategories(admin: Admin, slugs: string[]) {
  await db().$transaction(async (tx) => {
    const rows = await tx.category.findMany({ select: { slug: true } });
    if (rows.length !== slugs.length || new Set(slugs).size !== slugs.length || rows.some((r) => !slugs.includes(r.slug)))
      throw new ApiError(409, "MENU_CHANGED", "The categories changed. Reload and try again.");
    for (const [i, slug] of slugs.entries())
      await tx.category.update({ where: { slug }, data: { displayOrder: i + 1 } });
    await log(tx, admin, "menu.category_order", "category", "all", { slugs });
  });
}

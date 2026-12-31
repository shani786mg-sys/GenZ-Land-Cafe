/**
 * Fills the database with the approved menu, the café's printed address, roles
 * and permissions. Safe to run any number of times.
 *
 *   npm run db:seed                 adds what is missing, never edits the menu
 *   npm run db:seed -- --reset-menu also puts names and prices back to the
 *                                   printed menu, undoing later edits
 */
import "dotenv/config";
import { existsSync } from "node:fs";
import { site } from "@/config/site";
import { menuCategories, menuProducts, productPhotos } from "./menu";
import { db } from "@/server/db";
import { permissions, roles } from "@/server/permissions";

const paisa = (rupees: number) => {
  if (!Number.isInteger(rupees) || rupees <= 0) throw new Error(`Bad price: ${rupees}`);
  return rupees * 100;
};

export async function seed({ resetMenu = false } = {}) {
  await db().$transaction(
    async (tx) => {
      await tx.restaurantSettings.upsert({ where: { id: 1 }, create: { id: 1 }, update: {} });
      // Hours, zones and charges are not on the menu, so none are created. Delivery
      // and pickup stay off until the café confirms them.
      await tx.branch.upsert({
        where: { slug: "kahna-nau" },
        create: {
          slug: "kahna-nau",
          name: `${site.name}, ${site.address.locality}`,
          phone: site.phone.e164,
          street: site.address.street,
          locality: site.address.locality,
          city: site.address.city,
          postalCode: site.address.postalCode,
        },
        update: {},
      });
      for (const [method, enabled] of [
        ["CASH_ON_DELIVERY", true],
        ["CASH_AT_PICKUP", true],
        ["CARD", false],
        ["JAZZCASH", false],
        ["EASYPAISA", false],
      ] as const) {
        await tx.paymentMethodSetting.upsert({
          where: { method },
          create: { method, enabled },
          update: {},
        });
      }

      const count = new Map<string, number>();
      for (const [i, c] of menuCategories.entries()) {
        const data = {
          name: c.name,
          itemLabel: c.itemLabel,
          imageUrl: `/menu/categories/${c.slug}.webp`,
          imageAlt: c.imageAlt,
          displayOrder: i + 1,
        };
        await tx.category.upsert({
          where: { slug: c.slug },
          create: { slug: c.slug, ...data },
          update: resetMenu ? data : {},
        });
      }
      for (const p of menuProducts) {
        const displayOrder = (count.get(p.category) ?? 0) + 1;
        count.set(p.category, displayOrder);
        const data = {
          name: p.name,
          type: p.type,
          description: p.description ?? null,
          serving: p.serving ?? null,
          priceMinor: p.price === undefined ? null : paisa(p.price),
          variantLabel: p.variantLabel ?? null,
        };
        const product = await tx.product.upsert({
          where: { slug: p.slug },
          create: {
            slug: p.slug,
            ...data,
            featured: p.featured ?? false,
            displayOrder,
            category: { connect: { slug: p.category } },
          },
          update: resetMenu ? data : {},
        });
        for (const [i, v] of p.variants.entries()) {
          const variant = { name: v.name, detail: v.detail, priceMinor: paisa(v.price) };
          await tx.productVariant.upsert({
            where: { productId_code: { productId: product.id, code: v.code } },
            create: { productId: product.id, code: v.code, displayOrder: i + 1, ...variant },
            update: resetMenu ? { ...variant, active: true } : {},
          });
        }
        const alt = productPhotos[p.slug];
        if (alt) {
          const url = `/menu/products/${p.slug}.webp`;
          if (!existsSync(`public${url}`)) throw new Error(`Missing photo: public${url}`);
          await tx.productImage.upsert({
            where: { productId_displayOrder: { productId: product.id, displayOrder: 0 } },
            create: { productId: product.id, url, alt },
            update: resetMenu ? { url, alt } : {},
          });
        }
      }

      // Roles follow the code on every run, so the two can't drift apart.
      for (const [key, description] of Object.entries(permissions)) {
        await tx.permission.upsert({ where: { key }, create: { key, description }, update: { description } });
      }
      for (const [key, role] of Object.entries(roles)) {
        await tx.role.upsert({ where: { key }, create: { key, name: role.name }, update: { name: role.name } });
        await tx.rolePermission.deleteMany({
          where: { roleKey: key, permissionKey: { notIn: [...role.permissions] } },
        });
        await tx.rolePermission.createMany({
          data: role.permissions.map((permissionKey) => ({ roleKey: key, permissionKey })),
          skipDuplicates: true,
        });
      }
    },
    { timeout: 60_000 },
  );
}

if (process.argv[1]?.endsWith("seed.ts")) {
  seed({ resetMenu: process.argv.includes("--reset-menu") })
    .then(async () => {
      const [categories, products, variants] = await Promise.all([
        db().category.count(),
        db().product.count(),
        db().productVariant.count(),
      ]);
      console.log(`Database ready: ${categories} categories, ${products} products, ${variants} variants.`);
    })
    .catch((error: unknown) => {
      console.error(error);
      process.exitCode = 1;
    })
    .finally(() => db().$disconnect());
}

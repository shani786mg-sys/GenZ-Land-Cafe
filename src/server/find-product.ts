import "server-only";
import { db } from "@/server/db";
import { notFound } from "@/server/http";
import { productInclude, toProduct } from "@/server/menu";

export async function findProduct(slug: string) {
  const row = await db().product.findFirst({
    where: { slug, active: true, category: { active: true } },
    include: productInclude,
  });
  if (!row) throw notFound("That product");
  return toProduct(row);
}

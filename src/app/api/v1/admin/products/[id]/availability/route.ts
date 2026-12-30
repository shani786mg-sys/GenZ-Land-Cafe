import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/server/authorize";
import { db } from "@/server/db";
import { findProduct } from "@/server/find-product";
import { notFound, ok, readJson, route } from "@/server/http";
import { availabilityChange } from "@/server/schemas";

type Context = { params: Promise<{ id: string }> };

/** Marks an item, or one of its sizes, sold out or available. */
export const PATCH = route<Context>(async (request, { params }) => {
  const admin = await requireAdmin(request, "menu.availability");
  const { id: slug } = await params;
  const { available, variantId } = await readJson(request, availabilityChange);
  await db().$transaction(async (tx) => {
    const { count } = variantId
      ? await tx.productVariant.updateMany({
          where: { code: variantId, product: { slug } },
          data: { available },
        })
      : await tx.product.updateMany({ where: { slug }, data: { available } });
    if (count === 0) throw notFound(variantId ? "That option" : "That product");
    await tx.activityLog.create({
      data: {
        adminUserId: admin.id,
        action: "menu.availability",
        entityType: "product",
        entityId: slug,
        metadata: { available, ...(variantId && { variantId }) },
      },
    });
  });
  revalidatePath("/", "layout");
  return ok(await findProduct(slug));
});

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/server/authorize";
import { ok, readJson, route } from "@/server/http";
import { createProduct } from "@/server/menu-admin";
import { newProduct } from "@/server/schemas";

/** Adds a product, hidden until someone shows it. */
export const POST = route(async (request) => {
  const admin = await requireAdmin(request, "menu.manage");
  const product = await createProduct(admin, await readJson(request, newProduct));
  revalidatePath("/", "layout");
  return ok(product, { status: 201 });
});

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/server/authorize";
import { ok, readJson, route } from "@/server/http";
import { getAdminMenu, orderProducts } from "@/server/menu-admin";
import { productOrder } from "@/server/schemas";

export const PUT = route(async (request) => {
  const admin = await requireAdmin(request, "menu.manage");
  const { category, ids } = await readJson(request, productOrder);
  await orderProducts(admin, category, ids);
  revalidatePath("/", "layout");
  return ok(await getAdminMenu());
});

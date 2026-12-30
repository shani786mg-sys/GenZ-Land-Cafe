import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/server/authorize";
import { ok, readJson, route } from "@/server/http";
import { getAdminMenu, orderCategories } from "@/server/menu-admin";
import { categoryOrder } from "@/server/schemas";

export const PUT = route(async (request) => {
  const admin = await requireAdmin(request, "menu.manage");
  await orderCategories(admin, (await readJson(request, categoryOrder)).slugs);
  revalidatePath("/", "layout");
  return ok(await getAdminMenu());
});

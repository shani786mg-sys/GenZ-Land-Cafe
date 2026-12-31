import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/server/authorize";
import { ok, readJson, route } from "@/server/http";
import { createCategory } from "@/server/menu-admin";
import { newCategory } from "@/server/schemas";

/** Adds a category, hidden until it has a photo and someone shows it. */
export const POST = route(async (request) => {
  const admin = await requireAdmin(request, "menu.manage");
  const category = await createCategory(admin, await readJson(request, newCategory));
  revalidatePath("/", "layout");
  return ok(category, { status: 201 });
});

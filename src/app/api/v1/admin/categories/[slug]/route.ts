import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/server/authorize";
import { ok, readJson, route } from "@/server/http";
import { changeCategory, getAdminMenu } from "@/server/menu-admin";
import { categoryChange } from "@/server/schemas";

type Context = { params: Promise<{ slug: string }> };

export const PATCH = route<Context>(async (request, { params }) => {
  const admin = await requireAdmin(request, "menu.manage");
  await changeCategory(admin, (await params).slug, await readJson(request, categoryChange));
  revalidatePath("/", "layout");
  return ok(await getAdminMenu());
});

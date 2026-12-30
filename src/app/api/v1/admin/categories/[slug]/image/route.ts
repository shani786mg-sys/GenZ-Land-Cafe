import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/server/authorize";
import { ok, route } from "@/server/http";
import { readPhoto } from "@/server/media";
import { getAdminMenu, setCategoryPhoto } from "@/server/menu-admin";

type Context = { params: Promise<{ slug: string }> };

export const PUT = route<Context>(async (request, { params }) => {
  const admin = await requireAdmin(request, "menu.manage");
  await setCategoryPhoto(admin, (await params).slug, await readPhoto(request));
  revalidatePath("/", "layout");
  return ok(await getAdminMenu());
});

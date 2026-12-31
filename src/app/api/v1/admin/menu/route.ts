import { requireAdmin } from "@/server/authorize";
import { ok, route } from "@/server/http";
import { getAdminMenu } from "@/server/menu-admin";

export const GET = route(async (request) => {
  const admin = await requireAdmin(request, "menu.availability");
  return ok(await getAdminMenu({ everything: admin.permissions.has("menu.manage") }));
});

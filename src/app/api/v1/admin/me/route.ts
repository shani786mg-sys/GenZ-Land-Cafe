import { requireAdmin } from "@/server/authorize";
import { ok, route } from "@/server/http";

export const GET = route(async (request) => {
  const admin = await requireAdmin(request);
  return ok({ ...admin, permissions: [...admin.permissions].sort() });
});

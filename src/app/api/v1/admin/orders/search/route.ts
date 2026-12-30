import { requireAdmin } from "@/server/authorize";
import { ok, readJson, route } from "@/server/http";
import { listOrders } from "@/server/orders";
import { adminOrdersSearch } from "@/server/schemas";

/** A POST, so names and numbers never end up in a URL. */
export const POST = route(async (request) => {
  const admin = await requireAdmin(request, "orders.read");
  return ok(await listOrders(admin, await readJson(request, adminOrdersSearch)));
});

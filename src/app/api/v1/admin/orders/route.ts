import { requireAdmin } from "@/server/authorize";
import { ok, route } from "@/server/http";
import { listOrders } from "@/server/orders";
import { adminOrdersFilter } from "@/server/schemas";

export const GET = route(async (request) => {
  const admin = await requireAdmin(request, "orders.read");
  const filter = adminOrdersFilter.parse(Object.fromEntries(new URL(request.url).searchParams));
  return ok(await listOrders(admin, filter));
});

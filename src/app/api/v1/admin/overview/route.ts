import { requireAdmin } from "@/server/authorize";
import { ok, route } from "@/server/http";
import { getOverview } from "@/server/reports";

export const GET = route(async (request) => ok(await getOverview(await requireAdmin(request, "orders.amounts"))));

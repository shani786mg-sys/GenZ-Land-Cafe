import type { LiveFeed } from "@/lib/admin/types";
import { requireAdmin } from "@/server/authorize";
import { ok, route } from "@/server/http";
import { loadOrdering } from "@/server/ordering";
import { toControl } from "@/server/ordering-switch";
import { listOpenOrders } from "@/server/orders";
import { retentionTick } from "@/server/retention";

/** Everything the live screens need in one call. They ask every few seconds. */
export const GET = route(async (request) => {
  const admin = await requireAdmin(request, "orders.read");
  const [orders, state] = await Promise.all([listOpenOrders(admin), loadOrdering()]);
  await retentionTick();
  return ok({
    orders,
    now: new Date().toISOString(),
    ordering: toControl(state),
    preparationMinutes: state.branch?.preparationMinutes ?? null,
  } satisfies LiveFeed);
});

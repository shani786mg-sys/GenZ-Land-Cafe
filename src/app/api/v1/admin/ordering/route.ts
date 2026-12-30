import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/server/authorize";
import { ok, readJson, route } from "@/server/http";
import { loadOrdering } from "@/server/ordering";
import { switchOrdering } from "@/server/ordering-switch";
import { orderingChange } from "@/server/schemas";

export const GET = route(async (request) => {
  await requireAdmin(request, "ordering.manage");
  const { info, missing, enabled } = await loadOrdering();
  return ok({ enabled, live: info.live, missing, pauseMessage: info.pauseMessage });
});

export const PATCH = route(async (request) => {
  const admin = await requireAdmin(request, "ordering.manage");
  const result = await switchOrdering(await readJson(request, orderingChange), admin.id);
  revalidatePath("/", "layout");
  return ok(result);
});

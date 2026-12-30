import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/server/authorize";
import { ok, readJson, route } from "@/server/http";
import { loadOrdering } from "@/server/ordering";
import { switchOrdering, toControl } from "@/server/ordering-switch";
import { orderingChange } from "@/server/schemas";

export const GET = route(async (request) => {
  await requireAdmin(request, "ordering.manage");
  return ok(toControl(await loadOrdering()));
});

export const PATCH = route(async (request) => {
  const admin = await requireAdmin(request, "ordering.manage");
  const result = await switchOrdering(await readJson(request, orderingChange), admin.id);
  revalidatePath("/", "layout");
  return ok(result);
});

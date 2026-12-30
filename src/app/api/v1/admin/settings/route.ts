import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/server/authorize";
import { ok, readJson, route } from "@/server/http";
import { configChange, getSettings, saveConfig } from "@/server/restaurant-config";

export const GET = route(async (request) => {
  await requireAdmin(request, "settings.manage");
  return ok(await getSettings());
});

export const PATCH = route(async (request) => {
  const admin = await requireAdmin(request, "settings.manage");
  await saveConfig(await readJson(request, configChange), admin.id);
  revalidatePath("/", "layout");
  return ok(await getSettings());
});

import { requireAdmin } from "@/server/authorize";
import { createPromoCode } from "@/server/deals-admin";
import { ok, readJson, route } from "@/server/http";
import { newPromoCode } from "@/server/schemas";

/** Adds a code, switched off. */
export const POST = route(async (request) => {
  const admin = await requireAdmin(request, "menu.manage");
  const { code, details } = await readJson(request, newPromoCode);
  return ok(await createPromoCode(admin, code, details), { status: 201 });
});

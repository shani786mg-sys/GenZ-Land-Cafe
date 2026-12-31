import { requireAdmin } from "@/server/authorize";
import { createDeal, getAdminOffers } from "@/server/deals-admin";
import { ok, readJson, route } from "@/server/http";
import { newDeal } from "@/server/schemas";

/** Every deal and promo code, including ended and archived ones */
export const GET = route(async (request) => {
  await requireAdmin(request, "menu.manage");
  return ok(await getAdminOffers());
});

/** Adds a deal, switched off. */
export const POST = route(async (request) => {
  const admin = await requireAdmin(request, "menu.manage");
  return ok(await createDeal(admin, await readJson(request, newDeal)), { status: 201 });
});

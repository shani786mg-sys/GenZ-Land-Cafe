import { createCatalog } from "@/lib/catalog";
import { MENU_CACHE, ok, route } from "@/server/http";
import { loadStorefront } from "@/server/menu";

/** Deals running now. Empty unless the café has switched one on. */
export const GET = route(async () =>
  ok(createCatalog(await loadStorefront()).activeDeals, { headers: MENU_CACHE }),
);

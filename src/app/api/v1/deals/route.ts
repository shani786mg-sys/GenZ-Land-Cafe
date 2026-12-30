import { createCatalog } from "@/lib/catalog";
import { MENU_CACHE, ok, route } from "@/server/http";
import { loadStorefront } from "@/server/menu";

/** Approved deals that are running now. Empty until the café approves one. */
export const GET = route(async () =>
  ok(createCatalog(await loadStorefront()).activeDeals, { headers: MENU_CACHE }),
);

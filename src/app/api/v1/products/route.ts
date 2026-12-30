import { createCatalog } from "@/lib/catalog";
import { MENU_CACHE, notFound, ok, route } from "@/server/http";
import { loadStorefront } from "@/server/menu";
import { productFilter } from "@/server/schemas";

/** ?category=burgers  ?q=strawberry shake  ?featured=true, in any combination */
export const GET = route(async (request) => {
  const filter = productFilter.parse(Object.fromEntries(new URL(request.url).searchParams));
  const catalog = createCatalog(await loadStorefront());
  if (filter.category && !catalog.getCategory(filter.category)) throw notFound("That category");
  const products = catalog
    .searchProducts(filter.q ?? "")
    .filter((p) => !filter.category || p.category === filter.category)
    .filter((p) => !filter.featured || p.featured === (filter.featured === "true"));
  return ok(products, { headers: MENU_CACHE });
});

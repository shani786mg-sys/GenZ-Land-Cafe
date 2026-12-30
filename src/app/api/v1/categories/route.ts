import { MENU_CACHE, ok, route } from "@/server/http";
import { loadStorefront } from "@/server/menu";

export const GET = route(async () => {
  const { categories, products } = await loadStorefront();
  return ok(
    categories.map((c) => ({
      ...c,
      productCount: products.filter((p) => p.category === c.slug).length,
    })),
    { headers: MENU_CACHE },
  );
});

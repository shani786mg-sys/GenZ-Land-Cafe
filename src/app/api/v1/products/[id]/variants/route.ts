import { findProduct } from "@/server/find-product";
import { MENU_CACHE, ok, route } from "@/server/http";

type Context = { params: Promise<{ id: string }> };

/** The sizes or portions that can be ordered now */
export const GET = route<Context>(async (_request, { params }) => {
  const product = await findProduct((await params).id);
  return ok(
    { label: product.variantLabel, variants: product.variants.filter((v) => v.available) },
    { headers: MENU_CACHE },
  );
});

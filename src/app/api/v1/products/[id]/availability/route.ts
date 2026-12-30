import { findProduct } from "@/server/find-product";
import { ok, route } from "@/server/http";

type Context = { params: Promise<{ id: string }> };

/** Never cached */
export const GET = route<Context>(async (_request, { params }) => {
  const product = await findProduct((await params).id);
  return ok({
    productId: product.id,
    available: product.available,
    variants: product.variants.map((v) => ({
      id: v.id,
      available: product.available && v.available,
    })),
  });
});

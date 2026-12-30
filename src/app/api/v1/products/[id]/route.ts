import { findProduct } from "@/server/find-product";
import { MENU_CACHE, ok, route } from "@/server/http";

type Context = { params: Promise<{ id: string }> };

export const GET = route<Context>(async (_request, { params }) =>
  ok(await findProduct((await params).id), { headers: MENU_CACHE }),
);

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/server/authorize";
import { ok, readJson, route } from "@/server/http";
import { changeProduct } from "@/server/menu-admin";
import { productChange } from "@/server/schemas";

type Context = { params: Promise<{ id: string }> };

export const PATCH = route<Context>(async (request, { params }) => {
  const admin = await requireAdmin(request, "menu.manage");
  const product = await changeProduct(admin, (await params).id, await readJson(request, productChange));
  revalidatePath("/", "layout");
  return ok(product);
});

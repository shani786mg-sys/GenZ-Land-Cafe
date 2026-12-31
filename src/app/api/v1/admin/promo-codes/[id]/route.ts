import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/server/authorize";
import { changePromoCode } from "@/server/deals-admin";
import { notFound, ok, readJson, route } from "@/server/http";
import { promoCodeChange } from "@/server/schemas";

type Context = { params: Promise<{ id: string }> };

export const PATCH = route<Context>(async (request, { params }) => {
  const admin = await requireAdmin(request, "menu.manage");
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) throw notFound("That promo code");
  const code = await changePromoCode(admin, id, await readJson(request, promoCodeChange));
  revalidatePath("/", "layout");
  return ok(code);
});

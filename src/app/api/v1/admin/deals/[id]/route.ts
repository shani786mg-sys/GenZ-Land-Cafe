import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/server/authorize";
import { changeDeal } from "@/server/deals-admin";
import { ok, readJson, route } from "@/server/http";
import { dealChange } from "@/server/schemas";

type Context = { params: Promise<{ id: string }> };

export const PATCH = route<Context>(async (request, { params }) => {
  const admin = await requireAdmin(request, "menu.manage");
  const deal = await changeDeal(admin, (await params).id, await readJson(request, dealChange));
  revalidatePath("/", "layout");
  return ok(deal);
});

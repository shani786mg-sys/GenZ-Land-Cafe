import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/server/authorize";
import { setDealPhoto } from "@/server/deals-admin";
import { ok, route } from "@/server/http";
import { readPhoto } from "@/server/media";

type Context = { params: Promise<{ id: string }> };

/** The body is the image file itself. */
export const PUT = route<Context>(async (request, { params }) => {
  const admin = await requireAdmin(request, "menu.manage");
  const deal = await setDealPhoto(admin, (await params).id, await readPhoto(request));
  revalidatePath("/", "layout");
  return ok(deal);
});

export const DELETE = route<Context>(async (request, { params }) => {
  const admin = await requireAdmin(request, "menu.manage");
  const deal = await setDealPhoto(admin, (await params).id, null);
  revalidatePath("/", "layout");
  return ok(deal);
});

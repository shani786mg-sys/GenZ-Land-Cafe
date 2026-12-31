import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/server/authorize";
import { ok, readJson, route } from "@/server/http";
import { setAvailability } from "@/server/menu-admin";
import { availabilityChange } from "@/server/schemas";

type Context = { params: Promise<{ id: string }> };

/** Marks an item, or one of its sizes, sold out or available. */
export const PATCH = route<Context>(async (request, { params }) => {
  const admin = await requireAdmin(request, "menu.availability");
  const { available, variantId } = await readJson(request, availabilityChange);
  const product = await setAvailability(admin, (await params).id, available, variantId);
  revalidatePath("/", "layout");
  return ok(product);
});

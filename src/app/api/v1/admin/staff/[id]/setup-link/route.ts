import { requireAdmin } from "@/server/authorize";
import { ok, route } from "@/server/http";
import { newSetupLink } from "@/server/staff-accounts";

type Context = { params: Promise<{ id: string }> };

export const POST = route<Context>(async (request, { params }) => {
  const admin = await requireAdmin(request, "staff.manage");
  return ok(await newSetupLink(admin, (await params).id));
});

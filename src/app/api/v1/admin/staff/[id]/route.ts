import { requireAdmin } from "@/server/authorize";
import { ok, readJson, route } from "@/server/http";
import { staffChange } from "@/server/schemas";
import { changeStaff, listStaff } from "@/server/staff-accounts";

type Context = { params: Promise<{ id: string }> };

export const PATCH = route<Context>(async (request, { params }) => {
  const admin = await requireAdmin(request, "staff.manage");
  await changeStaff(admin, (await params).id, await readJson(request, staffChange));
  return ok(await listStaff());
});

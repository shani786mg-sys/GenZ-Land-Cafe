import { requireAdmin } from "@/server/authorize";
import { ok, readJson, route } from "@/server/http";
import { newStaff } from "@/server/schemas";
import { inviteStaff, listStaff } from "@/server/staff-accounts";

export const GET = route(async (request) => {
  await requireAdmin(request, "staff.manage");
  return ok(await listStaff());
});

export const POST = route(async (request) => {
  const admin = await requireAdmin(request, "staff.manage");
  return ok(await inviteStaff(admin, await readJson(request, newStaff)), { status: 201 });
});

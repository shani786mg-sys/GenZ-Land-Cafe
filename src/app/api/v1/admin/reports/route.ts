import { requireAdmin } from "@/server/authorize";
import { ok, route } from "@/server/http";
import { getReport } from "@/server/reports";
import { reportRange } from "@/server/schemas";

export const GET = route(async (request) => {
  await requireAdmin(request, "reports.read");
  const { from, to } = reportRange.parse(Object.fromEntries(new URL(request.url).searchParams));
  return ok(await getReport(from, to));
});

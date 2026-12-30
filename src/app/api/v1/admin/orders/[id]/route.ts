import { z } from "zod";
import { requireAdmin } from "@/server/authorize";
import { ok, route } from "@/server/http";
import { getStaffOrder } from "@/server/orders";

type Context = { params: Promise<{ id: string }> };

export const GET = route<Context>(async (request, { params }) => {
  const admin = await requireAdmin(request, "orders.read");
  return ok(await getStaffOrder(admin, z.uuid().parse((await params).id)));
});

import { z } from "zod";
import { requireAdmin } from "@/server/authorize";
import { ok, route } from "@/server/http";
import { markReady } from "@/server/orders";

type Context = { params: Promise<{ id: string }> };

export const POST = route<Context>(async (request, { params }) => {
  const admin = await requireAdmin(request, "orders.prepare");
  return ok(await markReady(admin, z.uuid().parse((await params).id)));
});

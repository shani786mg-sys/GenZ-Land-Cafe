import { z } from "zod";
import { requireAdmin } from "@/server/authorize";
import { ok, route } from "@/server/http";
import { acknowledgeOrder } from "@/server/orders";

type Context = { params: Promise<{ id: string }> };

export const POST = route<Context>(async (request, { params }) => {
  const admin = await requireAdmin(request, "orders.accept");
  return ok(await acknowledgeOrder(admin, z.uuid().parse((await params).id)));
});

import { z } from "zod";
import { requireAdmin } from "@/server/authorize";
import { ok, readJson, route } from "@/server/http";
import { changeOrderStatus } from "@/server/orders";
import { statusChange } from "@/server/schemas";

type Context = { params: Promise<{ id: string }> };

/** Each move needs its own permission, checked against the workflow. */
export const PATCH = route<Context>(async (request, { params }) => {
  const admin = await requireAdmin(request, "orders.read");
  const id = z.uuid().parse((await params).id);
  return ok(await changeOrderStatus(admin, id, await readJson(request, statusChange)));
});

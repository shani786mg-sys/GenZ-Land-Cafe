import { z } from "zod";
import { requireAdmin } from "@/server/authorize";
import { ok, readJson, route } from "@/server/http";
import { changePayment } from "@/server/orders";
import { paymentChange } from "@/server/schemas";

type Context = { params: Promise<{ id: string }> };

export const PATCH = route<Context>(async (request, { params }) => {
  const admin = await requireAdmin(request, "payments.update");
  const id = z.uuid().parse((await params).id);
  return ok(await changePayment(admin, id, await readJson(request, paymentChange)));
});

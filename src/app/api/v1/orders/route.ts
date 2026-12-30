import { z } from "zod";
import { ApiError, ok, readJson, route } from "@/server/http";
import { placeOrder } from "@/server/orders";
import { clientIp, rateLimit } from "@/server/rate-limit";
import { orderSchema } from "@/server/schemas";

/** Mobile networks put many customers behind one address, so that limit is loose. */
export const POST = route(async (request) => {
  await rateLimit({ action: "order-ip", subject: clientIp(request), max: 40, windowSeconds: 600 });
  const key = z.uuid().safeParse(request.headers.get("idempotency-key"));
  if (!key.success)
    throw new ApiError(400, "IDEMPOTENCY_KEY_REQUIRED", "Send a UUID in the Idempotency-Key header.");
  const input = await readJson(request, orderSchema);
  await rateLimit({
    action: "order-phone",
    subject: input.customer.phone,
    max: 12,
    windowSeconds: 3600,
  });
  const order = await placeOrder(input, key.data.toLowerCase());
  return ok(order, { status: order.replayed ? 200 : 201 });
});

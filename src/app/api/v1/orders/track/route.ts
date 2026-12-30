import { ok, readJson, route } from "@/server/http";
import { trackByPhone } from "@/server/orders";
import { clientIp, rateLimit } from "@/server/rate-limit";
import { trackSchema } from "@/server/schemas";

/** Finds an order from its reference and the mobile number used to place it. */
export const POST = route(async (request) => {
  await rateLimit({ action: "track-ip", subject: clientIp(request), max: 30, windowSeconds: 900 });
  const { reference, phone } = await readJson(request, trackSchema);
  // Stops someone who has a reference from working through phone numbers.
  await rateLimit({ action: "track-ref", subject: reference, max: 10, windowSeconds: 3600 });
  return ok(await trackByPhone(reference, phone));
});

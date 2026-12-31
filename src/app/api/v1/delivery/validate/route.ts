import { deliveryFee } from "@/lib/pricing";
import { ApiError, ok, readJson, route } from "@/server/http";
import { loadOrdering, locationBlock } from "@/server/ordering";
import { clientIp, rateLimit } from "@/server/rate-limit";
import { deliverySchema } from "@/server/schemas";

export const POST = route(async (request) => {
  await rateLimit({ action: "delivery", subject: clientIp(request), max: 120, windowSeconds: 60 });
  const { branch, zoneId, subtotal, location } = await readJson(request, deliverySchema);
  const { info } = await loadOrdering(undefined, branch);
  if (!info.delivery)
    throw new ApiError(422, "DELIVERY_UNAVAILABLE", "Delivery isn't available right now.");
  const zone = info.zones.find((z) => z.id === zoneId);
  if (!zone) throw new ApiError(422, "ZONE_UNSUPPORTED", "We don't deliver to that area yet.");
  const block = locationBlock(info.coverage, location);
  if (block) throw new ApiError(422, block.code, block.message);
  return ok({
    zone,
    ...(subtotal !== undefined && {
      deliveryFee: deliveryFee(zone, subtotal),
      meetsMinimum: subtotal >= zone.minimumOrder,
    }),
  });
});

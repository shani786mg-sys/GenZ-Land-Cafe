import { ok, route } from "@/server/http";
import { trackByToken } from "@/server/orders";
import { clientIp, rateLimit } from "@/server/rate-limit";

type Context = { params: Promise<{ reference: string }> };

/** Needs the order's own token. The reference alone answers 404. */
export const GET = route<Context>(async (request, { params }) => {
  await rateLimit({ action: "order-view", subject: clientIp(request), max: 120, windowSeconds: 60 });
  const token = request.headers.get("x-order-token") ?? "";
  return ok(await trackByToken((await params).reference.toUpperCase(), token));
});

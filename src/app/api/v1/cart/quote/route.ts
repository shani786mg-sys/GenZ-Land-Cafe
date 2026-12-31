import { ok, readJson, route } from "@/server/http";
import { priceCart } from "@/server/quote";
import { clientIp, rateLimit } from "@/server/rate-limit";
import { quoteSchema } from "@/server/schemas";

/**
 * Checks a cart and works out the total. Problems with the cart are part of a
 * normal answer (`ready: false`), so the page can explain each one.
 */
export const POST = route(async (request) => {
  await rateLimit({ action: "quote", subject: clientIp(request), max: 240, windowSeconds: 60 });
  const input = await readJson(request, quoteSchema);
  // Tighter, so codes can't be found by guessing.
  if (input.promoCode)
    await rateLimit({ action: "promo", subject: clientIp(request), max: 30, windowSeconds: 60 });
  const { quote } = await priceCart(input);
  return ok(quote);
});

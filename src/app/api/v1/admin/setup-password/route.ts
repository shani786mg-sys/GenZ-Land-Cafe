import { ok, readJson, route } from "@/server/http";
import { clientIp, rateLimit } from "@/server/rate-limit";
import { passwordSetup } from "@/server/schemas";
import { setPassword } from "@/server/staff-accounts";

/** No session: the one-time link is the proof. */
export const POST = route(async (request) => {
  await rateLimit({ action: "setup-password", subject: clientIp(request), max: 10, windowSeconds: 600 });
  const { token, password } = await readJson(request, passwordSetup);
  return ok(await setPassword(token, password));
});

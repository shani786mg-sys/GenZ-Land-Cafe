import { isOpen, nextOpening } from "@/lib/hours";
import { ok, route } from "@/server/http";
import { loadOrdering } from "@/server/ordering";

export const GET = route(async () => {
  const { info } = await loadOrdering();
  const now = new Date();
  return ok({
    ...info,
    openNow: isOpen(info.hours, now, info.timezone),
    nextOpening: nextOpening(info.hours, now, info.timezone),
  });
});

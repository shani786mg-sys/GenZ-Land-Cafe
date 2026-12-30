import "server-only";
import { db } from "@/server/db";
import { ApiError } from "@/server/http";
import { loadOrdering } from "@/server/ordering";

/** Turns ordering on only when everything it depends on has been set up. */
export async function switchOrdering(
  change: { enabled: boolean; pauseMessage?: string | null },
  adminUserId: string | null,
) {
  await db().$transaction(async (tx) => {
    if (change.enabled) {
      const { missing } = await loadOrdering(tx);
      if (missing.length > 0)
        throw new ApiError(409, "NOT_READY", `Still to set up: ${missing.join("; ")}.`, { missing });
    }
    const data = {
      orderingEnabled: change.enabled,
      ...(change.pauseMessage !== undefined && { pauseMessage: change.pauseMessage || null }),
    };
    await tx.restaurantSettings.upsert({ where: { id: 1 }, create: { id: 1, ...data }, update: data });
    await tx.activityLog.create({
      data: {
        adminUserId,
        action: change.enabled ? "ordering.on" : "ordering.off",
        entityType: "settings",
        entityId: "1",
      },
    });
  });
  const { info, missing, enabled } = await loadOrdering();
  return { enabled, live: info.live, missing, pauseMessage: info.pauseMessage };
}

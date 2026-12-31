import "server-only";
import type { OrderingControl } from "@/lib/admin/types";
import { isOpen } from "@/lib/hours";
import { db } from "@/server/db";
import { ApiError } from "@/server/http";
import { loadOrdering, type OrderingState } from "@/server/ordering";

/** What staff see about whether orders can come in. */
export function toControl({ info, missing, branch, enabled }: OrderingState): OrderingControl {
  return {
    enabled,
    developmentOnly: info.developmentOnly,
    live: info.live,
    missing,
    pauseMessage: info.pauseMessage,
    offersDelivery: !!branch?.deliveryEnabled,
    offersPickup: !!branch?.pickupEnabled,
    deliveryPaused: !!branch?.deliveryPaused,
    pickupPaused: !!branch?.pickupPaused,
    openNow: isOpen(info.hours, new Date(), info.timezone),
  };
}

interface Change {
  enabled?: boolean;
  deliveryPaused?: boolean;
  pickupPaused?: boolean;
  /** Shown to customers while ordering is off */
  pauseMessage?: string | null;
}

/**
 * Opens or stops ordering. Orders check these inside their own transaction, so
 * a stop applies to the very next one. Opening needs the whole setup finished.
 */
export async function switchOrdering(change: Change, adminUserId: string | null) {
  await db().$transaction(async (tx) => {
    const { missing, branch } = await loadOrdering(tx);
    if (change.enabled && missing.length > 0)
      throw new ApiError(409, "NOT_READY", `Still to set up: ${missing.join("; ")}.`, { missing });

    const log = (action: string, entityType: string, entityId: string) =>
      tx.activityLog.create({ data: { adminUserId, action, entityType, entityId } });

    if (change.enabled !== undefined || change.pauseMessage !== undefined) {
      const data = {
        orderingEnabled: change.enabled,
        ...(change.pauseMessage !== undefined && { pauseMessage: change.pauseMessage || null }),
      };
      await tx.restaurantSettings.upsert({ where: { id: 1 }, create: { id: 1, ...data }, update: data });
      if (change.enabled !== undefined) await log(change.enabled ? "ordering.on" : "ordering.off", "settings", "1");
    }
    for (const key of ["deliveryPaused", "pickupPaused"] as const) {
      const paused = change[key];
      if (paused === undefined || !branch) continue;
      await tx.branch.update({ where: { id: branch.id }, data: { [key]: paused } });
      await log(`${key.replace("Paused", "")}.${paused ? "paused" : "resumed"}`, "branch", branch.id);
    }
  });
  return toControl(await loadOrdering());
}

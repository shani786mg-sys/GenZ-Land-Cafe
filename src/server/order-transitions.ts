import "server-only";
import type { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import type { Admin } from "@/server/authorize";
import { db } from "@/server/db";
import { ApiError, notFound } from "@/server/http";
import { nextStatuses, permissionFor } from "@/server/order-status";
import { posStatusEvent, type statusChange } from "@/server/schemas";

type Change = z.output<typeof statusChange>;
type Actor = { admin: Admin; posEventId?: never } | { admin?: never; posEventId: string };

/** One writer for both sources. Never take the actor or event time from a staff request. */
async function commit(id: string, change: Change, { admin, posEventId }: Actor) {
  await db().$transaction(async (tx) => {
    const order = await tx.order.findUnique({
      where: { id },
      select: { status: true, fulfilment: true, acknowledgedAt: true },
    });
    if (!order) throw notFound("That order");
    const from = order.status;
    const to = change.status;
    if (from !== change.expectedStatus)
      throw new ApiError(409, "STATUS_CONFLICT", "Someone else already updated this order.", { status: from });

    const mode = order.fulfilment === "DELIVERY" ? "delivery" : "pickup";
    const needed = permissionFor(from, to, mode);
    if (!needed)
      throw new ApiError(409, "INVALID_TRANSITION", `An order can't go from ${from} to ${to}.`, {
        allowed: nextStatuses(from, mode),
      });
    if (admin && !admin.permissions.has(needed))
      throw new ApiError(403, "FORBIDDEN", "Your role can't make this change.");

    const at = new Date();
    const { count } = await tx.order.updateMany({
      where: { id, status: from },
      data: {
        status: to,
        ...(to === "READY" && { readyAt: at }),
        ...(from === "RECEIVED" && !order.acknowledgedAt && { acknowledgedAt: at, acknowledgedById: admin?.id }),
      },
    });
    if (!count) throw new ApiError(409, "STATUS_CONFLICT", "Someone else already updated this order.");

    await tx.orderStatusHistory.create({
      data: {
        orderId: id, fromStatus: from, toStatus: to, createdAt: at,
        changedById: admin?.id, posEventId, note: change.note || null,
      },
    });
    if (to === "REJECTED" || to === "CANCELLED") {
      // Money already taken stays PAID until a refund is actually recorded.
      await tx.payment.updateMany({
        where: { orderId: id, status: { in: ["PENDING", "FAILED"] } },
        data: { status: "CANCELLED" },
      });
    }
    await tx.activityLog.create({
      data: {
        adminUserId: admin?.id, action: "order.status", entityType: "order", entityId: id,
        metadata: { from, to, source: admin ? "staff" : "pos" },
      },
    });
  });
}

export const commitStaffStatus = (admin: Admin, id: string, change: Change) =>
  commit(id, change, { admin });

/**
 * Internal adapter boundary only. A future integration must authenticate the
 * sender, verify the event and resolve its order and namespaced event IDs first.
 * There is deliberately no HTTP route for this.
 */
export async function applyVerifiedPosStatus(input: z.input<typeof posStatusEvent>) {
  const { orderId, eventId, change } = posStatusEvent.parse(input);
  try {
    await commit(orderId, change, { posEventId: eventId });
    return { replayed: false };
  } catch (error) {
    // Concurrent retries either lose the status comparison or hit the unique key.
    const stale = error instanceof ApiError && error.code === "STATUS_CONFLICT";
    const duplicate = error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
    if (!stale && !duplicate) throw error;
    const prior = await db().orderStatusHistory.findUnique({ where: { posEventId: eventId } });
    if (!prior) throw error;
    if (prior.orderId !== orderId || prior.fromStatus !== change.expectedStatus ||
        prior.toStatus !== change.status || prior.note !== (change.note || null))
      throw new ApiError(409, "EVENT_CONFLICT", "This event ID was already used for a different update.");
    return { replayed: true };
  }
}

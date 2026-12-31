import "server-only";
import { db } from "@/server/db";

const HOUR = 3_600_000;
const REMOVED = "Removed";

/**
 * Applies the café's own retention period, if it has set one: finished orders
 * older than that lose their customer details but stay in the sales figures.
 * Claims the day's run first, so several servers never do it twice.
 */
export async function runRetention(now = new Date()): Promise<number> {
  const settings = await db().restaurantSettings.findUnique({ where: { id: 1 } });
  if (!settings?.retentionDays) return 0;
  const { count: claimed } = await db().restaurantSettings.updateMany({
    where: {
      id: 1,
      OR: [{ retentionRanAt: null }, { retentionRanAt: { lt: new Date(now.getTime() - 20 * HOUR) } }],
    },
    data: { retentionRanAt: now },
  });
  if (claimed === 0) return 0;

  const cutoff = new Date(now.getTime() - settings.retentionDays * 24 * HOUR);
  return db().$transaction(async (tx) => {
    // The request hash covers the same details, so it goes too.
    const orders = await tx.$queryRaw<{ id: string }[]>`
      UPDATE orders SET customer_name = ${REMOVED}, customer_phone = ${REMOVED},
        address_line = CASE WHEN fulfilment = 'DELIVERY' THEN ${REMOVED} END,
        address_details = NULL, delivery_latitude = NULL, delivery_longitude = NULL,
        instructions = NULL, request_hash = repeat('0', 64),
        anonymized_at = ${now}
      WHERE anonymized_at IS NULL AND placed_at < ${cutoff}
        AND status IN ('COMPLETED', 'CANCELLED', 'REJECTED')
      RETURNING id`;
    await tx.orderItem.updateMany({
      where: { orderId: { in: orders.map((o) => o.id) } },
      data: { instructions: null },
    });
    await tx.customerAddress.deleteMany({ where: { lastUsedAt: { lt: cutoff } } });
    // The row stays because orders point at it. Coming back makes a new one.
    await tx.$executeRaw`
      UPDATE customers c SET name = ${REMOVED}, phone = 'removed-' || c.id
      WHERE c.phone NOT LIKE 'removed-%' AND c.created_at < ${cutoff}
        AND NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.id AND o.anonymized_at IS NULL)`;
    if (orders.length > 0)
      await tx.activityLog.create({
        data: { action: "customers.anonymized", entityType: "settings", entityId: "1", metadata: { orders: orders.length } },
      });
    return orders.length;
  });
}

let checkedAt = 0;

/** Called from the live feed. A failure is logged and never stops orders. */
export async function retentionTick() {
  if (Date.now() - checkedAt < HOUR) return;
  checkedAt = Date.now();
  try {
    await runRetention();
  } catch (error) {
    console.error(JSON.stringify({ level: "error", task: "retention", error: (error as Error)?.name }));
  }
}

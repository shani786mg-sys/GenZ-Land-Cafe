BEGIN;

-- Renaming preserves existing pickup orders and their append-only history.
ALTER TYPE "OrderStatus" RENAME VALUE 'READY_FOR_PICKUP' TO 'READY';
ALTER TABLE order_status_history ADD COLUMN pos_event_id TEXT;
CREATE UNIQUE INDEX order_status_history_pos_event_id_key ON order_status_history (pos_event_id);

-- Older deliveries recorded readiness separately. Only backfill an event
-- when the original timestamp exists; never infer one from dispatch.
INSERT INTO order_status_history (id, order_id, from_status, to_status, created_at, changed_by_id)
SELECT gen_random_uuid(), o.id, 'PREPARING', 'READY', o.ready_at,
       (SELECT a.admin_user_id FROM activity_logs a
        WHERE a.action = 'order.ready' AND a.entity_id = o.id::text
        ORDER BY a.created_at LIMIT 1)
FROM orders o
WHERE o.fulfilment = 'DELIVERY' AND o.ready_at IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM order_status_history h WHERE h.order_id = o.id AND h.to_status = 'READY');

UPDATE orders SET status = 'READY'
WHERE status = 'PREPARING' AND fulfilment = 'DELIVERY' AND ready_at IS NOT NULL;

COMMIT;

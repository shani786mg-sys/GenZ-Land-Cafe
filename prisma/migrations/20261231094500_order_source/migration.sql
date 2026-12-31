BEGIN;
CREATE TYPE "OrderSource" AS ENUM ('ONLINE', 'POS');
-- Website checkout was the only order writer before this migration.
-- Require an explicit source on every subsequent insert.
ALTER TABLE orders ADD COLUMN source "OrderSource" NOT NULL DEFAULT 'ONLINE';
ALTER TABLE orders ALTER COLUMN source DROP DEFAULT;
COMMIT;

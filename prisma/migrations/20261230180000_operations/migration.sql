-- AlterTable
ALTER TABLE "branches" ADD COLUMN     "delivery_paused" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "pickup_paused" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "acknowledged_at" TIMESTAMPTZ(3),
ADD COLUMN     "acknowledged_by_id" TEXT,
ADD COLUMN     "anonymized_at" TIMESTAMPTZ(3),
ADD COLUMN     "ready_at" TIMESTAMPTZ(3);

-- AlterTable
ALTER TABLE "restaurant_settings" ADD COLUMN     "cancellation_policy" TEXT,
ADD COLUMN     "refund_policy" TEXT,
ADD COLUMN     "retention_days" INTEGER,
ADD COLUMN     "retention_ran_at" TIMESTAMPTZ(3);

-- CreateTable
CREATE TABLE "media_assets" (
    "id" TEXT NOT NULL,
    "bytes" BYTEA NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "uploaded_by_id" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "media_assets_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "media_assets_uploaded_by_id_idx" ON "media_assets"("uploaded_by_id");

-- CreateIndex
CREATE INDEX "order_status_history_to_status_created_at_idx" ON "order_status_history"("to_status", "created_at");

-- CreateIndex
CREATE INDEX "orders_placed_at_idx" ON "orders"("placed_at");

-- CreateIndex
CREATE INDEX "orders_acknowledged_by_id_idx" ON "orders"("acknowledged_by_id");

-- AddForeignKey
ALTER TABLE "media_assets" ADD CONSTRAINT "media_assets_uploaded_by_id_fkey" FOREIGN KEY ("uploaded_by_id") REFERENCES "admin_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_acknowledged_by_id_fkey" FOREIGN KEY ("acknowledged_by_id") REFERENCES "admin_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "restaurant_settings"
  ADD CONSTRAINT "settings_retention" CHECK ("retention_days" BETWEEN 7 AND 3650);

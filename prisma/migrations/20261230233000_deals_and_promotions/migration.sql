-- Deals: a combo sold as one item, or an automatic discount.
ALTER TABLE "deals"
  ADD COLUMN "description" TEXT,
  ADD COLUMN "image_url" TEXT,
  ADD COLUMN "discount_type" "DiscountType",
  ADD COLUMN "value" INTEGER,
  ADD COLUMN "whole_menu" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "min_subtotal_minor" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "max_discount_minor" INTEGER,
  ADD COLUMN "active" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "archived_at" TIMESTAMPTZ(3),
  ALTER COLUMN "product_id" DROP NOT NULL;
-- "active" takes over from the approval date.
UPDATE "deals" SET "active" = true WHERE "approved_at" IS NOT NULL;
ALTER TABLE "deals" DROP COLUMN "approved_at";
ALTER TABLE "deals"
  ADD CONSTRAINT "deal_one_kind" CHECK (("product_id" IS NULL) <> ("discount_type" IS NULL) AND ("discount_type" IS NULL) = ("value" IS NULL)),
  ADD CONSTRAINT "deal_value" CHECK ("value" > 0 AND ("discount_type" <> 'PERCENT' OR "value" <= 100)),
  ADD CONSTRAINT "deal_amounts" CHECK ("min_subtotal_minor" >= 0 AND ("max_discount_minor" IS NULL OR "max_discount_minor" > 0)),
  ADD CONSTRAINT "deal_archived_off" CHECK ("archived_at" IS NULL OR NOT "active");

CREATE TABLE "deal_products" (
    "deal_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    CONSTRAINT "deal_products_pkey" PRIMARY KEY ("deal_id","product_id")
);
CREATE INDEX "deal_products_product_id_idx" ON "deal_products"("product_id");
ALTER TABLE "deal_products" ADD CONSTRAINT "deal_products_deal_id_fkey" FOREIGN KEY ("deal_id") REFERENCES "deals"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "deal_products" ADD CONSTRAINT "deal_products_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- A combo can hold a certain size, and the same item in two sizes.
ALTER TABLE "combo_items"
  ADD COLUMN "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  ADD COLUMN "variant_id" UUID,
  DROP CONSTRAINT "combo_items_pkey",
  ADD CONSTRAINT "combo_items_pkey" PRIMARY KEY ("id");
ALTER TABLE "combo_items" ALTER COLUMN "id" DROP DEFAULT;
CREATE UNIQUE INDEX "combo_items_combo_id_component_id_variant_id_key" ON "combo_items"("combo_id", "component_id", "variant_id") NULLS NOT DISTINCT;
CREATE INDEX "combo_items_variant_id_idx" ON "combo_items"("variant_id");
ALTER TABLE "combo_items" ADD CONSTRAINT "combo_items_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Combos are listed with the deals, not in a menu category.
ALTER TABLE "products" ALTER COLUMN "category_id" DROP NOT NULL;
ALTER TABLE "products" ADD CONSTRAINT "products_category" CHECK ("category_id" IS NOT NULL OR "type" = 'COMBO');

ALTER TABLE "promo_codes"
  ADD COLUMN "whole_menu" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "archived_at" TIMESTAMPTZ(3),
  ADD CONSTRAINT "promo_dates" CHECK ("ends_at" > "starts_at"),
  ADD CONSTRAINT "promo_archived_off" CHECK ("archived_at" IS NULL OR NOT "active");

CREATE TABLE "promo_code_products" (
    "promo_code_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    CONSTRAINT "promo_code_products_pkey" PRIMARY KEY ("promo_code_id","product_id")
);
CREATE INDEX "promo_code_products_product_id_idx" ON "promo_code_products"("product_id");
ALTER TABLE "promo_code_products" ADD CONSTRAINT "promo_code_products_promo_code_id_fkey" FOREIGN KEY ("promo_code_id") REFERENCES "promo_codes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "promo_code_products" ADD CONSTRAINT "promo_code_products_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "orders" ADD COLUMN "discount_label" TEXT;

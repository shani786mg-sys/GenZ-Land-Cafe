-- Only adds columns and loosens one. No existing row changes.
ALTER TABLE "categories" ADD COLUMN "archived_at" TIMESTAMPTZ(3),
ALTER COLUMN "image_url" DROP NOT NULL;

ALTER TABLE "products" ADD COLUMN "archived_at" TIMESTAMPTZ(3);

ALTER TABLE "product_variants" ADD COLUMN "active" BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE "categories"
  ADD CONSTRAINT "categories_archived_hidden" CHECK ("archived_at" IS NULL OR NOT "active"),
  ADD CONSTRAINT "categories_shown_with_image" CHECK (NOT "active" OR "image_url" IS NOT NULL);

ALTER TABLE "products"
  ADD CONSTRAINT "products_archived_hidden" CHECK ("archived_at" IS NULL OR NOT "active");

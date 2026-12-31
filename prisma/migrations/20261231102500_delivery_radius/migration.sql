ALTER TABLE restaurant_settings ADD COLUMN development_only BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE branches
  ADD COLUMN latitude DOUBLE PRECISION,
  ADD COLUMN longitude DOUBLE PRECISION,
  ADD COLUMN delivery_radius_km DOUBLE PRECISION,
  ADD CONSTRAINT branch_delivery_circle CHECK (
    num_nonnulls(latitude, longitude, delivery_radius_km) = 0 OR
    (num_nonnulls(latitude, longitude, delivery_radius_km) = 3
     AND latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180
     AND delivery_radius_km > 0 AND delivery_radius_km <= 500)
  );

ALTER TABLE delivery_zones DROP CONSTRAINT zone_minutes,
  ADD CONSTRAINT zone_minutes CHECK (delivery_minutes >= 0);

ALTER TABLE orders
  ADD COLUMN delivery_latitude DOUBLE PRECISION,
  ADD COLUMN delivery_longitude DOUBLE PRECISION,
  ADD CONSTRAINT delivery_pin CHECK (
    (delivery_latitude IS NULL AND delivery_longitude IS NULL) OR
    (fulfilment = 'DELIVERY' AND delivery_latitude IS NOT NULL AND delivery_longitude IS NOT NULL
     AND delivery_latitude BETWEEN -90 AND 90 AND delivery_longitude BETWEEN -180 AND 180)
  );

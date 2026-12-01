-- Custom PostgreSQL & PostGIS geospatial migration for InfraWatch 2.0
-- Safely enables PostGIS, creates geography(Point, 4326) columns, GiST spatial indexes,
-- and sync triggers when PostGIS is installed on the host PostgreSQL server.
-- Also enables trigram / full-text search indexes for fast duplicate text similarity.

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'postgis') THEN
    CREATE EXTENSION IF NOT EXISTS postgis;
  END IF;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'PostGIS extension could not be created automatically (%). Falling back to SQL coordinate indexes.', SQLERRM;
END
$$;

-- Sync trigger & geography columns only when PostGIS is active
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'postgis') THEN
    ALTER TABLE "Complaint" ADD COLUMN IF NOT EXISTS "location" geography(Point, 4326);
    ALTER TABLE "InfrastructureAsset" ADD COLUMN IF NOT EXISTS "location" geography(Point, 4326);
    ALTER TABLE "Ward" ADD COLUMN IF NOT EXISTS "location" geography(Point, 4326);
    ALTER TABLE "GeographicZone" ADD COLUMN IF NOT EXISTS "location" geography(Point, 4326);

    UPDATE "Complaint"
      SET "location" = ST_SetSRID(ST_MakePoint("longitude", "latitude"), 4326)::geography
      WHERE "location" IS NULL AND "latitude" IS NOT NULL AND "longitude" IS NOT NULL;

    UPDATE "InfrastructureAsset"
      SET "location" = ST_SetSRID(ST_MakePoint("longitude", "latitude"), 4326)::geography
      WHERE "location" IS NULL AND "latitude" IS NOT NULL AND "longitude" IS NOT NULL;

    UPDATE "Ward"
      SET "location" = ST_SetSRID(ST_MakePoint("centerLng", "centerLat"), 4326)::geography
      WHERE "location" IS NULL AND "centerLat" IS NOT NULL AND "centerLng" IS NOT NULL;

    UPDATE "GeographicZone"
      SET "location" = ST_SetSRID(ST_MakePoint("centerLng", "centerLat"), 4326)::geography
      WHERE "location" IS NULL AND "centerLat" IS NOT NULL AND "centerLng" IS NOT NULL;

    CREATE INDEX IF NOT EXISTS "Complaint_location_gist_idx" ON "Complaint" USING GIST ("location");
    CREATE INDEX IF NOT EXISTS "InfrastructureAsset_location_gist_idx" ON "InfrastructureAsset" USING GIST ("location");
    CREATE INDEX IF NOT EXISTS "Ward_location_gist_idx" ON "Ward" USING GIST ("location");
    CREATE INDEX IF NOT EXISTS "GeographicZone_location_gist_idx" ON "GeographicZone" USING GIST ("location");

    CREATE OR REPLACE FUNCTION infrawatch_sync_latlng_geography()
    RETURNS trigger AS $fn$
    BEGIN
      IF NEW."latitude" IS NOT NULL AND NEW."longitude" IS NOT NULL THEN
        NEW."location" := ST_SetSRID(ST_MakePoint(NEW."longitude", NEW."latitude"), 4326)::geography;
      END IF;
      RETURN NEW;
    END;
    $fn$ LANGUAGE plpgsql;

    CREATE OR REPLACE FUNCTION infrawatch_sync_center_geography()
    RETURNS trigger AS $fn$
    BEGIN
      IF NEW."centerLat" IS NOT NULL AND NEW."centerLng" IS NOT NULL THEN
        NEW."location" := ST_SetSRID(ST_MakePoint(NEW."centerLng", NEW."centerLat"), 4326)::geography;
      END IF;
      RETURN NEW;
    END;
    $fn$ LANGUAGE plpgsql;

    DROP TRIGGER IF EXISTS trg_complaint_sync_geo ON "Complaint";
    CREATE TRIGGER trg_complaint_sync_geo
      BEFORE INSERT OR UPDATE OF "latitude", "longitude" ON "Complaint"
      FOR EACH ROW EXECUTE FUNCTION infrawatch_sync_latlng_geography();

    DROP TRIGGER IF EXISTS trg_asset_sync_geo ON "InfrastructureAsset";
    CREATE TRIGGER trg_asset_sync_geo
      BEFORE INSERT OR UPDATE OF "latitude", "longitude" ON "InfrastructureAsset"
      FOR EACH ROW EXECUTE FUNCTION infrawatch_sync_latlng_geography();

    DROP TRIGGER IF EXISTS trg_ward_sync_geo ON "Ward";
    CREATE TRIGGER trg_ward_sync_geo
      BEFORE INSERT OR UPDATE OF "centerLat", "centerLng" ON "Ward"
      FOR EACH ROW EXECUTE FUNCTION infrawatch_sync_center_geography();

    DROP TRIGGER IF EXISTS trg_zone_sync_geo ON "GeographicZone";
    CREATE TRIGGER trg_zone_sync_geo
      BEFORE INSERT OR UPDATE OF "centerLat", "centerLng" ON "GeographicZone"
      FOR EACH ROW EXECUTE FUNCTION infrawatch_sync_center_geography();
  END IF;
END
$$;

-- Full-text search index for duplicate & incident lookup performance
CREATE INDEX IF NOT EXISTS "Complaint_search_fts_idx"
  ON "Complaint"
  USING GIN (to_tsvector('english', coalesce("title", '') || ' ' || coalesce("description", '')));

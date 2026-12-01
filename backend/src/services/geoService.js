import { prisma } from '../utils/prisma.js';

let cachedPostgisStatus = null;

export async function isPostgisAvailable(forceRefresh = false) {
  if (cachedPostgisStatus !== null && !forceRefresh) {
    return cachedPostgisStatus;
  }
  try {
    const rows = await prisma.$queryRaw`
      SELECT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'postgis') AS enabled;
    `;
    cachedPostgisStatus = Boolean(rows?.[0]?.enabled);
  } catch {
    cachedPostgisStatus = false;
  }
  return cachedPostgisStatus;
}

export function haversineMeters(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}

/**
 * Generalizes exact GPS coordinates (~110m precision) for privacy-safe public maps.
 */
export function generalizeCoordinates(latitude, longitude) {
  return {
    latitude: Number(Number(latitude).toFixed(3)),
    longitude: Number(Number(longitude).toFixed(3)),
  };
}

export async function findNearbyComplaints({
  latitude,
  longitude,
  radiusMeters = 200,
  excludeComplaintId = null,
  lookbackDays = 30,
  limit = 25,
}) {
  const lat = Number(latitude);
  const lng = Number(longitude);
  const radius = Math.min(50000, Math.max(10, Number(radiusMeters) || 200));
  const since = new Date(Date.now() - Math.max(1, Number(lookbackDays) || 30) * 86400000);
  const usePostgis = await isPostgisAvailable();

  if (usePostgis) {
    const rows = await prisma.$queryRawUnsafe(
      `
      SELECT
        c.id,
        c."trackingId",
        c.title,
        c.description,
        c."categoryId",
        c."departmentId",
        c.status,
        c."lifecycleStatus",
        c.priority,
        c."priorityScore",
        c."supportCount",
        c.city,
        c.locality,
        c.latitude,
        c.longitude,
        c."createdAt",
        ST_Distance(
          c."location",
          ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography
        ) AS distance_meters
      FROM "Complaint" c
      WHERE c."deletedAt" IS NULL
        AND c."createdAt" >= $3
        AND ($4::uuid IS NULL OR c.id <> $4::uuid)
        AND c."location" IS NOT NULL
        AND ST_DWithin(
          c."location",
          ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography,
          $5
        )
      ORDER BY distance_meters ASC
      LIMIT $6;
      `,
      lng,
      lat,
      since,
      excludeComplaintId,
      radius,
      limit
    );
    return rows.map((r) => ({ ...r, distanceMeters: Number(Number(r.distance_meters || 0).toFixed(1)) }));
  }

  // Fallback SQL using bounding box + Haversine formula in PostgreSQL
  const latDelta = radius / 111320;
  const lngDelta = radius / (111320 * Math.max(0.2, Math.cos((lat * Math.PI) / 180)));

  const rows = await prisma.$queryRawUnsafe(
    `
    SELECT * FROM (
      SELECT
        c.id,
        c."trackingId",
        c.title,
        c.description,
        c."categoryId",
        c."departmentId",
        c.status,
        c."lifecycleStatus",
        c.priority,
        c."priorityScore",
        c."supportCount",
        c.city,
        c.locality,
        c.latitude,
        c.longitude,
        c."createdAt",
        (6371000 * ACOS(LEAST(1.0, GREATEST(-1.0,
          COS(RADIANS($2)) * COS(RADIANS(c.latitude)) * COS(RADIANS(c.longitude) - RADIANS($1))
          + SIN(RADIANS($2)) * SIN(RADIANS(c.latitude))
        )))) AS distance_meters
      FROM "Complaint" c
      WHERE c."deletedAt" IS NULL
        AND c."createdAt" >= $3
        AND ($4::uuid IS NULL OR c.id <> $4::uuid)
        AND c.latitude BETWEEN $5 AND $6
        AND c.longitude BETWEEN $7 AND $8
    ) sub
    WHERE sub.distance_meters <= $9
    ORDER BY sub.distance_meters ASC
    LIMIT $10;
    `,
    lng,
    lat,
    since,
    excludeComplaintId,
    lat - latDelta,
    lat + latDelta,
    lng - lngDelta,
    lng + lngDelta,
    radius,
    limit
  );

  return rows.map((r) => ({ ...r, distanceMeters: Number(Number(r.distance_meters || 0).toFixed(1)) }));
}

export async function findNearbyAssets({ latitude, longitude, radiusMeters = 500, limit = 20 }) {
  const lat = Number(latitude);
  const lng = Number(longitude);
  const radius = Math.min(50000, Math.max(10, Number(radiusMeters) || 500));
  const usePostgis = await isPostgisAvailable();

  if (usePostgis) {
    const rows = await prisma.$queryRawUnsafe(
      `
      SELECT
        a.id,
        a."assetCode",
        a.name,
        a.category,
        a.condition,
        a.address,
        a.latitude,
        a.longitude,
        a."departmentId",
        ST_Distance(a."location", ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography) AS distance_meters
      FROM "InfrastructureAsset" a
      WHERE a."location" IS NOT NULL
        AND ST_DWithin(a."location", ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography, $3)
      ORDER BY distance_meters ASC
      LIMIT $4;
      `,
      lng,
      lat,
      radius,
      limit
    );
    return rows.map((r) => ({ ...r, distanceMeters: Number(Number(r.distance_meters || 0).toFixed(1)) }));
  }

  const latDelta = radius / 111320;
  const lngDelta = radius / (111320 * Math.max(0.2, Math.cos((lat * Math.PI) / 180)));

  const rows = await prisma.$queryRawUnsafe(
    `
    SELECT * FROM (
      SELECT
        a.id,
        a."assetCode",
        a.name,
        a.category,
        a.condition,
        a.address,
        a.latitude,
        a.longitude,
        a."departmentId",
        (6371000 * ACOS(LEAST(1.0, GREATEST(-1.0,
          COS(RADIANS($2)) * COS(RADIANS(a.latitude)) * COS(RADIANS(a.longitude) - RADIANS($1))
          + SIN(RADIANS($2)) * SIN(RADIANS(a.latitude))
        )))) AS distance_meters
      FROM "InfrastructureAsset" a
      WHERE a.latitude BETWEEN $3 AND $4
        AND a.longitude BETWEEN $5 AND $6
    ) sub
    WHERE sub.distance_meters <= $7
    ORDER BY sub.distance_meters ASC
    LIMIT $8;
    `,
    lng,
    lat,
    lat - latDelta,
    lat + latDelta,
    lng - lngDelta,
    lng + lngDelta,
    radius,
    limit
  );

  return rows.map((r) => ({ ...r, distanceMeters: Number(Number(r.distance_meters || 0).toFixed(1)) }));
}

export async function matchWardAndZone({ latitude, longitude }) {
  const wards = await prisma.ward.findMany({
    where: { isActive: true },
    select: { id: true, zoneId: true, centerLat: true, centerLng: true, radiusMeters: true },
  });

  let bestWard = null;
  let bestDist = Infinity;
  for (const w of wards) {
    const d = haversineMeters(latitude, longitude, w.centerLat, w.centerLng);
    if (d <= (w.radiusMeters || 2000) && d < bestDist) {
      bestDist = d;
      bestWard = w;
    }
  }

  if (bestWard) {
    return { wardId: bestWard.id, zoneId: bestWard.zoneId || null };
  }

  const zones = await prisma.geographicZone.findMany({
    where: { isActive: true },
    select: { id: true, centerLat: true, centerLng: true },
  });
  let bestZone = null;
  let bestZoneDist = Infinity;
  for (const z of zones) {
    const d = haversineMeters(latitude, longitude, z.centerLat, z.centerLng);
    if (d <= 8000 && d < bestZoneDist) {
      bestZoneDist = d;
      bestZone = z;
    }
  }

  return { wardId: null, zoneId: bestZone?.id || null };
}

export async function getGeographicHotspots({ precision = 3, limit = 50, publicSafe = false }) {
  const usePostgis = await isPostgisAvailable();
  const gridSize = precision >= 3 ? 0.004 : 0.01;

  if (usePostgis) {
    const rows = await prisma.$queryRawUnsafe(
      `
      SELECT
        ROUND(ST_Y(ST_SnapToGrid("location"::geometry, $1))::numeric, $2::int) AS lat,
        ROUND(ST_X(ST_SnapToGrid("location"::geometry, $1))::numeric, $2::int) AS lng,
        COUNT(*)::int AS incident_count,
        COUNT(*) FILTER (WHERE priority = 'CRITICAL' AND status <> 'RESOLVED')::int AS critical_count,
        COUNT(*) FILTER (WHERE status <> 'RESOLVED')::int AS open_count,
        MAX(city) AS city,
        MAX(locality) AS locality
      FROM "Complaint"
      WHERE "deletedAt" IS NULL AND "location" IS NOT NULL
      GROUP BY ST_SnapToGrid("location"::geometry, $1)
      ORDER BY incident_count DESC, critical_count DESC
      LIMIT $3::int;
      `,
      gridSize,
      publicSafe ? 3 : 5,
      limit
    );
    return rows.map((r) => ({
      latitude: Number(r.lat),
      longitude: Number(r.lng),
      incidentCount: Number(r.incident_count),
      criticalCount: Number(r.critical_count),
      openCount: Number(r.open_count),
      city: r.city,
      locality: r.locality,
      intensity: Math.min(1, Number(r.incident_count) / 6),
    }));
  }

  const dec = publicSafe ? 3 : 4;
  const rows = await prisma.$queryRawUnsafe(
    `
    SELECT
      ROUND(latitude::numeric, $1::int) AS lat,
      ROUND(longitude::numeric, $1::int) AS lng,
      COUNT(*)::int AS incident_count,
      COUNT(*) FILTER (WHERE priority = 'CRITICAL' AND status <> 'RESOLVED')::int AS critical_count,
      COUNT(*) FILTER (WHERE status <> 'RESOLVED')::int AS open_count,
      MAX(city) AS city,
      MAX(locality) AS locality
    FROM "Complaint"
    WHERE "deletedAt" IS NULL
    GROUP BY ROUND(latitude::numeric, $1::int), ROUND(longitude::numeric, $1::int)
    ORDER BY incident_count DESC, critical_count DESC
    LIMIT $2::int;
    `,
    dec,
    limit
  );

  return rows.map((r) => ({
    latitude: Number(r.lat),
    longitude: Number(r.lng),
    incidentCount: Number(r.incident_count),
    criticalCount: Number(r.critical_count),
    openCount: Number(r.open_count),
    city: r.city,
    locality: r.locality,
    intensity: Math.min(1, Number(r.incident_count) / 6),
  }));
}

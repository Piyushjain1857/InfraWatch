export async function generateTrackingId(tx) {
  const year = new Date().getUTCFullYear();
  const rows = await tx.$queryRaw`
    INSERT INTO "TrackingSequence" ("year", "lastValue", "updatedAt")
    VALUES (${year}, 1, NOW())
    ON CONFLICT ("year")
    DO UPDATE SET "lastValue" = "TrackingSequence"."lastValue" + 1, "updatedAt" = NOW()
    RETURNING "lastValue";
  `;
  const sequenceNumber = Number(rows[0]?.lastValue || 1);
  return `INF-${year}-${String(sequenceNumber).padStart(6, '0')}`;
}

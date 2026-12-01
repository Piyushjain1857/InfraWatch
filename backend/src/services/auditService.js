export async function recordAuditLog(
  txOrPrisma,
  { actorId = null, action, entityType, entityId = null, details = null, req = null, correlationId = null }
) {
  const ipAddress = req?.ip || req?.socket?.remoteAddress || null;
  const userAgent = req?.get?.('user-agent')?.slice(0, 300) || null;
  const resolvedCorrelationId = correlationId || req?.correlationId || null;

  return txOrPrisma.auditLog.create({
    data: {
      actorId,
      action,
      entityType,
      entityId: entityId ? String(entityId) : null,
      correlationId: resolvedCorrelationId,
      details: details ?? undefined,
      ipAddress,
      userAgent,
    },
  });
}

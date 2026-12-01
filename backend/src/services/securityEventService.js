export async function recordSecurityEvent(
  txOrPrisma,
  { userId = null, eventType, severity = 'INFO', details = null, req = null }
) {
  const ipAddress = req?.ip || req?.socket?.remoteAddress || null;
  const userAgent = req?.get?.('user-agent')?.slice(0, 300) || null;

  try {
    return await txOrPrisma.securityEvent.create({
      data: {
        userId,
        eventType,
        severity,
        ipAddress,
        userAgent,
        details: details ?? undefined,
      },
    });
  } catch {
    return null;
  }
}

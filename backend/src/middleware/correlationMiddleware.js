import crypto from 'node:crypto';

export function correlationMiddleware(req, res, next) {
  const incoming = req.get('x-correlation-id');
  const correlationId =
    incoming && /^[a-zA-Z0-9_-]{8,64}$/.test(incoming) ? incoming : crypto.randomUUID();
  req.correlationId = correlationId;
  res.setHeader('X-Correlation-Id', correlationId);
  next();
}

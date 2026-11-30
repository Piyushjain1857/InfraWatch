import rateLimit from 'express-rate-limit';

export function createRateLimiters() {
  const isTest = process.env.NODE_ENV === 'test';
  const authMax = Number(process.env.RATE_LIMIT_AUTH_MAX || (isTest ? 100 : 25));
  const apiMax = Number(process.env.RATE_LIMIT_API_MAX || (isTest ? 500 : 300));
  const uploadMax = Number(process.env.RATE_LIMIT_UPLOAD_MAX || (isTest ? 100 : 30));

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: authMax,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      code: 'RATE_LIMITED',
      message: 'Too many authentication attempts. Please try again later.',
    },
  });

  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: apiMax,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      code: 'RATE_LIMITED',
      message: 'Too many requests from this network. Please slow down.',
    },
  });

  const uploadLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: uploadMax,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      code: 'RATE_LIMITED',
      message: 'Upload rate limit exceeded. Please try again shortly.',
    },
  });

  return { authLimiter, apiLimiter, uploadLimiter };
}

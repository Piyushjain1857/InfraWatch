import rateLimit from 'express-rate-limit';
import { prisma } from '../utils/prisma.js';
import { recordSecurityEvent } from '../services/securityEventService.js';

function createLimitHandler(limiterName, code, message) {
  return (req, res) => {
    recordSecurityEvent(prisma, {
      userId: req.user?.id || null,
      eventType: 'RATE_LIMIT_VIOLATION',
      severity: 'MEDIUM',
      details: {
        limiter: limiterName,
        path: req.originalUrl,
        method: req.method,
      },
      req,
    }).catch(() => {});

    return res.status(429).json({
      success: false,
      code,
      message,
    });
  };
}

export function createRateLimiters() {
  const isTest = process.env.NODE_ENV === 'test';
  const authMax = Number(process.env.RATE_LIMIT_AUTH_MAX || (isTest ? 100 : 25));
  const apiMax = Number(process.env.RATE_LIMIT_API_MAX || (isTest ? 500 : 400));
  const uploadMax = Number(process.env.RATE_LIMIT_UPLOAD_MAX || (isTest ? 100 : 30));
  const aiMax = Number(process.env.RATE_LIMIT_AI_MAX || (isTest ? 100 : 40));

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: authMax,
    standardHeaders: true,
    legacyHeaders: false,
    handler: createLimitHandler(
      'authLimiter',
      'RATE_LIMITED',
      'Too many authentication attempts. Please try again later.'
    ),
  });

  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: apiMax,
    standardHeaders: true,
    legacyHeaders: false,
    handler: createLimitHandler(
      'apiLimiter',
      'RATE_LIMITED',
      'Too many requests from this network. Please slow down.'
    ),
  });

  const uploadLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: uploadMax,
    standardHeaders: true,
    legacyHeaders: false,
    handler: createLimitHandler(
      'uploadLimiter',
      'RATE_LIMITED',
      'Upload rate limit exceeded. Please try again shortly.'
    ),
  });

  const aiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: aiMax,
    standardHeaders: true,
    legacyHeaders: false,
    handler: createLimitHandler(
      'aiLimiter',
      'AI_RATE_LIMITED',
      'AI request rate limit exceeded. Please wait before sending more AI requests.'
    ),
  });

  return { authLimiter, apiLimiter, uploadLimiter, aiLimiter };
}

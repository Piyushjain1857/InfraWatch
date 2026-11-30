import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import compression from 'compression';
import swaggerUi from 'swagger-ui-express';
import { env } from './utils/env.js';
import { openApiSpec } from './utils/swagger.js';
import { csrfProtection } from './middleware/csrfMiddleware.js';
import { createRateLimiters } from './middleware/rateLimiter.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { createAuthRouter } from './routes/authRoutes.js';
import { createComplaintRouter } from './routes/complaintRoutes.js';
import { createAdminRouter } from './routes/adminRoutes.js';
import { createSuperAdminRouter } from './routes/superAdminRoutes.js';
import { createCoreRoutes } from './routes/coreRoutes.js';
import { logger } from './utils/logger.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: env.NODE_ENV === 'production' ? undefined : false,
    })
  );

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || env.ALLOWED_ORIGINS.includes(origin)) {
          return callback(null, true);
        }
        return callback(new Error('Not allowed by CORS'));
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token'],
    })
  );

  app.use(
    compression({
      filter: (req, res) => {
        if (req.path.endsWith('/notifications/stream')) return false;
        return compression.filter(req, res);
      },
    })
  );

  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false, limit: '1mb' }));
  app.use(cookieParser());

  // Structured request logging
  app.use((req, res, next) => {
    const start = Date.now();
    res.on('finish', () => {
      logger.info('HTTP request completed', {
        method: req.method,
        path: req.originalUrl,
        statusCode: res.statusCode,
        durationMs: Date.now() - start,
      });
    });
    next();
  });

  if (env.NODE_ENV !== 'production') {
    app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(openApiSpec));
  }

  const { authLimiter, apiLimiter, uploadLimiter } = createRateLimiters();
  const { publicRouter, sharedRouter, profileRouter, notificationsRouter } = createCoreRoutes();

  app.use('/api/v1', apiLimiter);
  app.use('/api/v1', csrfProtection);

  app.use('/api/v1', sharedRouter);
  app.use('/api/v1/public', publicRouter);
  app.use('/api/v1/auth', createAuthRouter(authLimiter));
  app.use('/api/v1/profile', profileRouter);
  app.use('/api/v1/notifications', notificationsRouter);
  app.use('/api/v1/complaints', createComplaintRouter(uploadLimiter));
  app.use('/api/v1/admin', createAdminRouter(uploadLimiter));
  app.use('/api/v1/super-admin', createSuperAdminRouter());

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

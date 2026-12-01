import { Router } from 'express';
import {
  getPublicAssetByQrToken,
  getPublicMapMarkers,
  getPublicStats,
  getPublicTransparencyPortal,
  trackComplaintPublic,
} from '../controllers/publicController.js';
import {
  getActiveCategories,
  getActiveDepartments,
  getProfile,
  updateProfile,
} from '../controllers/profileController.js';
import { listZonesAndWards } from '../controllers/assetController.js';
import {
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  streamNotifications,
} from '../controllers/notificationController.js';
import { changePassword } from '../controllers/authController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { validateBody, validateParams } from '../middleware/validate.js';
import { changePasswordSchema, updateProfileSchema } from '../validators/authValidators.js';
import { uuidParamSchema } from '../validators/complaintValidators.js';
import { prisma } from '../utils/prisma.js';
import { env } from '../utils/env.js';
import { sendSuccess } from '../utils/response.js';
import { isPostgisAvailable } from '../services/geoService.js';
import { isRedisAvailable } from '../services/redisService.js';
import { getBackgroundJobStatus } from '../services/slaService.js';
import { getFeatureFlags } from '../services/featureFlagService.js';

export function createCoreRoutes() {
  const publicRouter = Router();
  publicRouter.get('/stats', getPublicStats);
  publicRouter.get('/transparency', getPublicTransparencyPortal);
  publicRouter.get('/track/:trackingId', trackComplaintPublic);
  publicRouter.get('/map', getPublicMapMarkers);
  publicRouter.get('/assets/qr/:qrToken', getPublicAssetByQrToken);

  const sharedRouter = Router();
  sharedRouter.get('/categories', getActiveCategories);
  sharedRouter.get('/departments', getActiveDepartments);
  sharedRouter.get('/zones', listZonesAndWards);
  sharedRouter.get('/features', async (_req, res, next) => {
    try {
      const flags = await getFeatureFlags();
      return sendSuccess(res, 200, 'Feature flags retrieved', { flags });
    } catch (err) {
      return next(err);
    }
  });

  sharedRouter.get('/health', async (_req, res) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      const [postgis] = await Promise.all([isPostgisAvailable()]);
      return sendSuccess(res, 200, 'InfraWatch AI API healthy', {
        status: 'ok',
        database: 'connected',
        postgis,
        redis: isRedisAvailable() ? 'connected' : 'fallback',
        aiConfigured: Boolean(env.GEMINI_API_KEY && env.AI_ENABLED),
        jobs: getBackgroundJobStatus(),
        timestamp: new Date().toISOString(),
      });
    } catch {
      return res.status(503).json({
        success: false,
        code: 'DATABASE_UNAVAILABLE',
        message: 'Database connectivity check failed',
      });
    }
  });

  sharedRouter.get('/ready', async (_req, res) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      return sendSuccess(res, 200, 'Service ready', {
        ready: true,
        database: 'connected',
        redis: isRedisAvailable() ? 'connected' : 'fallback',
        timestamp: new Date().toISOString(),
      });
    } catch {
      return res.status(503).json({
        success: false,
        code: 'NOT_READY',
        message: 'Service dependencies are not ready',
      });
    }
  });

  const profileRouter = Router();
  profileRouter.use(authenticate);
  profileRouter.get('/', getProfile);
  profileRouter.patch('/', validateBody(updateProfileSchema), updateProfile);
  profileRouter.patch('/password', validateBody(changePasswordSchema), changePassword);

  const notificationsRouter = Router();
  notificationsRouter.use(authenticate);
  notificationsRouter.get('/', getNotifications);
  notificationsRouter.get('/stream', streamNotifications);
  notificationsRouter.patch('/read-all', markAllNotificationsRead);
  notificationsRouter.patch('/:id/read', validateParams(uuidParamSchema), markNotificationRead);

  return { publicRouter, sharedRouter, profileRouter, notificationsRouter };
}

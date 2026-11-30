import { Router } from 'express';
import {
  getPublicMapMarkers,
  getPublicStats,
  trackComplaintPublic,
} from '../controllers/publicController.js';
import {
  getActiveCategories,
  getActiveDepartments,
  getProfile,
  updateProfile,
} from '../controllers/profileController.js';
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
import { sendSuccess } from '../utils/response.js';

export function createCoreRoutes() {
  const publicRouter = Router();
  publicRouter.get('/stats', getPublicStats);
  publicRouter.get('/track/:trackingId', trackComplaintPublic);
  publicRouter.get('/map', getPublicMapMarkers);

  const sharedRouter = Router();
  sharedRouter.get('/categories', getActiveCategories);
  sharedRouter.get('/departments', getActiveDepartments);

  sharedRouter.get('/health', async (_req, res) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      return sendSuccess(res, 200, 'InfraWatch API healthy', {
        status: 'ok',
        database: 'connected',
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

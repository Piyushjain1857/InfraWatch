import { Router } from 'express';
import {
  analyzeDamageImage,
  copilotChatHandler,
  getPredictiveMaintenanceHandler,
  listCopilotConversations,
  translateTextHandler,
  verifyComplaintRepair,
} from '../controllers/aiController.js';
import { authenticate, authorizeRoles } from '../middleware/authMiddleware.js';
import { imageUploadMiddleware } from '../middleware/uploadMiddleware.js';
import { validateBody, validateParams } from '../middleware/validate.js';
import { uuidParamSchema } from '../validators/complaintValidators.js';
import { copilotQuerySchema, translateSchema } from '../validators/operationsValidators.js';

export function createAiRouter(aiLimiter, uploadLimiter) {
  const router = Router();
  router.use(authenticate);

  router.post(
    '/analyze-damage',
    aiLimiter,
    uploadLimiter,
    imageUploadMiddleware.single('image'),
    analyzeDamageImage
  );

  router.post(
    '/complaints/:id/verify-repair',
    aiLimiter,
    authorizeRoles('DEPARTMENT_MANAGER', 'ADMIN', 'SUPER_ADMIN'),
    validateParams(uuidParamSchema),
    verifyComplaintRepair
  );

  router.post('/translate', aiLimiter, validateBody(translateSchema), translateTextHandler);

  router.post('/copilot', aiLimiter, validateBody(copilotQuerySchema), copilotChatHandler);
  router.get('/copilot/conversations', listCopilotConversations);

  router.get(
    '/predictive-maintenance',
    authorizeRoles('DEPARTMENT_MANAGER', 'ADMIN', 'SUPER_ADMIN', 'AUDITOR'),
    getPredictiveMaintenanceHandler
  );

  return router;
}

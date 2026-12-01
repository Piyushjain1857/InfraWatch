import { Router } from 'express';
import {
  acceptWorkOrder,
  completeWorkOrder,
  createWorkOrder,
  getWorkerStats,
  listAvailableWorkers,
  listWorkOrders,
  pauseWorkOrder,
  startWorkOrder,
  updateWorkerLocationConsent,
  uploadWorkOrderProgress,
  verifyWorkOrder,
} from '../controllers/workOrderController.js';
import { authenticate, authorizeRoles } from '../middleware/authMiddleware.js';
import { imageUploadMiddleware } from '../middleware/uploadMiddleware.js';
import { validateBody, validateParams } from '../middleware/validate.js';
import { uuidParamSchema } from '../validators/complaintValidators.js';
import {
  createWorkOrderSchema,
  verifyWorkOrderSchema,
  workOrderActionSchema,
  workerLocationConsentSchema,
} from '../validators/operationsValidators.js';

export function createWorkOrderRouter(uploadLimiter) {
  const router = Router();
  router.use(authenticate);

  const viewRoles = authorizeRoles('FIELD_WORKER', 'DEPARTMENT_MANAGER', 'ADMIN', 'SUPER_ADMIN', 'AUDITOR');
  const managerRoles = authorizeRoles('DEPARTMENT_MANAGER', 'ADMIN', 'SUPER_ADMIN');
  const workerRoles = authorizeRoles('FIELD_WORKER', 'ADMIN', 'SUPER_ADMIN');

  router.get('/', viewRoles, listWorkOrders);
  router.get('/workers', managerRoles, listAvailableWorkers);
  router.get('/worker-stats', authorizeRoles('FIELD_WORKER', 'DEPARTMENT_MANAGER', 'ADMIN', 'SUPER_ADMIN'), getWorkerStats);
  router.post('/', managerRoles, validateBody(createWorkOrderSchema), createWorkOrder);

  router.patch(
    '/location-consent',
    authorizeRoles('FIELD_WORKER'),
    validateBody(workerLocationConsentSchema),
    updateWorkerLocationConsent
  );

  router.post('/:id/accept', workerRoles, validateParams(uuidParamSchema), validateBody(workOrderActionSchema), acceptWorkOrder);
  router.post(
    '/:id/start',
    workerRoles,
    uploadLimiter,
    validateParams(uuidParamSchema),
    imageUploadMiddleware.array('images', 3),
    validateBody(workOrderActionSchema),
    startWorkOrder
  );
  router.post('/:id/pause', workerRoles, validateParams(uuidParamSchema), validateBody(workOrderActionSchema), pauseWorkOrder);
  router.post(
    '/:id/progress',
    workerRoles,
    uploadLimiter,
    validateParams(uuidParamSchema),
    imageUploadMiddleware.array('images', 5),
    validateBody(workOrderActionSchema),
    uploadWorkOrderProgress
  );
  router.post(
    '/:id/complete',
    workerRoles,
    uploadLimiter,
    validateParams(uuidParamSchema),
    imageUploadMiddleware.array('images', 5),
    validateBody(workOrderActionSchema),
    completeWorkOrder
  );

  router.post(
    '/:id/verify',
    managerRoles,
    validateParams(uuidParamSchema),
    validateBody(verifyWorkOrderSchema),
    verifyWorkOrder
  );

  return router;
}

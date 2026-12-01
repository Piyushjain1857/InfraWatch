import { Router } from 'express';
import { z } from 'zod';
import {
  checkDuplicatesPreview,
  createComplaint,
  getComplaintById,
  getComplaintHistory,
  getComplaintImage,
  getNearbyComplaints,
  listMyComplaints,
  reopenComplaint,
  submitComplaintFeedback,
  supportComplaint,
} from '../controllers/complaintController.js';
import { authenticate, authorizeRoles } from '../middleware/authMiddleware.js';
import { imageUploadMiddleware } from '../middleware/uploadMiddleware.js';
import { validateBody, validateParams, validateQuery } from '../middleware/validate.js';
import {
  createComplaintSchema,
  duplicateCheckSchema,
  feedbackSchema,
  listComplaintsQuerySchema,
  nearbyQuerySchema,
  reopenComplaintSchema,
  supportComplaintSchema,
  uuidParamSchema,
} from '../validators/complaintValidators.js';

const imageParamsSchema = z.object({
  id: z.string().uuid('Invalid complaint ID'),
  imageId: z.string().uuid('Invalid image ID'),
});

export function createComplaintRouter(uploadLimiter) {
  const router = Router();

  router.use(authenticate);

  router.post('/check-duplicates', validateBody(duplicateCheckSchema), checkDuplicatesPreview);
  router.get('/nearby', validateQuery(nearbyQuerySchema), getNearbyComplaints);

  router.post(
    '/',
    authorizeRoles('CITIZEN', 'ADMIN', 'SUPER_ADMIN'),
    uploadLimiter,
    imageUploadMiddleware.array('images', 5),
    validateBody(createComplaintSchema),
    createComplaint
  );

  router.get('/my', validateQuery(listComplaintsQuerySchema), listMyComplaints);
  router.get('/:id', validateParams(uuidParamSchema), getComplaintById);
  router.get('/:id/history', validateParams(uuidParamSchema), getComplaintHistory);
  router.get('/:id/images/:imageId', validateParams(imageParamsSchema), getComplaintImage);

  router.post(
    '/:id/support',
    authorizeRoles('CITIZEN', 'ADMIN', 'SUPER_ADMIN'),
    uploadLimiter,
    validateParams(uuidParamSchema),
    imageUploadMiddleware.array('images', 2),
    validateBody(supportComplaintSchema),
    supportComplaint
  );

  router.post(
    '/:id/reopen',
    authorizeRoles('CITIZEN', 'ADMIN', 'SUPER_ADMIN'),
    uploadLimiter,
    validateParams(uuidParamSchema),
    imageUploadMiddleware.array('images', 3),
    validateBody(reopenComplaintSchema),
    reopenComplaint
  );

  router.post(
    '/:id/feedback',
    authorizeRoles('CITIZEN'),
    validateParams(uuidParamSchema),
    validateBody(feedbackSchema),
    submitComplaintFeedback
  );

  return router;
}

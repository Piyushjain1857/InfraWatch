import { Router } from 'express';
import { z } from 'zod';
import {
  createComplaint,
  getComplaintById,
  getComplaintHistory,
  getComplaintImage,
  listMyComplaints,
  submitComplaintFeedback,
} from '../controllers/complaintController.js';
import { authenticate, authorizeRoles } from '../middleware/authMiddleware.js';
import { imageUploadMiddleware } from '../middleware/uploadMiddleware.js';
import { validateBody, validateParams, validateQuery } from '../middleware/validate.js';
import {
  createComplaintSchema,
  feedbackSchema,
  listComplaintsQuerySchema,
  uuidParamSchema,
} from '../validators/complaintValidators.js';

const imageParamsSchema = z.object({
  id: z.string().uuid('Invalid complaint ID'),
  imageId: z.string().uuid('Invalid image ID'),
});

export function createComplaintRouter(uploadLimiter) {
  const router = Router();

  router.use(authenticate);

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
    '/:id/feedback',
    authorizeRoles('CITIZEN'),
    validateParams(uuidParamSchema),
    validateBody(feedbackSchema),
    submitComplaintFeedback
  );

  return router;
}

import { Router } from 'express';
import {
  addComplaintRemark,
  assignComplaintDepartment,
  bulkUpdateComplaintStatus,
  exportComplaintsCsv,
  getAdminAnalytics,
  getAdminDashboard,
  getAdminDepartmentsWorkload,
  getAdminMapComplaints,
  listAdminComplaints,
  updateComplaintPriority,
  updateComplaintStatus,
  uploadResolutionImages,
} from '../controllers/adminController.js';
import { authenticate, authorizeRoles } from '../middleware/authMiddleware.js';
import { imageUploadMiddleware } from '../middleware/uploadMiddleware.js';
import { validateBody, validateParams, validateQuery } from '../middleware/validate.js';
import { listComplaintsQuerySchema, uuidParamSchema } from '../validators/complaintValidators.js';
import {
  addRemarkSchema,
  assignDepartmentSchema,
  bulkStatusSchema,
  updatePrioritySchema,
  updateStatusSchema,
} from '../validators/adminValidators.js';

export function createAdminRouter(uploadLimiter) {
  const router = Router();

  router.use(authenticate, authorizeRoles('ADMIN', 'SUPER_ADMIN'));

  router.get('/dashboard', getAdminDashboard);
  router.get('/analytics', getAdminAnalytics);
  router.get('/departments', getAdminDepartmentsWorkload);
  router.get('/reports/export', validateQuery(listComplaintsQuerySchema), exportComplaintsCsv);

  router.get('/complaints', validateQuery(listComplaintsQuerySchema), listAdminComplaints);
  router.get('/complaints/map', validateQuery(listComplaintsQuerySchema), getAdminMapComplaints);
  router.patch('/complaints/bulk-status', validateBody(bulkStatusSchema), bulkUpdateComplaintStatus);

  router.patch(
    '/complaints/:id/status',
    validateParams(uuidParamSchema),
    validateBody(updateStatusSchema),
    updateComplaintStatus
  );
  router.patch(
    '/complaints/:id/priority',
    validateParams(uuidParamSchema),
    validateBody(updatePrioritySchema),
    updateComplaintPriority
  );
  router.patch(
    '/complaints/:id/assign',
    validateParams(uuidParamSchema),
    validateBody(assignDepartmentSchema),
    assignComplaintDepartment
  );
  router.post(
    '/complaints/:id/remarks',
    validateParams(uuidParamSchema),
    validateBody(addRemarkSchema),
    addComplaintRemark
  );
  router.post(
    '/complaints/:id/resolution-images',
    uploadLimiter,
    validateParams(uuidParamSchema),
    imageUploadMiddleware.array('images', 5),
    uploadResolutionImages
  );

  return router;
}

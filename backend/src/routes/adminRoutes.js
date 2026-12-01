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
  listDuplicateReviews,
  reviewAiAnalysisHandler,
  reviewDuplicateCandidate,
  updateComplaintLifecycle,
  updateComplaintPriority,
  updateComplaintStatus,
  uploadResolutionImages,
} from '../controllers/adminController.js';
import { getAuditLogs, listSlaPolicies } from '../controllers/superAdminController.js';
import { evaluateSlaDeadlines } from '../services/slaService.js';
import { sendSuccess } from '../utils/response.js';
import { authenticate, authorizeRoles } from '../middleware/authMiddleware.js';
import { imageUploadMiddleware } from '../middleware/uploadMiddleware.js';
import { validateBody, validateParams, validateQuery } from '../middleware/validate.js';
import { listComplaintsQuerySchema, uuidParamSchema } from '../validators/complaintValidators.js';
import {
  addRemarkSchema,
  assignDepartmentSchema,
  bulkStatusSchema,
  reviewAiAnalysisSchema,
  reviewDuplicateSchema,
  updateLifecycleSchema,
  updatePrioritySchema,
  updateStatusSchema,
} from '../validators/adminValidators.js';

export function createAdminRouter(uploadLimiter) {
  const router = Router();

  router.use(
    authenticate,
    authorizeRoles('ADMIN', 'SUPER_ADMIN', 'DEPARTMENT_MANAGER', 'AUDITOR')
  );

  // Read-only operational & compliance endpoints (AUDITOR permitted)
  router.get('/dashboard', getAdminDashboard);
  router.get('/analytics', getAdminAnalytics);
  router.get('/departments', getAdminDepartmentsWorkload);
  router.get('/reports/export', validateQuery(listComplaintsQuerySchema), exportComplaintsCsv);
  router.get('/complaints', validateQuery(listComplaintsQuerySchema), listAdminComplaints);
  router.get('/complaints/map', validateQuery(listComplaintsQuerySchema), getAdminMapComplaints);
  router.get('/duplicates', listDuplicateReviews);
  router.get('/sla/policies', listSlaPolicies);
  router.get('/audit-logs', authorizeRoles('ADMIN', 'SUPER_ADMIN', 'AUDITOR'), getAuditLogs);

  // State-changing operations (AUDITOR strictly excluded)
  const mutatingRoles = authorizeRoles('ADMIN', 'SUPER_ADMIN', 'DEPARTMENT_MANAGER');
  const cityAdminOnly = authorizeRoles('ADMIN', 'SUPER_ADMIN');

  router.post('/sla/evaluate', cityAdminOnly, async (_req, res, next) => {
    try {
      const result = await evaluateSlaDeadlines();
      return sendSuccess(res, 200, 'SLA evaluation executed', result);
    } catch (err) {
      return next(err);
    }
  });

  router.patch('/complaints/bulk-status', mutatingRoles, validateBody(bulkStatusSchema), bulkUpdateComplaintStatus);

  router.patch(
    '/complaints/:id/status',
    mutatingRoles,
    validateParams(uuidParamSchema),
    validateBody(updateStatusSchema),
    updateComplaintStatus
  );
  router.patch(
    '/complaints/:id/lifecycle',
    mutatingRoles,
    validateParams(uuidParamSchema),
    validateBody(updateLifecycleSchema),
    updateComplaintLifecycle
  );
  router.patch(
    '/complaints/:id/priority',
    mutatingRoles,
    validateParams(uuidParamSchema),
    validateBody(updatePrioritySchema),
    updateComplaintPriority
  );
  router.patch(
    '/complaints/:id/assign',
    cityAdminOnly,
    validateParams(uuidParamSchema),
    validateBody(assignDepartmentSchema),
    assignComplaintDepartment
  );
  router.post(
    '/complaints/:id/remarks',
    mutatingRoles,
    validateParams(uuidParamSchema),
    validateBody(addRemarkSchema),
    addComplaintRemark
  );
  router.post(
    '/complaints/:id/resolution-images',
    mutatingRoles,
    uploadLimiter,
    validateParams(uuidParamSchema),
    imageUploadMiddleware.array('images', 5),
    uploadResolutionImages
  );

  router.patch(
    '/duplicates/:id/review',
    cityAdminOnly,
    validateParams(uuidParamSchema),
    validateBody(reviewDuplicateSchema),
    reviewDuplicateCandidate
  );

  router.patch(
    '/ai-analyses/:id/review',
    mutatingRoles,
    validateParams(uuidParamSchema),
    validateBody(reviewAiAnalysisSchema),
    reviewAiAnalysisHandler
  );

  return router;
}

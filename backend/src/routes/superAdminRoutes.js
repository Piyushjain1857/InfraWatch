import { Router } from 'express';
import {
  createAdminAccount,
  createCategory,
  createDepartment,
  createGeographicZone,
  createWard,
  getAuditLogs,
  getSecurityOverview,
  getSystemSettings,
  listAllCategories,
  listRbacMatrix,
  listSlaPolicies,
  listUsers,
  resolveSecurityEvent,
  revokeAnySession,
  updateCategory,
  updateDepartment,
  updateSystemSettings,
  updateUserAccount,
  upsertSlaPolicy,
} from '../controllers/superAdminController.js';
import { getAdminDepartmentsWorkload } from '../controllers/adminController.js';
import { authenticate, authorizeRoles } from '../middleware/authMiddleware.js';
import { validateBody, validateParams } from '../middleware/validate.js';
import { uuidParamSchema } from '../validators/complaintValidators.js';
import {
  categorySchema,
  createAdminSchema,
  departmentSchema,
  settingsUpdateSchema,
  slaPolicySchema,
  updateUserSchema,
  wardSchema,
  zoneSchema,
} from '../validators/adminValidators.js';

export function createSuperAdminRouter() {
  const router = Router();

  router.use(authenticate, authorizeRoles('SUPER_ADMIN'));

  router.get('/users', listUsers);
  router.post('/admins', validateBody(createAdminSchema), createAdminAccount);
  router.patch('/users/:id', validateParams(uuidParamSchema), validateBody(updateUserSchema), updateUserAccount);
  router.get('/rbac', listRbacMatrix);

  router.get('/categories', listAllCategories);
  router.post('/categories', validateBody(categorySchema), createCategory);
  router.patch('/categories/:id', validateParams(uuidParamSchema), validateBody(categorySchema.partial()), updateCategory);

  router.get('/departments', getAdminDepartmentsWorkload);
  router.post('/departments', validateBody(departmentSchema), createDepartment);
  router.patch('/departments/:id', validateParams(uuidParamSchema), validateBody(departmentSchema.partial()), updateDepartment);

  router.post('/zones', validateBody(zoneSchema), createGeographicZone);
  router.post('/wards', validateBody(wardSchema), createWard);

  router.get('/sla-policies', listSlaPolicies);
  router.post('/sla-policies', validateBody(slaPolicySchema), upsertSlaPolicy);

  router.get('/security/overview', getSecurityOverview);
  router.delete('/security/sessions/:id', validateParams(uuidParamSchema), revokeAnySession);
  router.patch('/security/events/:id/resolve', validateParams(uuidParamSchema), resolveSecurityEvent);

  router.get('/audit-logs', getAuditLogs);
  router.get('/settings', getSystemSettings);
  router.patch('/settings', validateBody(settingsUpdateSchema), updateSystemSettings);

  return router;
}

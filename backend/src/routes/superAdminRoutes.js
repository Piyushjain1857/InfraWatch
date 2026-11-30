import { Router } from 'express';
import {
  createAdminAccount,
  createCategory,
  createDepartment,
  getAuditLogs,
  getSystemSettings,
  listAllCategories,
  listUsers,
  updateCategory,
  updateDepartment,
  updateSystemSettings,
  updateUserAccount,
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
  updateUserSchema,
} from '../validators/adminValidators.js';

export function createSuperAdminRouter() {
  const router = Router();

  router.use(authenticate, authorizeRoles('SUPER_ADMIN'));

  router.get('/users', listUsers);
  router.post('/admins', validateBody(createAdminSchema), createAdminAccount);
  router.patch('/users/:id', validateParams(uuidParamSchema), validateBody(updateUserSchema), updateUserAccount);

  router.get('/categories', listAllCategories);
  router.post('/categories', validateBody(categorySchema), createCategory);
  router.patch('/categories/:id', validateParams(uuidParamSchema), validateBody(categorySchema.partial()), updateCategory);

  router.get('/departments', getAdminDepartmentsWorkload);
  router.post('/departments', validateBody(departmentSchema), createDepartment);
  router.patch('/departments/:id', validateParams(uuidParamSchema), validateBody(departmentSchema.partial()), updateDepartment);

  router.get('/audit-logs', getAuditLogs);
  router.get('/settings', getSystemSettings);
  router.patch('/settings', validateBody(settingsUpdateSchema), updateSystemSettings);

  return router;
}

import { Router } from 'express';
import {
  addAssetInspection,
  addMaintenanceRecord,
  createAsset,
  generateAssetQr,
  getAssetById,
  getNearbyAssets,
  listAssets,
} from '../controllers/assetController.js';
import { authenticate, authorizeRoles } from '../middleware/authMiddleware.js';
import { validateBody, validateParams, validateQuery } from '../middleware/validate.js';
import { nearbyQuerySchema, uuidParamSchema } from '../validators/complaintValidators.js';
import {
  assetInspectionSchema,
  createAssetSchema,
  maintenanceRecordSchema,
} from '../validators/operationsValidators.js';

export function createAssetRouter() {
  const router = Router();
  router.use(authenticate);

  router.get('/', listAssets);
  router.get('/nearby', validateQuery(nearbyQuerySchema), getNearbyAssets);
  router.get('/:id', validateParams(uuidParamSchema), getAssetById);
  router.get(
    '/:id/qr',
    authorizeRoles('FIELD_WORKER', 'DEPARTMENT_MANAGER', 'ADMIN', 'SUPER_ADMIN', 'AUDITOR'),
    validateParams(uuidParamSchema),
    generateAssetQr
  );

  router.post(
    '/',
    authorizeRoles('DEPARTMENT_MANAGER', 'ADMIN', 'SUPER_ADMIN'),
    validateBody(createAssetSchema),
    createAsset
  );

  router.post(
    '/:id/inspections',
    authorizeRoles('FIELD_WORKER', 'DEPARTMENT_MANAGER', 'ADMIN', 'SUPER_ADMIN'),
    validateParams(uuidParamSchema),
    validateBody(assetInspectionSchema),
    addAssetInspection
  );

  router.post(
    '/:id/maintenance',
    authorizeRoles('FIELD_WORKER', 'DEPARTMENT_MANAGER', 'ADMIN', 'SUPER_ADMIN'),
    validateParams(uuidParamSchema),
    validateBody(maintenanceRecordSchema),
    addMaintenanceRecord
  );

  return router;
}

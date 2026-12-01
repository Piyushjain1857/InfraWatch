import { Router } from 'express';
import {
  exportOperationalReportCsv,
  exportOperationalReportPdf,
  previewOperationalReport,
} from '../controllers/reportController.js';
import { authenticate, authorizeRoles } from '../middleware/authMiddleware.js';
import { validateQuery } from '../middleware/validate.js';
import { reportQuerySchema } from '../validators/operationsValidators.js';

export function createReportRouter() {
  const router = Router();
  router.use(
    authenticate,
    authorizeRoles('DEPARTMENT_MANAGER', 'ADMIN', 'SUPER_ADMIN', 'AUDITOR')
  );

  router.get('/preview', validateQuery(reportQuerySchema), previewOperationalReport);
  router.get('/csv', validateQuery(reportQuerySchema), exportOperationalReportCsv);
  router.get('/pdf', validateQuery(reportQuerySchema), exportOperationalReportPdf);

  return router;
}

import { sendSuccess } from '../utils/response.js';
import { recordAuditLog } from '../services/auditService.js';
import {
  buildReportCsv,
  buildReportPdfBuffer,
  generateOperationalReport,
} from '../services/reportService.js';

export async function previewOperationalReport(req, res, next) {
  try {
    const query = req.validatedQuery;
    const report = await generateOperationalReport({
      ...query,
      user: req.user,
    });

    await recordAuditLog(prismaSafe(), {
      actorId: req.user.id,
      action: 'REPORT_PREVIEW_GENERATED',
      entityType: 'Report',
      details: { reportType: query.reportType, rowCount: report.rows.length },
      req,
    }).catch(() => {});

    return sendSuccess(res, 200, 'Operational report generated', { report });
  } catch (err) {
    return next(err);
  }
}

export async function exportOperationalReportCsv(req, res, next) {
  try {
    const query = req.validatedQuery;
    const report = await generateOperationalReport({
      ...query,
      includeAiSummary: false,
      user: req.user,
    });
    const csv = buildReportCsv(report);

    await recordAuditLog(prismaSafe(), {
      actorId: req.user.id,
      action: 'REPORT_CSV_EXPORTED',
      entityType: 'Report',
      details: { reportType: query.reportType, rowCount: report.rows.length },
      req,
    }).catch(() => {});

    const stamp = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="infrawatch-${query.reportType}-report-${stamp}.csv"`
    );
    return res.status(200).send(csv);
  } catch (err) {
    return next(err);
  }
}

export async function exportOperationalReportPdf(req, res, next) {
  try {
    const query = req.validatedQuery;
    const report = await generateOperationalReport({
      ...query,
      user: req.user,
    });
    const pdfBuffer = await buildReportPdfBuffer(report);

    await recordAuditLog(prismaSafe(), {
      actorId: req.user.id,
      action: 'REPORT_PDF_EXPORTED',
      entityType: 'Report',
      details: { reportType: query.reportType, rowCount: report.rows.length },
      req,
    }).catch(() => {});

    const stamp = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="infrawatch-${query.reportType}-report-${stamp}.pdf"`
    );
    return res.status(200).send(pdfBuffer);
  } catch (err) {
    return next(err);
  }
}

import { prisma } from '../utils/prisma.js';
function prismaSafe() {
  return prisma;
}

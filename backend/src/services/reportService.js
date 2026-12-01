import PDFDocument from 'pdfkit';
import { prisma } from '../utils/prisma.js';
import { escapeCsvCell } from '../utils/response.js';
import { generateStructuredNarrative } from './aiService.js';

export const REPORT_TYPES = [
  'daily',
  'weekly',
  'monthly',
  'department',
  'sla',
  'critical',
  'asset',
  'geographic',
];

function resolveDateRange(reportType, dateFrom, dateTo) {
  const end = dateTo ? new Date(dateTo) : new Date();
  end.setUTCHours(23, 59, 59, 999);

  let start;
  if (dateFrom) {
    start = new Date(dateFrom);
    start.setUTCHours(0, 0, 0, 0);
  } else {
    const daysBack = reportType === 'daily' ? 1 : reportType === 'weekly' ? 7 : 30;
    start = new Date(end.getTime() - daysBack * 86400000);
    start.setUTCHours(0, 0, 0, 0);
  }
  return { start, end };
}

export async function generateOperationalReport({
  reportType = 'weekly',
  dateFrom = null,
  dateTo = null,
  departmentId = null,
  includeAiSummary = true,
  user,
}) {
  const effectiveDeptId =
    user.role === 'DEPARTMENT_MANAGER' && user.departmentId ? user.departmentId : departmentId || null;

  const { start, end } = resolveDateRange(reportType, dateFrom, dateTo);
  const generatedAt = new Date().toISOString();

  if (reportType === 'asset') {
    const assets = await prisma.infrastructureAsset.findMany({
      where: {
        ...(effectiveDeptId ? { departmentId: effectiveDeptId } : {}),
      },
      include: {
        department: { select: { name: true } },
        ward: { select: { name: true } },
        _count: { select: { complaints: true, inspections: true, maintenanceRecords: true } },
      },
      orderBy: [{ condition: 'desc' }, { updatedAt: 'desc' }],
      take: 500,
    });

    const summary = {
      totalAssets: assets.length,
      criticalOrPoor: assets.filter((a) => ['CRITICAL', 'POOR'].includes(a.condition)).length,
      totalLinkedComplaints: assets.reduce((acc, a) => acc + a._count.complaints, 0),
    };

    const rows = assets.map((a) => ({
      code: a.assetCode,
      name: a.name,
      category: a.category,
      condition: a.condition,
      department: a.department?.name || 'Unassigned',
      ward: a.ward?.name || '—',
      complaintsCount: a._count.complaints,
      inspectionsCount: a._count.inspections,
      nextMaintenanceAt: a.nextMaintenanceAt ? a.nextMaintenanceAt.toISOString().slice(0, 10) : '—',
    }));

    return {
      reportType,
      title: 'Infrastructure Asset Maintenance Report',
      generatedAt,
      coverage: { from: start.toISOString(), to: end.toISOString(), departmentId: effectiveDeptId },
      summary,
      rows,
      executiveSummary: includeAiSummary
        ? (
            await generateStructuredNarrative({
              feature: 'report_summary',
              userId: user.id,
              fallbackText: `Asset report covers ${summary.totalAssets} infrastructure assets (${summary.criticalOrPoor} in Poor/Critical condition) with ${summary.totalLinkedComplaints} associated citizen reports.`,
              prompt: `Write a crisp 2-sentence executive summary for an infrastructure asset report: ${JSON.stringify(summary)}`,
            })
          ).text
        : null,
    };
  }

  const where = {
    deletedAt: null,
    createdAt: { gte: start, lte: end },
    ...(effectiveDeptId ? { departmentId: effectiveDeptId } : {}),
    ...(reportType === 'critical' ? { priority: 'CRITICAL' } : {}),
    ...(reportType === 'sla' ? { slaDueAt: { not: null } } : {}),
  };

  const complaints = await prisma.complaint.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    take: 2000,
    include: {
      category: { select: { name: true } },
      department: { select: { name: true } },
      ward: { select: { name: true } },
    },
  });

  const resolved = complaints.filter((c) => c.status === 'RESOLVED');
  const breached = complaints.filter((c) => Boolean(c.slaBreachedAt));
  const avgResolutionHours =
    resolved.length > 0
      ? Number(
          (
            resolved.reduce(
              (acc, c) =>
                acc +
                Math.max(0, ((c.resolvedAt || c.updatedAt).getTime() - c.createdAt.getTime()) / 3600000),
              0
            ) / resolved.length
          ).toFixed(1)
        )
      : 0;

  const summary = {
    totalIncidents: complaints.length,
    resolvedCount: resolved.length,
    openCount: complaints.length - resolved.length,
    criticalCount: complaints.filter((c) => c.priority === 'CRITICAL').length,
    slaBreachedCount: breached.length,
    slaComplianceRate:
      complaints.length > 0
        ? Number((((complaints.length - breached.length) / complaints.length) * 100).toFixed(1))
        : 100,
    avgResolutionHours,
  };

  const rows = complaints.map((c) => ({
    trackingId: c.trackingId,
    title: c.title,
    category: c.category?.name || '—',
    department: c.department?.name || 'Unassigned',
    ward: c.ward?.name || c.locality,
    city: c.city,
    priority: c.priority,
    priorityScore: c.priorityScore,
    lifecycleStatus: c.lifecycleStatus,
    slaStatus: c.slaBreachedAt ? 'BREACHED' : c.slaDueAt ? 'ON_TRACK' : 'N/A',
    createdAt: c.createdAt.toISOString(),
    resolvedAt: c.resolvedAt ? c.resolvedAt.toISOString() : '',
  }));

  const reportTitles = {
    daily: 'Daily Infrastructure Operations Report',
    weekly: 'Weekly Municipal Operations Report',
    monthly: 'Monthly City Performance Report',
    department: 'Department Performance Report',
    sla: 'SLA Compliance & Escalation Report',
    critical: 'Critical Incident Operations Report',
    geographic: 'Geographic Ward & Hotspot Summary Report',
  };

  const executiveSummary = includeAiSummary
    ? (
        await generateStructuredNarrative({
          feature: 'report_summary',
          userId: user.id,
          fallbackText: `${reportTitles[reportType] || 'Infrastructure Report'} (${start.toISOString().slice(0, 10)} to ${end.toISOString().slice(0, 10)}): ${summary.totalIncidents} total incidents logged, ${summary.resolvedCount} resolved, ${summary.slaComplianceRate}% SLA compliance, average resolution time ${summary.avgResolutionHours}h.`,
          prompt: `Write a professional 3-sentence municipal operations executive summary for "${reportTitles[reportType] || reportType}" covering ${start.toISOString().slice(0, 10)} to ${end.toISOString().slice(0, 10)} using strictly these metrics: ${JSON.stringify(summary)}`,
        })
      ).text
    : null;

  return {
    reportType,
    title: reportTitles[reportType] || 'InfraWatch Operational Report',
    generatedAt,
    coverage: { from: start.toISOString(), to: end.toISOString(), departmentId: effectiveDeptId },
    summary,
    executiveSummary,
    rows,
  };
}

export function buildReportCsv(report) {
  const rows = report.rows || [];
  if (rows.length === 0) {
    return `Report,${escapeCsvCell(report.title)}\r\nGenerated At,${escapeCsvCell(report.generatedAt)}\r\nNo matching records in selected range.\r\n`;
  }
  const headers = Object.keys(rows[0]);
  const lines = [
    `# ${report.title} | Generated: ${report.generatedAt} | Coverage: ${report.coverage.from.slice(0, 10)} to ${report.coverage.to.slice(0, 10)}`,
    headers.map(escapeCsvCell).join(','),
  ];
  for (const row of rows) {
    lines.push(headers.map((h) => escapeCsvCell(row[h])).join(','));
  }
  return lines.join('\r\n');
}

export async function buildReportPdfBuffer(report) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 42, size: 'A4' });
    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.fontSize(18).fillColor('#1E3A5F').text('InfraWatch AI — Smarter Infrastructure. Safer Cities.');
    doc.moveDown(0.3);
    doc.fontSize(14).fillColor('#0F172A').text(report.title);
    doc
      .fontSize(9)
      .fillColor('#475569')
      .text(
        `Generated: ${report.generatedAt}  |  Coverage: ${report.coverage.from.slice(0, 10)} to ${report.coverage.to.slice(0, 10)}`
      );
    doc.moveDown(0.8);

    if (report.executiveSummary) {
      doc.fontSize(11).fillColor('#1E3A5F').text('Executive Summary');
      doc.fontSize(10).fillColor('#334155').text(report.executiveSummary);
      doc.moveDown(0.8);
    }

    doc.fontSize(11).fillColor('#1E3A5F').text('Summary Metrics');
    for (const [k, v] of Object.entries(report.summary || {})) {
      doc.fontSize(9.5).fillColor('#0F172A').text(`• ${k}: ${v}`);
    }
    doc.moveDown(0.8);

    doc.fontSize(11).fillColor('#1E3A5F').text(`Records (showing up to 40 of ${(report.rows || []).length})`);
    doc.moveDown(0.3);
    for (const row of (report.rows || []).slice(0, 40)) {
      const label = row.trackingId || row.code || 'Record';
      const title = row.title || row.name || '';
      const meta = [row.category, row.department, row.priority, row.lifecycleStatus || row.condition]
        .filter(Boolean)
        .join(' | ');
      doc.fontSize(9).fillColor('#0F172A').text(`${label}: ${title}`);
      doc.fontSize(8).fillColor('#64748B').text(`   ${meta}`);
    }

    doc.end();
  });
}

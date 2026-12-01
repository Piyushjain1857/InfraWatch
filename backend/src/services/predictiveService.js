import { prisma } from '../utils/prisma.js';
import { getGeographicHotspots } from './geoService.js';
import { generateStructuredNarrative } from './aiService.js';
import { isFeatureEnabled } from './featureFlagService.js';

const CONDITION_WEIGHT = {
  GOOD: 10,
  FAIR: 25,
  POOR: 50,
  CRITICAL: 70,
  DECOMMISSIONED: 0,
};

export async function generatePredictiveMaintenanceInsights({ departmentId = null, userId = null } = {}) {
  const enabled = await isFeatureEnabled('feature_predictive_maintenance');
  if (!enabled) {
    return {
      enabled: false,
      disclaimer: 'Predictive maintenance intelligence is currently disabled via platform feature flags.',
      atRiskAssets: [],
      recurringHotspots: [],
      seasonalTrends: [],
      departmentPressure: [],
      aiNarrative: null,
    };
  }

  const sixMonthsAgo = new Date(Date.now() - 180 * 86400000);
  const now = new Date();

  const [assets, recentComplaints, departments, hotspots] = await Promise.all([
    prisma.infrastructureAsset.findMany({
      where: {
        condition: { not: 'DECOMMISSIONED' },
        ...(departmentId ? { departmentId } : {}),
      },
      include: {
        department: { select: { id: true, name: true } },
        ward: { select: { id: true, name: true } },
        complaints: {
          where: { createdAt: { gte: sixMonthsAgo }, deletedAt: null },
          select: { id: true, priority: true, status: true, createdAt: true },
        },
        maintenanceRecords: {
          orderBy: { performedAt: 'desc' },
          take: 5,
          select: { id: true, performedAt: true, maintenanceType: true },
        },
      },
      take: 150,
    }),
    prisma.complaint.findMany({
      where: {
        createdAt: { gte: sixMonthsAgo },
        deletedAt: null,
        ...(departmentId ? { departmentId } : {}),
      },
      select: {
        id: true,
        categoryId: true,
        departmentId: true,
        status: true,
        priority: true,
        slaBreachedAt: true,
        createdAt: true,
        category: { select: { name: true } },
      },
    }),
    prisma.department.findMany({
      where: { isActive: true, ...(departmentId ? { id: departmentId } : {}) },
      select: { id: true, name: true },
    }),
    getGeographicHotspots({ precision: 3, limit: 15, publicSafe: false }),
  ]);

  // Rule-based risk scoring per asset (strictly transparent heuristic, not a trained ML claim)
  const atRiskAssets = assets
    .map((asset) => {
      const conditionPts = CONDITION_WEIGHT[asset.condition] ?? 20;
      const complaintCount = asset.complaints.length;
      const openComplaints = asset.complaints.filter((c) => c.status !== 'RESOLVED').length;
      const incidentPts = Math.min(25, complaintCount * 7);
      const overdueMaintenance =
        asset.nextMaintenanceAt && asset.nextMaintenanceAt.getTime() < now.getTime();
      const maintenancePts = overdueMaintenance ? 15 : 0;
      const riskScore = Math.min(100, conditionPts + incidentPts + maintenancePts);

      const riskLevel =
        riskScore >= 75 ? 'CRITICAL' : riskScore >= 50 ? 'HIGH' : riskScore >= 30 ? 'MEDIUM' : 'LOW';

      const observationReasons = [
        `Observed condition: ${asset.condition}`,
        `${complaintCount} linked complaint(s) in past 180 days (${openComplaints} currently open)`,
        ...(overdueMaintenance ? ['Scheduled maintenance date has passed'] : []),
      ];

      return {
        id: asset.id,
        assetCode: asset.assetCode,
        name: asset.name,
        category: asset.category,
        condition: asset.condition,
        departmentName: asset.department?.name || 'Unassigned',
        wardName: asset.ward?.name || null,
        riskScore,
        riskLevel,
        historicalComplaints180d: complaintCount,
        openComplaints,
        nextMaintenanceAt: asset.nextMaintenanceAt,
        observationReasons,
        recommendedAction:
          riskScore >= 75
            ? 'Prioritize urgent structural/field inspection and preventive repair crew dispatch.'
            : riskScore >= 50
              ? 'Schedule preventive maintenance inspection within 7 days.'
              : 'Continue routine scheduled monitoring.',
      };
    })
    .sort((a, b) => b.riskScore - a.riskScore)
    .slice(0, 12);

  // Seasonal / monthly category trend observation
  const monthBuckets = new Map();
  for (const c of recentComplaints) {
    const key = `${c.createdAt.getUTCFullYear()}-${String(c.createdAt.getUTCMonth() + 1).padStart(2, '0')}`;
    const entry = monthBuckets.get(key) || { month: key, total: 0, critical: 0, breached: 0 };
    entry.total += 1;
    if (c.priority === 'CRITICAL') entry.critical += 1;
    if (c.slaBreachedAt) entry.breached += 1;
    monthBuckets.set(key, entry);
  }
  const seasonalTrends = Array.from(monthBuckets.values()).sort((a, b) =>
    a.month.localeCompare(b.month)
  );

  // Department workload pressure
  const departmentPressure = departments.map((d) => {
    const deptItems = recentComplaints.filter((c) => c.departmentId === d.id);
    const openCount = deptItems.filter((c) => c.status !== 'RESOLVED').length;
    const breachedCount = deptItems.filter((c) => Boolean(c.slaBreachedAt)).length;
    return {
      departmentId: d.id,
      departmentName: d.name,
      total180d: deptItems.length,
      openCount,
      breachedCount,
      pressureIndex: Math.min(100, openCount * 6 + breachedCount * 12),
    };
  });

  const topAssetNames = atRiskAssets
    .slice(0, 3)
    .map((a) => `${a.name} (score ${a.riskScore}/100)`)
    .join('; ');
  const fallbackNarrative =
    atRiskAssets.length > 0
      ? `Historical observation summary: ${atRiskAssets.length} monitored assets evaluated across ${recentComplaints.length} complaints from the past 180 days. Highest rule-based maintenance risk indicators appear on: ${topAssetNames}. These scores reflect observed incident frequency and asset condition and should guide scheduled human inspections rather than serve as failure forecasts.`
      : `Historical observation summary: ${recentComplaints.length} complaints analyzed over the past 180 days. Add infrastructure assets and inspections to deepen asset-level risk scoring.`;

  const aiSummary = await generateStructuredNarrative({
    feature: 'predictive_maintenance',
    userId,
    fallbackText: fallbackNarrative,
    prompt: `Summarize the following municipal infrastructure maintenance risk observations in 3 concise bullet points. Clearly distinguish historical observed counts from forward maintenance recommendations, and do NOT claim statistical prediction accuracy.\n\nData: ${JSON.stringify({
      complaintsAnalyzed180d: recentComplaints.length,
      topAtRiskAssets: atRiskAssets.slice(0, 5).map((a) => ({
        name: a.name,
        category: a.category,
        condition: a.condition,
        riskScore: a.riskScore,
        complaints180d: a.historicalComplaints180d,
      })),
      hotspotsCount: hotspots.length,
      departmentPressure,
    })}`,
  });

  return {
    enabled: true,
    methodologyNote:
      'Rule-based heuristic index combining observed asset condition, 180-day complaint frequency, and maintenance schedule status. Historical observations are explicitly separated from recommended inspection priorities.',
    atRiskAssets,
    recurringHotspots: hotspots,
    seasonalTrends,
    departmentPressure,
    aiNarrative: aiSummary.text,
    aiPowered: aiSummary.aiPowered,
  };
}

import { prisma } from '../utils/prisma.js';
import { findNearbyAssets, findNearbyComplaints } from './geoService.js';

const PRIORITY_BASE = {
  LOW: 12,
  MEDIUM: 20,
  HIGH: 28,
  CRITICAL: 36,
};

export function classifyPriorityScore(score) {
  if (score >= 76) return 'CRITICAL';
  if (score >= 51) return 'HIGH';
  if (score >= 26) return 'MEDIUM';
  return 'LOW';
}

/**
 * Transparent 0-100 Smart Priority Scoring Engine considering 8 operational dimensions.
 */
export async function computePriorityIntelligence({
  categoryDefaultPriority = 'MEDIUM',
  aiSeverity = null,
  supportCount = 0,
  createdAt = new Date(),
  description = '',
  latitude,
  longitude,
  departmentId = null,
  assetId = null,
  slaDueAt = null,
  excludeComplaintId = null,
}) {
  const severityKey = aiSeverity || categoryDefaultPriority || 'MEDIUM';
  const severityPoints = PRIORITY_BASE[severityKey] ?? 20; // max 36

  // Citizen supporters (up to 15 pts)
  const supportPoints = Math.min(15, Number(supportCount || 0) * 3);

  // Age pressure (up to 12 pts over 14 days for unresolved issues)
  const ageHours = Math.max(0, (Date.now() - new Date(createdAt).getTime()) / 3600000);
  const agePoints = Math.min(12, Math.round((ageHours / 336) * 12));

  // Safety hazard keywords in verified description / AI risk (up to 12 pts)
  const lower = String(description || '').toLowerCase();
  const safetyKeywords = ['collapse', 'live wire', 'exposed', 'accident', 'school', 'hospital', 'sinkhole', 'flood', 'spark', 'traffic'];
  const safetyHits = safetyKeywords.filter((kw) => lower.includes(kw)).length;
  const safetyPoints = Math.min(12, safetyHits * 4);

  // Nearby public facilities / critical assets within 250m (up to 10 pts)
  let facilityPoints = 0;
  let nearbyAssetCount = 0;
  if (Number.isFinite(latitude) && Number.isFinite(longitude)) {
    const assets = await findNearbyAssets({ latitude, longitude, radiusMeters: 250, limit: 5 }).catch(() => []);
    nearbyAssetCount = assets.length;
    if (assets.some((a) => a.condition === 'CRITICAL' || a.category === 'TRAFFIC_SIGNAL')) {
      facilityPoints = 10;
    } else if (assets.length > 0) {
      facilityPoints = 6;
    }
  }

  // Repeated infrastructure failures near same coordinates or asset (up to 10 pts)
  let recurringPoints = 0;
  let recurringNearbyCount = 0;
  if (assetId) {
    const assetFailures = await prisma.complaint.count({
      where: {
        assetId,
        ...(excludeComplaintId ? { id: { not: excludeComplaintId } } : {}),
      },
    });
    recurringNearbyCount = assetFailures;
    recurringPoints = Math.min(10, assetFailures * 4);
  } else if (Number.isFinite(latitude) && Number.isFinite(longitude)) {
    const nearby = await findNearbyComplaints({
      latitude,
      longitude,
      radiusMeters: 200,
      excludeComplaintId,
      lookbackDays: 90,
      limit: 10,
    }).catch(() => []);
    recurringNearbyCount = nearby.length;
    recurringPoints = Math.min(10, nearby.length * 3);
  }

  // Department open workload pressure (0 to 3 pts; lower penalty so backlog doesn't starve real severity)
  let workloadPoints = 0;
  if (departmentId) {
    const openDeptCount = await prisma.complaint.count({
      where: { departmentId, status: { not: 'RESOLVED' } },
    });
    workloadPoints = openDeptCount > 15 ? 3 : openDeptCount > 5 ? 2 : 0;
  }

  // Existing SLA deadline proximity (up to 5 pts)
  let slaPoints = 0;
  if (slaDueAt) {
    const remainingHours = (new Date(slaDueAt).getTime() - Date.now()) / 3600000;
    if (remainingHours <= 0) slaPoints = 5;
    else if (remainingHours <= 4) slaPoints = 4;
    else if (remainingHours <= 12) slaPoints = 2;
  }

  const totalScore = Math.max(
    1,
    Math.min(
      100,
      severityPoints +
        supportPoints +
        agePoints +
        safetyPoints +
        facilityPoints +
        recurringPoints +
        workloadPoints +
        slaPoints
    )
  );

  const recommendedPriority = classifyPriorityScore(totalScore);

  const reasons = [
    `Damage severity baseline (${severityKey}): +${severityPoints} pts`,
    ...(supportPoints > 0 ? [`Citizen support endorsements (${supportCount}): +${supportPoints} pts`] : []),
    ...(agePoints > 0 ? [`Open age factor (${Math.round(ageHours)}h): +${agePoints} pts`] : []),
    ...(safetyPoints > 0 ? [`Verified safety hazard indicators: +${safetyPoints} pts`] : []),
    ...(facilityPoints > 0 ? [`Proximity to ${nearbyAssetCount} municipal asset(s): +${facilityPoints} pts`] : []),
    ...(recurringPoints > 0 ? [`Repeated area/asset incidents (${recurringNearbyCount}): +${recurringPoints} pts`] : []),
    ...(workloadPoints > 0 ? [`Department active workload pressure: +${workloadPoints} pts`] : []),
    ...(slaPoints > 0 ? [`SLA deadline urgency: +${slaPoints} pts`] : []),
  ];

  return {
    score: totalScore,
    recommendedPriority,
    factors: {
      severityPoints,
      supportPoints,
      agePoints,
      safetyPoints,
      facilityPoints,
      recurringPoints,
      workloadPoints,
      slaPoints,
      reasons,
    },
  };
}

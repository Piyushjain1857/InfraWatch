import { prisma } from '../utils/prisma.js';
import { findNearbyComplaints } from './geoService.js';
import { computeHashSimilarity } from './storageService.js';
import { isFeatureEnabled } from './featureFlagService.js';

function tokenize(text = '') {
  return new Set(
    String(text || '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3)
  );
}

export function computeTextSimilarity(textA, textB) {
  const setA = tokenize(textA);
  const setB = tokenize(textB);
  if (setA.size === 0 || setB.size === 0) return 0;

  let intersection = 0;
  for (const word of setA) {
    if (setB.has(word)) intersection += 1;
  }
  const union = new Set([...setA, ...setB]).size;
  return union > 0 ? intersection / union : 0;
}

export async function getDuplicateSettings() {
  const rows = await prisma.systemSetting.findMany({
    where: { key: { in: ['duplicate_distance_meters', 'duplicate_time_window_days'] } },
  });
  const map = new Map(rows.map((r) => [r.key, r.value]));
  return {
    distanceMeters: Math.min(2000, Math.max(25, Number(map.get('duplicate_distance_meters') || 150))),
    lookbackDays: Math.min(365, Math.max(1, Number(map.get('duplicate_time_window_days') || 30))),
  };
}

export async function findDuplicateCandidates({
  latitude,
  longitude,
  categoryId = null,
  title = '',
  description = '',
  imageHashes = [],
  excludeComplaintId = null,
}) {
  const enabled = await isFeatureEnabled('feature_duplicate_detection');
  if (!enabled) {
    return { enabled: false, thresholdMeters: 150, candidates: [] };
  }

  const { distanceMeters, lookbackDays } = await getDuplicateSettings();
  const nearby = await findNearbyComplaints({
    latitude,
    longitude,
    radiusMeters: distanceMeters,
    excludeComplaintId,
    lookbackDays,
    limit: 20,
  });

  if (nearby.length === 0) {
    return { enabled: true, thresholdMeters: distanceMeters, candidates: [] };
  }

  const nearbyIds = nearby.map((n) => n.id);
  const [images, categories] = await Promise.all([
    prisma.complaintImage.findMany({
      where: { complaintId: { in: nearbyIds }, perceptualHash: { not: null } },
      select: { complaintId: true, perceptualHash: true },
    }),
    prisma.complaintCategory.findMany({
      select: { id: true, name: true },
    }),
  ]);

  const catNameById = new Map(categories.map((c) => [c.id, c.name]));
  const hashesByComplaint = new Map();
  for (const img of images) {
    const arr = hashesByComplaint.get(img.complaintId) || [];
    arr.push(img.perceptualHash);
    hashesByComplaint.set(img.complaintId, arr);
  }

  const inputText = `${title} ${description}`.trim();
  const candidates = [];

  for (const item of nearby) {
    if (['DUPLICATE', 'REJECTED', 'CANCELLED'].includes(item.lifecycleStatus)) {
      continue;
    }

    const reasons = [];
    const distRatio = Math.max(0, 1 - item.distanceMeters / distanceMeters);
    const geoScore = distRatio * 0.4;
    reasons.push(`Within ${Math.round(item.distanceMeters)}m (${distanceMeters}m PostGIS threshold)`);

    const sameCategory = Boolean(categoryId && item.categoryId === categoryId);
    const categoryScore = sameCategory ? 0.22 : 0;
    if (sameCategory) {
      reasons.push(`Same category: ${catNameById.get(item.categoryId) || 'Matching'}`);
    }

    const ageDays = Math.max(0, (Date.now() - new Date(item.createdAt).getTime()) / 86400000);
    const recencyScore = Math.max(0, 1 - ageDays / lookbackDays) * 0.1;
    if (ageDays <= 7) {
      reasons.push('Reported within the past 7 days');
    }

    const textSim = computeTextSimilarity(inputText, `${item.title} ${item.description}`);
    const textScore = textSim * 0.18;
    if (textSim >= 0.25) {
      reasons.push(`Similar description (${Math.round(textSim * 100)}% keyword overlap)`);
    }

    let bestImgSim = 0;
    const candidateHashes = hashesByComplaint.get(item.id) || [];
    for (const h1 of imageHashes) {
      for (const h2 of candidateHashes) {
        bestImgSim = Math.max(bestImgSim, computeHashSimilarity(h1, h2));
      }
    }
    const imageScore = bestImgSim * 0.1;
    if (bestImgSim >= 0.72) {
      reasons.push(`Visual similarity detected (${Math.round(bestImgSim * 100)}%)`);
    }

    const openBoost = item.status !== 'RESOLVED' ? 0.05 : 0;
    const similarityScore = Number(Math.min(1, geoScore + categoryScore + recencyScore + textScore + imageScore + openBoost).toFixed(2));

    if (similarityScore >= 0.4 || (sameCategory && item.distanceMeters <= 50)) {
      candidates.push({
        id: item.id,
        trackingId: item.trackingId,
        title: item.title,
        status: item.status,
        lifecycleStatus: item.lifecycleStatus,
        priority: item.priority,
        supportCount: Number(item.supportCount || 0),
        city: item.city,
        locality: item.locality,
        categoryName: catNameById.get(item.categoryId) || null,
        distanceMeters: item.distanceMeters,
        similarityScore,
        reasons,
        createdAt: item.createdAt,
      });
    }
  }

  candidates.sort((a, b) => b.similarityScore - a.similarityScore);
  return {
    enabled: true,
    thresholdMeters: distanceMeters,
    candidates: candidates.slice(0, 5),
  };
}

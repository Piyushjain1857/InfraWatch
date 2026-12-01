import { prisma } from '../utils/prisma.js';
import { notFound } from '../utils/errors.js';
import { sendSuccess } from '../utils/response.js';
import { generalizeCoordinates, getGeographicHotspots } from '../services/geoService.js';
import { getCachedJson, setCachedJson } from '../services/redisService.js';
import { getFeatureFlags } from '../services/featureFlagService.js';

export async function getPublicStats(_req, res, next) {
  try {
    const cached = await getCachedJson('public:stats');
    if (cached) {
      return sendSuccess(res, 200, 'Public statistics retrieved', cached);
    }

    const [
      totalComplaints,
      pendingComplaints,
      inProgressComplaints,
      resolvedComplaints,
      criticalComplaints,
      resolvedDurations,
      recentResolved,
      categories,
      publicSettingsRows,
      activeDepartmentsCount,
      wards,
      featureFlags,
    ] = await Promise.all([
      prisma.complaint.count({ where: { deletedAt: null } }),
      prisma.complaint.count({ where: { deletedAt: null, status: 'PENDING' } }),
      prisma.complaint.count({ where: { deletedAt: null, status: 'IN_PROGRESS' } }),
      prisma.complaint.count({ where: { deletedAt: null, status: 'RESOLVED' } }),
      prisma.complaint.count({ where: { deletedAt: null, priority: 'CRITICAL', status: { not: 'RESOLVED' } } }),
      prisma.complaint.findMany({
        where: { deletedAt: null, status: 'RESOLVED', resolvedAt: { not: null } },
        select: { createdAt: true, resolvedAt: true },
        take: 1000,
        orderBy: { resolvedAt: 'desc' },
      }),
      prisma.complaint.findMany({
        where: { deletedAt: null, status: 'RESOLVED' },
        orderBy: [{ resolvedAt: 'desc' }, { updatedAt: 'desc' }],
        take: 6,
        select: {
          id: true,
          trackingId: true,
          title: true,
          city: true,
          state: true,
          status: true,
          lifecycleStatus: true,
          priority: true,
          createdAt: true,
          resolvedAt: true,
          category: { select: { id: true, name: true, slug: true, iconName: true } },
          department: { select: { id: true, name: true } },
          feedback: { select: { rating: true } },
        },
      }),
      prisma.complaintCategory.findMany({
        where: { isActive: true },
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        select: {
          id: true,
          name: true,
          slug: true,
          description: true,
          iconName: true,
          defaultPriority: true,
          _count: { select: { complaints: true } },
        },
      }),
      prisma.systemSetting.findMany({
        where: { isPublic: true },
        select: { key: true, value: true },
      }),
      prisma.department.count({ where: { isActive: true } }),
      prisma.ward.findMany({
        where: { isActive: true },
        select: {
          id: true,
          name: true,
          code: true,
          _count: { select: { complaints: true } },
        },
      }),
      getFeatureFlags(),
    ]);

    let avgResolutionHours = 0;
    if (resolvedDurations.length > 0) {
      const totalHours = resolvedDurations.reduce((acc, item) => {
        const diffMs = item.resolvedAt.getTime() - item.createdAt.getTime();
        return acc + Math.max(0, diffMs / (1000 * 60 * 60));
      }, 0);
      avgResolutionHours = Number((totalHours / resolvedDurations.length).toFixed(1));
    }

    const resolutionRate =
      totalComplaints > 0 ? Number(((resolvedComplaints / totalComplaints) * 100).toFixed(1)) : 0;

    const settings = {};
    for (const row of publicSettingsRows) {
      settings[row.key] = row.value;
    }

    const payload = {
      stats: {
        totalComplaints,
        pendingComplaints,
        inProgressComplaints,
        resolvedComplaints,
        criticalComplaints,
        resolutionRate,
        avgResolutionHours,
        activeCategoriesCount: categories.length,
        activeDepartmentsCount,
      },
      categories: categories.map((c) => ({
        id: c.id,
        name: c.name,
        slug: c.slug,
        description: c.description,
        iconName: c.iconName,
        defaultPriority: c.defaultPriority,
        complaintCount: c._count.complaints,
      })),
      recentResolved,
      wards: wards.map((w) => ({ id: w.id, name: w.name, code: w.code, complaintCount: w._count.complaints })),
      settings,
      featureFlags,
    };

    await setCachedJson('public:stats', payload, 30);
    return sendSuccess(res, 200, 'Public statistics retrieved', payload);
  } catch (err) {
    return next(err);
  }
}

export async function getPublicTransparencyPortal(_req, res, next) {
  try {
    const [hotspots, wards, departmentStats, categoryStats] = await Promise.all([
      getGeographicHotspots({ precision: 3, limit: 25, publicSafe: true }),
      prisma.ward.findMany({
        where: { isActive: true },
        include: {
          complaints: {
            where: { deletedAt: null },
            select: { status: true },
          },
        },
      }),
      prisma.department.findMany({
        where: { isActive: true },
        include: {
          complaints: {
            where: { deletedAt: null },
            select: { status: true, slaBreachedAt: true },
          },
        },
      }),
      prisma.complaintCategory.findMany({
        where: { isActive: true },
        include: {
          complaints: {
            where: { deletedAt: null },
            select: { status: true },
          },
        },
      }),
    ]);

    return sendSuccess(res, 200, 'Public transparency insights retrieved', {
      hotspots,
      wardPerformance: wards.map((w) => {
        const total = w.complaints.length;
        const resolved = w.complaints.filter((c) => c.status === 'RESOLVED').length;
        return {
          id: w.id,
          name: w.name,
          code: w.code,
          total,
          resolved,
          resolutionRate: total > 0 ? Number(((resolved / total) * 100).toFixed(1)) : 0,
        };
      }),
      departmentPerformance: departmentStats.map((d) => {
        const total = d.complaints.length;
        const resolved = d.complaints.filter((c) => c.status === 'RESOLVED').length;
        const breached = d.complaints.filter((c) => Boolean(c.slaBreachedAt)).length;
        return {
          id: d.id,
          name: d.name,
          total,
          resolved,
          slaComplianceRate: total > 0 ? Number((((total - breached) / total) * 100).toFixed(1)) : 100,
        };
      }),
      categoryDistribution: categoryStats.map((c) => ({
        id: c.id,
        name: c.name,
        total: c.complaints.length,
        resolved: c.complaints.filter((item) => item.status === 'RESOLVED').length,
      })),
    });
  } catch (err) {
    return next(err);
  }
}

export async function trackComplaintPublic(req, res, next) {
  try {
    const trackingId = String(req.params.trackingId || '').trim().toUpperCase();
    if (!trackingId) {
      throw notFound('Complaint tracking ID is required');
    }

    const complaint = await prisma.complaint.findUnique({
      where: { trackingId },
      select: {
        id: true,
        trackingId: true,
        title: true,
        status: true,
        lifecycleStatus: true,
        priority: true,
        supportCount: true,
        city: true,
        state: true,
        locality: true,
        createdAt: true,
        updatedAt: true,
        resolvedAt: true,
        category: { select: { id: true, name: true, iconName: true } },
        department: { select: { id: true, name: true } },
        ward: { select: { id: true, name: true, code: true } },
        statusHistory: {
          orderBy: { createdAt: 'asc' },
          select: {
            id: true,
            fromStatus: true,
            toStatus: true,
            fromLifecycleStatus: true,
            toLifecycleStatus: true,
            note: true,
            createdAt: true,
          },
        },
        remarks: {
          where: { isPublic: true },
          orderBy: { createdAt: 'asc' },
          select: {
            id: true,
            content: true,
            isResolutionRemark: true,
            createdAt: true,
          },
        },
      },
    });

    if (!complaint) {
      throw notFound(`No complaint found with tracking ID "${trackingId}"`);
    }

    return sendSuccess(res, 200, 'Complaint status retrieved', {
      complaint,
      privacyNotice:
        'Public tracking excludes citizen personal details, exact house addresses, and unredacted evidence photographs. Sign in to view full authorized records.',
    });
  } catch (err) {
    return next(err);
  }
}

export async function getPublicMapMarkers(req, res, next) {
  try {
    const status = req.query.status && ['PENDING', 'IN_PROGRESS', 'RESOLVED'].includes(req.query.status)
      ? req.query.status
      : undefined;
    const categoryId = req.query.categoryId || undefined;

    const [markers, hotspots] = await Promise.all([
      prisma.complaint.findMany({
        where: {
          deletedAt: null,
          ...(status ? { status } : {}),
          ...(categoryId ? { categoryId } : {}),
        },
        orderBy: { createdAt: 'desc' },
        take: 300,
        select: {
          id: true,
          trackingId: true,
          title: true,
          status: true,
          lifecycleStatus: true,
          priority: true,
          supportCount: true,
          city: true,
          locality: true,
          latitude: true,
          longitude: true,
          createdAt: true,
          category: { select: { id: true, name: true } },
        },
      }),
      getGeographicHotspots({ precision: 3, limit: 30, publicSafe: true }),
    ]);

    return sendSuccess(res, 200, 'Public infrastructure map markers retrieved', {
      markers: markers.map((m) => {
        const approx = generalizeCoordinates(m.latitude, m.longitude);
        return {
          ...m,
          latitude: approx.latitude,
          longitude: approx.longitude,
          locationGeneralized: true,
        };
      }),
      hotspots,
    });
  } catch (err) {
    return next(err);
  }
}

export async function getPublicAssetByQrToken(req, res, next) {
  try {
    const { qrToken } = req.params;
    const asset = await prisma.infrastructureAsset.findUnique({
      where: { qrToken },
      select: {
        id: true,
        assetCode: true,
        name: true,
        category: true,
        condition: true,
        address: true,
        latitude: true,
        longitude: true,
        department: { select: { id: true, name: true } },
        ward: { select: { id: true, name: true, code: true } },
        _count: { select: { complaints: true } },
      },
    });
    if (!asset) {
      throw notFound('Infrastructure asset QR code not recognized');
    }
    return sendSuccess(res, 200, 'Asset public details retrieved', { asset });
  } catch (err) {
    return next(err);
  }
}

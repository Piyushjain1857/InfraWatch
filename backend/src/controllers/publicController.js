import { prisma } from '../utils/prisma.js';
import { notFound } from '../utils/errors.js';
import { sendSuccess } from '../utils/response.js';

export async function getPublicStats(_req, res, next) {
  try {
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
    ] = await Promise.all([
      prisma.complaint.count(),
      prisma.complaint.count({ where: { status: 'PENDING' } }),
      prisma.complaint.count({ where: { status: 'IN_PROGRESS' } }),
      prisma.complaint.count({ where: { status: 'RESOLVED' } }),
      prisma.complaint.count({ where: { priority: 'CRITICAL', status: { not: 'RESOLVED' } } }),
      prisma.complaint.findMany({
        where: { status: 'RESOLVED', resolvedAt: { not: null } },
        select: { createdAt: true, resolvedAt: true },
        take: 1000,
        orderBy: { resolvedAt: 'desc' },
      }),
      prisma.complaint.findMany({
        where: { status: 'RESOLVED' },
        orderBy: [{ resolvedAt: 'desc' }, { updatedAt: 'desc' }],
        take: 6,
        select: {
          id: true,
          trackingId: true,
          title: true,
          city: true,
          state: true,
          status: true,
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

    return sendSuccess(res, 200, 'Public statistics retrieved', {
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
      settings,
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
        priority: true,
        city: true,
        state: true,
        locality: true,
        createdAt: true,
        updatedAt: true,
        resolvedAt: true,
        category: { select: { id: true, name: true, iconName: true } },
        department: { select: { id: true, name: true } },
        statusHistory: {
          orderBy: { createdAt: 'asc' },
          select: {
            id: true,
            fromStatus: true,
            toStatus: true,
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

    return sendSuccess(res, 200, 'Complaint status retrieved', { complaint });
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

    const markers = await prisma.complaint.findMany({
      where: {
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
        priority: true,
        city: true,
        locality: true,
        latitude: true,
        longitude: true,
        createdAt: true,
        category: { select: { id: true, name: true } },
      },
    });

    return sendSuccess(res, 200, 'Public infrastructure map markers retrieved', { markers });
  } catch (err) {
    return next(err);
  }
}

import { prisma } from '../utils/prisma.js';
import { badRequest, forbidden, notFound } from '../utils/errors.js';
import { escapeCsvCell, sendSuccess } from '../utils/response.js';
import {
  emitNotifications,
  notifyCriticalPriority,
  notifyDepartmentAssigned,
  notifyPublicRemark,
} from '../services/notificationService.js';
import { recordAuditLog } from '../services/auditService.js';
import { deleteStoredImages, storeProcessedImages } from '../services/storageService.js';
import {
  resolveSimplifiedTransition,
  transitionComplaintLifecycle,
} from '../services/lifecycleService.js';
import { findNearbyComplaints, getGeographicHotspots } from '../services/geoService.js';
import { matchSlaPolicy } from '../services/slaService.js';
import { emitComplaintRealtimeEvent } from '../services/socketService.js';
import { getCachedJson, invalidateCachePrefix, setCachedJson } from '../services/redisService.js';

function scopeWhereForUser(user) {
  if (user?.role === 'DEPARTMENT_MANAGER') {
    if (!user.departmentId) {
      return { id: '00000000-0000-0000-0000-000000000000' };
    }
    return { departmentId: user.departmentId };
  }
  return {};
}

function assertDepartmentAccess(user, complaint) {
  if (user.role === 'DEPARTMENT_MANAGER') {
    if (!user.departmentId || complaint.departmentId !== user.departmentId) {
      throw forbidden('Department managers can only manage complaints assigned to their department');
    }
  }
}

function buildAdminFilterWhere(query, user) {
  const where = {
    deletedAt: null,
    ...scopeWhereForUser(user),
  };
  if (query.status) where.status = query.status;
  if (query.lifecycleStatus) where.lifecycleStatus = query.lifecycleStatus;
  if (query.priority) where.priority = query.priority;
  if (query.categoryId) where.categoryId = query.categoryId;
  if (query.departmentId && user?.role !== 'DEPARTMENT_MANAGER') where.departmentId = query.departmentId;
  if (query.wardId) where.wardId = query.wardId;
  if (query.zoneId) where.zoneId = query.zoneId;
  if (query.assetId) where.assetId = query.assetId;
  if (query.overdueOnly) {
    where.status = { not: 'RESOLVED' };
    where.slaDueAt = { lt: new Date() };
  }
  if (query.city) {
    where.city = { contains: query.city, mode: 'insensitive' };
  }
  if (query.dateFrom || query.dateTo) {
    where.createdAt = {};
    if (query.dateFrom) where.createdAt.gte = new Date(query.dateFrom);
    if (query.dateTo) {
      const end = new Date(query.dateTo);
      end.setUTCHours(23, 59, 59, 999);
      where.createdAt.lte = end;
    }
  }
  if (query.search) {
    where.OR = [
      { trackingId: { contains: query.search, mode: 'insensitive' } },
      { title: { contains: query.search, mode: 'insensitive' } },
      { description: { contains: query.search, mode: 'insensitive' } },
      { city: { contains: query.search, mode: 'insensitive' } },
      { locality: { contains: query.search, mode: 'insensitive' } },
      { citizen: { fullName: { contains: query.search, mode: 'insensitive' } } },
    ];
  }
  return where;
}

export async function listAdminComplaints(req, res, next) {
  try {
    const query = req.validatedQuery;
    const where = buildAdminFilterWhere(query, req.user);
    const skip = (query.page - 1) * query.limit;

    const [complaints, total] = await Promise.all([
      prisma.complaint.findMany({
        where,
        orderBy: { [query.sortBy]: query.sortOrder },
        skip,
        take: query.limit,
        select: {
          id: true,
          trackingId: true,
          title: true,
          status: true,
          lifecycleStatus: true,
          priority: true,
          priorityScore: true,
          supportCount: true,
          slaDueAt: true,
          slaBreachedAt: true,
          escalationLevel: true,
          state: true,
          city: true,
          locality: true,
          latitude: true,
          longitude: true,
          isDemoData: true,
          resolvedAt: true,
          createdAt: true,
          updatedAt: true,
          citizen: { select: { id: true, fullName: true, email: true } },
          category: { select: { id: true, name: true, iconName: true } },
          department: { select: { id: true, name: true } },
          ward: { select: { id: true, name: true, code: true } },
          _count: { select: { images: true, remarks: true, workOrders: true } },
        },
      }),
      prisma.complaint.count({ where }),
    ]);

    return sendSuccess(
      res,
      200,
      'Complaints retrieved',
      { complaints },
      {
        pagination: {
          page: query.page,
          limit: query.limit,
          total,
          totalPages: Math.max(1, Math.ceil(total / query.limit)),
        },
      }
    );
  } catch (err) {
    return next(err);
  }
}

export async function getAdminMapComplaints(req, res, next) {
  try {
    const query = req.validatedQuery;
    const where = buildAdminFilterWhere(query, req.user);

    const lat = req.query.latitude ? Number(req.query.latitude) : null;
    const lng = req.query.longitude ? Number(req.query.longitude) : null;
    const radiusMeters = req.query.radiusMeters ? Number(req.query.radiusMeters) : null;

    let nearbyIds = null;
    if (Number.isFinite(lat) && Number.isFinite(lng) && Number.isFinite(radiusMeters)) {
      const nearbyRows = await findNearbyComplaints({
        latitude: lat,
        longitude: lng,
        radiusMeters,
        lookbackDays: 365,
        limit: 500,
      });
      nearbyIds = nearbyRows.map((r) => r.id);
      where.id = { in: nearbyIds };
    }

    const [complaints, hotspots, assets, wards] = await Promise.all([
      prisma.complaint.findMany({
        where,
        orderBy: [{ priorityScore: 'desc' }, { createdAt: 'desc' }],
        take: 1000,
        select: {
          id: true,
          trackingId: true,
          title: true,
          status: true,
          lifecycleStatus: true,
          priority: true,
          priorityScore: true,
          supportCount: true,
          slaDueAt: true,
          slaBreachedAt: true,
          city: true,
          locality: true,
          state: true,
          latitude: true,
          longitude: true,
          createdAt: true,
          category: { select: { id: true, name: true } },
          department: { select: { id: true, name: true } },
          ward: { select: { id: true, name: true, code: true } },
        },
      }),
      getGeographicHotspots({ precision: 3, limit: 40, publicSafe: false }),
      prisma.infrastructureAsset.findMany({
        where: req.user.role === 'DEPARTMENT_MANAGER' && req.user.departmentId
          ? { departmentId: req.user.departmentId }
          : {},
        take: 300,
        select: {
          id: true,
          assetCode: true,
          name: true,
          category: true,
          condition: true,
          latitude: true,
          longitude: true,
          address: true,
        },
      }),
      prisma.ward.findMany({
        where: { isActive: true },
        select: { id: true, name: true, code: true, centerLat: true, centerLng: true, radiusMeters: true, boundaryGeoJson: true },
      }),
    ]);

    return sendSuccess(res, 200, 'Map intelligence layers retrieved', {
      complaints,
      hotspots,
      assets,
      wards,
    });
  } catch (err) {
    return next(err);
  }
}

export async function updateComplaintLifecycle(req, res, next) {
  try {
    const { id } = req.params;
    const { lifecycleStatus, remark } = req.body;

    const existing = await prisma.complaint.findUnique({ where: { id } });
    if (!existing || existing.deletedAt) {
      throw notFound('Complaint not found');
    }
    assertDepartmentAccess(req.user, existing);

    const { updatedComplaint, notifications } = await prisma.$transaction(async (tx) => {
      return transitionComplaintLifecycle(tx, {
        complaint: existing,
        toLifecycleStatus: lifecycleStatus,
        actorId: req.user.id,
        note: remark,
        req,
      });
    });

    emitNotifications(notifications);
    emitComplaintRealtimeEvent('complaint:updated', updatedComplaint);
    invalidateCachePrefix('public:');
    invalidateCachePrefix('dashboard:');

    return sendSuccess(res, 200, 'Complaint lifecycle status updated', { complaint: updatedComplaint });
  } catch (err) {
    return next(err);
  }
}

export async function updateComplaintStatus(req, res, next) {
  try {
    const { id } = req.params;
    const { status, remark } = req.body;

    const existing = await prisma.complaint.findUnique({ where: { id } });
    if (!existing || existing.deletedAt) {
      throw notFound('Complaint not found');
    }
    assertDepartmentAccess(req.user, existing);

    if (existing.status === status && !remark?.trim()) {
      throw badRequest(`Complaint is already marked as ${status.replace('_', ' ')}`);
    }

    const targetLifecycle = resolveSimplifiedTransition(existing.lifecycleStatus || 'SUBMITTED', status);
    if (!targetLifecycle) {
      if (existing.lifecycleStatus === 'RESOLVED' && status === 'IN_PROGRESS') {
        throw badRequest('Resolved complaints cannot move directly to In Progress; reopen first.', null, 'INVALID_STATUS_TRANSITION');
      }
      throw badRequest(`Complaint cannot transition from ${existing.lifecycleStatus} to ${status}`, null, 'INVALID_STATUS_TRANSITION');
    }

    const { updatedComplaint, notifications } = await prisma.$transaction(async (tx) => {
      return transitionComplaintLifecycle(tx, {
        complaint: existing,
        toLifecycleStatus: targetLifecycle,
        actorId: req.user.id,
        note: remark,
        allowSimplifiedShortcut: true,
        req,
      });
    });

    emitNotifications(notifications);
    emitComplaintRealtimeEvent('complaint:updated', updatedComplaint);
    invalidateCachePrefix('public:');
    invalidateCachePrefix('dashboard:');

    return sendSuccess(res, 200, 'Complaint status updated', { complaint: updatedComplaint });
  } catch (err) {
    return next(err);
  }
}

export async function bulkUpdateComplaintStatus(req, res, next) {
  try {
    const { complaintIds, status, remark } = req.body;
    const uniqueIds = [...new Set(complaintIds)];

    const complaints = await prisma.complaint.findMany({
      where: {
        id: { in: uniqueIds },
        deletedAt: null,
        ...scopeWhereForUser(req.user),
      },
    });

    if (complaints.length === 0) {
      throw notFound('No matching complaints found for bulk update');
    }

    const notifications = [];
    const updatedList = [];

    await prisma.$transaction(async (tx) => {
      for (const comp of complaints) {
        const targetLifecycle =
          resolveSimplifiedTransition(comp.lifecycleStatus || 'SUBMITTED', status) ||
          (status === 'RESOLVED' ? 'RESOLVED' : status === 'IN_PROGRESS' ? 'IN_PROGRESS' : 'UNDER_REVIEW');

        const resLc = await transitionComplaintLifecycle(tx, {
          complaint: comp,
          toLifecycleStatus: targetLifecycle,
          actorId: req.user.id,
          note: remark?.trim() || `Bulk status update to ${status.replace('_', ' ')}`,
          allowSimplifiedShortcut: true,
          req,
        });
        updatedList.push(resLc.updatedComplaint);
        notifications.push(...resLc.notifications);
      }

      await recordAuditLog(tx, {
        actorId: req.user.id,
        action: 'COMPLAINT_BULK_STATUS_UPDATED',
        entityType: 'Complaint',
        entityId: uniqueIds.join(',').slice(0, 100),
        details: {
          count: complaints.length,
          trackingIds: complaints.map((c) => c.trackingId),
          toStatus: status,
        },
        req,
      });
    });

    emitNotifications(notifications);
    for (const c of updatedList) {
      emitComplaintRealtimeEvent('complaint:updated', c);
    }
    invalidateCachePrefix('public:');
    invalidateCachePrefix('dashboard:');

    return sendSuccess(res, 200, `Updated ${complaints.length} complaints`, {
      updatedCount: complaints.length,
    });
  } catch (err) {
    return next(err);
  }
}

export async function updateComplaintPriority(req, res, next) {
  try {
    const { id } = req.params;
    const { priority, note, reason } = req.body;
    const effectiveReason = (reason || note || '').trim();

    const existing = await prisma.complaint.findUnique({ where: { id } });
    if (!existing || existing.deletedAt) {
      throw notFound('Complaint not found');
    }
    assertDepartmentAccess(req.user, existing);

    const isOverridingRecommendation =
      existing.aiRecommendedPriority && existing.aiRecommendedPriority !== priority;
    if (isOverridingRecommendation && effectiveReason.length < 3 && reason) {
      throw badRequest('Provide justification when overriding recommended priority');
    }

    const slaPolicy = await matchSlaPolicy({
      categoryId: existing.categoryId,
      departmentId: existing.departmentId,
      priority,
    });
    const nextSlaDueAt = slaPolicy
      ? new Date(existing.createdAt.getTime() + slaPolicy.resolutionTargetMinutes * 60000)
      : existing.slaDueAt;

    const { updated, notifications } = await prisma.$transaction(async (tx) => {
      const updatedComplaint = await tx.complaint.update({
        where: { id },
        data: {
          priority,
          slaPolicyId: slaPolicy?.id || existing.slaPolicyId,
          slaDueAt: nextSlaDueAt,
          ...(effectiveReason
            ? {
                priorityOverriddenById: req.user.id,
                priorityOverrideReason: effectiveReason,
              }
            : {}),
        },
        include: {
          category: { select: { id: true, name: true } },
          department: { select: { id: true, name: true } },
        },
      });

      let notes = [];
      if (priority === 'CRITICAL' && existing.priority !== 'CRITICAL') {
        notes = await notifyCriticalPriority(tx, updatedComplaint);
      }

      await recordAuditLog(tx, {
        actorId: req.user.id,
        action: 'COMPLAINT_PRIORITY_UPDATED',
        entityType: 'Complaint',
        entityId: id,
        details: {
          trackingId: existing.trackingId,
          fromPriority: existing.priority,
          toPriority: priority,
          recommendedPriority: existing.aiRecommendedPriority,
          reason: effectiveReason || null,
        },
        req,
      });

      return { updated: updatedComplaint, notifications: notes };
    });

    emitNotifications(notifications);
    emitComplaintRealtimeEvent('complaint:updated', updated);
    invalidateCachePrefix('dashboard:');

    return sendSuccess(res, 200, 'Complaint priority updated', { complaint: updated });
  } catch (err) {
    return next(err);
  }
}

export async function assignComplaintDepartment(req, res, next) {
  try {
    const { id } = req.params;
    const { departmentId, note } = req.body;

    const existing = await prisma.complaint.findUnique({ where: { id } });
    if (!existing || existing.deletedAt) {
      throw notFound('Complaint not found');
    }

    let department = null;
    if (departmentId) {
      department = await prisma.department.findUnique({ where: { id: departmentId } });
      if (!department || !department.isActive) {
        throw badRequest('Selected department is invalid or inactive');
      }
    }

    const { updated, notifications } = await prisma.$transaction(async (tx) => {
      const updatedComplaint = await tx.complaint.update({
        where: { id },
        data: { departmentId: department ? department.id : null },
        include: {
          category: { select: { id: true, name: true } },
          department: { select: { id: true, name: true } },
        },
      });

      if (note?.trim()) {
        await tx.complaintRemark.create({
          data: {
            complaintId: id,
            authorId: req.user.id,
            content: note.trim(),
            isPublic: true,
          },
        });
      }

      const notes = await notifyDepartmentAssigned(tx, updatedComplaint, department);

      await recordAuditLog(tx, {
        actorId: req.user.id,
        action: 'COMPLAINT_DEPARTMENT_ASSIGNED',
        entityType: 'Complaint',
        entityId: id,
        details: {
          trackingId: existing.trackingId,
          departmentId: department?.id || null,
          departmentName: department?.name || null,
        },
        req,
      });

      return { updated: updatedComplaint, notifications: notes };
    });

    emitNotifications(notifications);
    emitComplaintRealtimeEvent('complaint:updated', updated);
    invalidateCachePrefix('dashboard:');

    return sendSuccess(res, 200, 'Department assignment updated', { complaint: updated });
  } catch (err) {
    return next(err);
  }
}

export async function addComplaintRemark(req, res, next) {
  try {
    const { id } = req.params;
    const { content, isPublic } = req.body;

    const existing = await prisma.complaint.findUnique({ where: { id } });
    if (!existing || existing.deletedAt) {
      throw notFound('Complaint not found');
    }
    assertDepartmentAccess(req.user, existing);

    const { remark, notifications } = await prisma.$transaction(async (tx) => {
      const createdRemark = await tx.complaintRemark.create({
        data: {
          complaintId: id,
          authorId: req.user.id,
          content,
          isPublic,
          isResolutionRemark: false,
        },
        include: {
          author: { select: { id: true, fullName: true, role: true } },
        },
      });

      const notes = isPublic ? await notifyPublicRemark(tx, existing, content) : [];

      await recordAuditLog(tx, {
        actorId: req.user.id,
        action: 'COMPLAINT_REMARK_ADDED',
        entityType: 'ComplaintRemark',
        entityId: createdRemark.id,
        details: { complaintId: id, trackingId: existing.trackingId, isPublic },
        req,
      });

      return { remark: createdRemark, notifications: notes };
    });

    emitNotifications(notifications);
    return sendSuccess(res, 201, 'Remark added', { remark });
  } catch (err) {
    return next(err);
  }
}

export async function uploadResolutionImages(req, res, next) {
  let storedFiles = [];
  try {
    const { id } = req.params;
    const existing = await prisma.complaint.findUnique({
      where: { id },
      include: {
        _count: { select: { images: { where: { imageType: 'RESOLUTION_EVIDENCE' } } } },
      },
    });

    if (!existing || existing.deletedAt) {
      throw notFound('Complaint not found');
    }
    assertDepartmentAccess(req.user, existing);

    const files = req.files || [];
    if (files.length === 0) {
      throw badRequest('Please select at least one image to upload');
    }

    if (existing._count.images + files.length > 5) {
      throw badRequest('Maximum of 5 resolution evidence photographs allowed per complaint');
    }

    storedFiles = await storeProcessedImages(files);

    const images = await prisma.$transaction(async (tx) => {
      const createdImages = [];
      for (const file of storedFiles) {
        const img = await tx.complaintImage.create({
          data: {
            complaintId: id,
            uploadedById: req.user.id,
            imageType: 'RESOLUTION_EVIDENCE',
            storageKey: file.storageKey,
            mimeType: file.mimeType,
            byteSize: file.byteSize,
            width: file.width,
            height: file.height,
            perceptualHash: file.perceptualHash,
            storageProvider: file.storageProvider,
          },
          select: {
            id: true,
            imageType: true,
            mimeType: true,
            byteSize: true,
            createdAt: true,
          },
        });
        createdImages.push(img);
      }

      await recordAuditLog(tx, {
        actorId: req.user.id,
        action: 'RESOLUTION_IMAGES_UPLOADED',
        entityType: 'Complaint',
        entityId: id,
        details: { trackingId: existing.trackingId, count: createdImages.length },
        req,
      });

      return createdImages;
    });

    return sendSuccess(res, 201, 'Resolution evidence uploaded', { images });
  } catch (err) {
    if (storedFiles.length > 0) {
      await deleteStoredImages(storedFiles).catch(() => {});
    }
    return next(err);
  }
}

export async function listDuplicateReviews(req, res, next) {
  try {
    const status = req.query.status || 'PENDING_REVIEW';
    const duplicates = await prisma.complaintDuplicate.findMany({
      where: status === 'ALL' ? {} : { status },
      orderBy: [{ similarityScore: 'desc' }, { createdAt: 'desc' }],
      take: 100,
      include: {
        sourceComplaint: {
          select: {
            id: true,
            trackingId: true,
            title: true,
            status: true,
            lifecycleStatus: true,
            city: true,
            locality: true,
            createdAt: true,
            category: { select: { name: true } },
          },
        },
        targetComplaint: {
          select: {
            id: true,
            trackingId: true,
            title: true,
            status: true,
            lifecycleStatus: true,
            city: true,
            locality: true,
            supportCount: true,
            createdAt: true,
            category: { select: { name: true } },
          },
        },
        reviewedBy: { select: { id: true, fullName: true } },
      },
    });
    return sendSuccess(res, 200, 'Duplicate review queue retrieved', { duplicates });
  } catch (err) {
    return next(err);
  }
}

export async function reviewDuplicateCandidate(req, res, next) {
  try {
    const { id } = req.params;
    const { status, reviewNote } = req.body;

    const record = await prisma.complaintDuplicate.findUnique({
      where: { id },
      include: { sourceComplaint: true, targetComplaint: true },
    });
    if (!record) {
      throw notFound('Duplicate review record not found');
    }

    const updated = await prisma.$transaction(async (tx) => {
      const saved = await tx.complaintDuplicate.update({
        where: { id },
        data: {
          status,
          reviewNote,
          reviewedById: req.user.id,
          reviewedAt: new Date(),
        },
      });

      if (
        status === 'CONFIRMED_DUPLICATE' &&
        !['DUPLICATE', 'RESOLVED', 'CANCELLED'].includes(record.sourceComplaint.lifecycleStatus)
      ) {
        await transitionComplaintLifecycle(tx, {
          complaint: record.sourceComplaint,
          toLifecycleStatus: 'DUPLICATE',
          actorId: req.user.id,
          note: `Confirmed duplicate of ${record.targetComplaint.trackingId}. ${reviewNote}`,
          allowSimplifiedShortcut: true,
          req,
        });
      }

      await recordAuditLog(tx, {
        actorId: req.user.id,
        action: 'DUPLICATE_CANDIDATE_REVIEWED',
        entityType: 'ComplaintDuplicate',
        entityId: id,
        details: {
          status,
          sourceTrackingId: record.sourceComplaint.trackingId,
          targetTrackingId: record.targetComplaint.trackingId,
          reviewNote,
        },
        req,
      });

      return saved;
    });

    invalidateCachePrefix('dashboard:');
    return sendSuccess(res, 200, 'Duplicate candidate reviewed', { duplicate: updated });
  } catch (err) {
    return next(err);
  }
}

export async function reviewAiAnalysisHandler(req, res, next) {
  try {
    const { id } = req.params;
    const { reviewStatus, reviewNote } = req.body;

    const analysis = await prisma.aIAnalysis.findUnique({ where: { id } });
    if (!analysis) {
      throw notFound('AI analysis record not found');
    }

    const updated = await prisma.$transaction(async (tx) => {
      const saved = await tx.aIAnalysis.update({
        where: { id },
        data: {
          humanReviewed: true,
          reviewStatus,
          reviewNote: reviewNote || null,
          reviewedById: req.user.id,
          reviewedAt: new Date(),
        },
      });

      await recordAuditLog(tx, {
        actorId: req.user.id,
        action: 'AI_ANALYSIS_REVIEWED',
        entityType: 'AIAnalysis',
        entityId: id,
        details: { reviewStatus, complaintId: analysis.complaintId },
        req,
      });

      return saved;
    });

    return sendSuccess(res, 200, 'AI recommendation review recorded', { analysis: updated });
  } catch (err) {
    return next(err);
  }
}

export async function getAdminDashboard(req, res, next) {
  try {
    const cacheKey = `dashboard:summary:${req.user.role}:${req.user.departmentId || 'all'}`;
    const cached = await getCachedJson(cacheKey);
    if (cached) {
      return sendSuccess(res, 200, 'Dashboard statistics retrieved', cached);
    }

    const scope = { deletedAt: null, ...scopeWhereForUser(req.user) };
    const startOfToday = new Date();
    startOfToday.setUTCHours(0, 0, 0, 0);
    const now = new Date();

    const [
      totalComplaints,
      pendingComplaints,
      inProgressComplaints,
      resolvedComplaints,
      criticalComplaints,
      complaintsToday,
      overdueComplaints,
      slaTrackedTotal,
      slaBreachedTotal,
      activeWorkOrdersCount,
      activeFieldWorkersCount,
      pendingDuplicatesCount,
      pendingAiReviewsCount,
      resolvedTimestamps,
      recentCritical,
      liveFeed,
    ] = await Promise.all([
      prisma.complaint.count({ where: scope }),
      prisma.complaint.count({ where: { ...scope, status: 'PENDING' } }),
      prisma.complaint.count({ where: { ...scope, status: 'IN_PROGRESS' } }),
      prisma.complaint.count({ where: { ...scope, status: 'RESOLVED' } }),
      prisma.complaint.count({ where: { ...scope, priority: 'CRITICAL', status: { not: 'RESOLVED' } } }),
      prisma.complaint.count({ where: { ...scope, createdAt: { gte: startOfToday } } }),
      prisma.complaint.count({
        where: { ...scope, status: { not: 'RESOLVED' }, slaDueAt: { lt: now } },
      }),
      prisma.complaint.count({ where: { ...scope, slaDueAt: { not: null } } }),
      prisma.complaint.count({ where: { ...scope, slaBreachedAt: { not: null } } }),
      prisma.workOrder.count({
        where: {
          status: { in: ['ASSIGNED', 'ACCEPTED', 'IN_PROGRESS'] },
          ...(req.user.role === 'DEPARTMENT_MANAGER' && req.user.departmentId
            ? { departmentId: req.user.departmentId }
            : {}),
        },
      }),
      prisma.user.count({
        where: {
          role: 'FIELD_WORKER',
          isActive: true,
          ...(req.user.role === 'DEPARTMENT_MANAGER' && req.user.departmentId
            ? { departmentId: req.user.departmentId }
            : {}),
        },
      }),
      prisma.complaintDuplicate.count({ where: { status: 'PENDING_REVIEW' } }),
      prisma.aIAnalysis.count({ where: { humanReviewRequired: true, humanReviewed: false } }),
      prisma.complaint.findMany({
        where: { ...scope, status: 'RESOLVED', resolvedAt: { not: null } },
        select: { createdAt: true, resolvedAt: true },
        orderBy: { resolvedAt: 'desc' },
        take: 1000,
      }),
      prisma.complaint.findMany({
        where: { ...scope, priority: 'CRITICAL', status: { not: 'RESOLVED' } },
        orderBy: { createdAt: 'desc' },
        take: 6,
        select: {
          id: true,
          trackingId: true,
          title: true,
          city: true,
          locality: true,
          status: true,
          lifecycleStatus: true,
          priority: true,
          priorityScore: true,
          slaDueAt: true,
          createdAt: true,
          category: { select: { name: true } },
          department: { select: { name: true } },
        },
      }),
      prisma.complaint.findMany({
        where: scope,
        orderBy: { updatedAt: 'desc' },
        take: 8,
        select: {
          id: true,
          trackingId: true,
          title: true,
          status: true,
          lifecycleStatus: true,
          priority: true,
          priorityScore: true,
          city: true,
          locality: true,
          updatedAt: true,
          category: { select: { name: true } },
          department: { select: { name: true } },
        },
      }),
    ]);

    const resolutionRate =
      totalComplaints > 0 ? Number(((resolvedComplaints / totalComplaints) * 100).toFixed(1)) : 0;
    const slaComplianceRate =
      slaTrackedTotal > 0
        ? Number((((slaTrackedTotal - slaBreachedTotal) / slaTrackedTotal) * 100).toFixed(1))
        : 100;

    let avgResolutionHours = 0;
    if (resolvedTimestamps.length > 0) {
      const sumHours = resolvedTimestamps.reduce((acc, item) => {
        return acc + Math.max(0, (item.resolvedAt.getTime() - item.createdAt.getTime()) / 3600000);
      }, 0);
      avgResolutionHours = Number((sumHours / resolvedTimestamps.length).toFixed(1));
    }

    const payload = {
      stats: {
        totalComplaints,
        activeIncidents: pendingComplaints + inProgressComplaints,
        pendingComplaints,
        inProgressComplaints,
        resolvedComplaints,
        criticalComplaints,
        overdueComplaints,
        slaComplianceRate,
        resolutionRate,
        avgResolutionHours,
        complaintsToday,
        activeWorkOrdersCount,
        activeFieldWorkersCount,
        pendingDuplicatesCount,
        pendingAiReviewsCount,
      },
      recentCritical,
      liveFeed,
    };

    await setCachedJson(cacheKey, payload, 30);
    return sendSuccess(res, 200, 'Dashboard statistics retrieved', payload);
  } catch (err) {
    return next(err);
  }
}

export async function getAdminAnalytics(req, res, next) {
  try {
    const scope = { deletedAt: null, ...scopeWhereForUser(req.user) };
    const [categories, departments, wards, complaints] = await Promise.all([
      prisma.complaintCategory.findMany({
        orderBy: { sortOrder: 'asc' },
        select: { id: true, name: true },
      }),
      prisma.department.findMany({
        orderBy: { name: 'asc' },
        select: { id: true, name: true },
      }),
      prisma.ward.findMany({
        where: { isActive: true },
        orderBy: [{ wardNumber: 'asc' }, { name: 'asc' }],
        select: { id: true, name: true, code: true },
      }),
      prisma.complaint.findMany({
        where: scope,
        select: {
          id: true,
          status: true,
          lifecycleStatus: true,
          priority: true,
          categoryId: true,
          departmentId: true,
          wardId: true,
          city: true,
          slaDueAt: true,
          slaBreachedAt: true,
          createdAt: true,
          resolvedAt: true,
        },
      }),
    ]);

    const now = new Date();
    const monthBuckets = [];
    const monthMap = new Map();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
      const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleString('en-US', { month: 'short', year: '2-digit', timeZone: 'UTC' });
      const bucket = {
        monthKey: key,
        month: label,
        total: 0,
        pending: 0,
        inProgress: 0,
        resolved: 0,
        slaBreached: 0,
        resolutionRate: 0,
        avgHours: 0,
        _durationSum: 0,
        _durationCount: 0,
      };
      monthBuckets.push(bucket);
      monthMap.set(key, bucket);
    }

    const catMap = new Map(categories.map((c) => [c.id, { category: c.name, total: 0, resolved: 0, open: 0 }]));
    const wardMap = new Map(wards.map((w) => [w.id, { ward: w.name, code: w.code, total: 0, resolved: 0, critical: 0 }]));
    const deptMap = new Map(
      departments.map((d) => [
        d.id,
        {
          department: d.name,
          total: 0,
          pending: 0,
          inProgress: 0,
          resolved: 0,
          slaBreached: 0,
          _durationSum: 0,
          _durationCount: 0,
        },
      ])
    );
    const statusMap = { PENDING: 0, IN_PROGRESS: 0, RESOLVED: 0 };
    const priorityMap = { LOW: 0, MEDIUM: 0, HIGH: 0, CRITICAL: 0 };
    const cityMap = new Map();

    for (const c of complaints) {
      statusMap[c.status] = (statusMap[c.status] || 0) + 1;
      priorityMap[c.priority] = (priorityMap[c.priority] || 0) + 1;

      const cEntry = catMap.get(c.categoryId);
      if (cEntry) {
        cEntry.total += 1;
        if (c.status === 'RESOLVED') cEntry.resolved += 1;
        else cEntry.open += 1;
      }

      if (c.wardId && wardMap.has(c.wardId)) {
        const wEntry = wardMap.get(c.wardId);
        wEntry.total += 1;
        if (c.status === 'RESOLVED') wEntry.resolved += 1;
        if (c.priority === 'CRITICAL') wEntry.critical += 1;
      }

      if (c.departmentId && deptMap.has(c.departmentId)) {
        const dEntry = deptMap.get(c.departmentId);
        dEntry.total += 1;
        if (c.status === 'PENDING') dEntry.pending += 1;
        if (c.status === 'IN_PROGRESS') dEntry.inProgress += 1;
        if (c.slaBreachedAt) dEntry.slaBreached += 1;
        if (c.status === 'RESOLVED') {
          dEntry.resolved += 1;
          if (c.resolvedAt) {
            dEntry._durationSum += Math.max(0, (c.resolvedAt.getTime() - c.createdAt.getTime()) / 3600000);
            dEntry._durationCount += 1;
          }
        }
      }

      const cityKey = c.city.trim();
      cityMap.set(cityKey, (cityMap.get(cityKey) || 0) + 1);

      const mKey = `${c.createdAt.getUTCFullYear()}-${String(c.createdAt.getUTCMonth() + 1).padStart(2, '0')}`;
      const mBucket = monthMap.get(mKey);
      if (mBucket) {
        mBucket.total += 1;
        if (c.status === 'PENDING') mBucket.pending += 1;
        if (c.status === 'IN_PROGRESS') mBucket.inProgress += 1;
        if (c.slaBreachedAt) mBucket.slaBreached += 1;
        if (c.status === 'RESOLVED') {
          mBucket.resolved += 1;
          if (c.resolvedAt) {
            mBucket._durationSum += Math.max(0, (c.resolvedAt.getTime() - c.createdAt.getTime()) / 3600000);
            mBucket._durationCount += 1;
          }
        }
      }
    }

    const monthlyTrends = monthBuckets.map((b) => ({
      month: b.month,
      total: b.total,
      pending: b.pending,
      inProgress: b.inProgress,
      resolved: b.resolved,
      slaBreached: b.slaBreached,
      resolutionRate: b.total > 0 ? Number(((b.resolved / b.total) * 100).toFixed(1)) : 0,
      avgResolutionHours:
        b._durationCount > 0 ? Number((b._durationSum / b._durationCount).toFixed(1)) : 0,
    }));

    const byDepartment = Array.from(deptMap.values()).map((d) => ({
      department: d.department,
      total: d.total,
      pending: d.pending,
      inProgress: d.inProgress,
      resolved: d.resolved,
      slaBreached: d.slaBreached,
      slaComplianceRate: d.total > 0 ? Number((((d.total - d.slaBreached) / d.total) * 100).toFixed(1)) : 100,
      avgResolutionHours:
        d._durationCount > 0 ? Number((d._durationSum / d._durationCount).toFixed(1)) : 0,
    }));

    const byCity = Array.from(cityMap.entries())
      .map(([city, count]) => ({ city, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    return sendSuccess(res, 200, 'Analytics retrieved', {
      monthlyTrends,
      byCategory: Array.from(catMap.values()),
      byPriority: Object.entries(priorityMap).map(([priority, count]) => ({ priority, count })),
      byStatus: Object.entries(statusMap).map(([status, count]) => ({ status, count })),
      byDepartment,
      byWard: Array.from(wardMap.values()),
      byCity,
    });
  } catch (err) {
    return next(err);
  }
}

export async function getAdminDepartmentsWorkload(req, res, next) {
  try {
    const deptFilter =
      req.user?.role === 'DEPARTMENT_MANAGER' && req.user.departmentId
        ? { id: req.user.departmentId }
        : {};

    const [departments, groupedCounts, resolvedDurations, workerCounts] = await Promise.all([
      prisma.department.findMany({ where: deptFilter, orderBy: { name: 'asc' } }),
      prisma.complaint.groupBy({
        by: ['departmentId', 'status'],
        where: { departmentId: { not: null }, deletedAt: null },
        _count: { _all: true },
      }),
      prisma.complaint.findMany({
        where: { departmentId: { not: null }, status: 'RESOLVED', resolvedAt: { not: null }, deletedAt: null },
        select: { departmentId: true, createdAt: true, resolvedAt: true },
      }),
      prisma.user.groupBy({
        by: ['departmentId'],
        where: { role: 'FIELD_WORKER', isActive: true, departmentId: { not: null } },
        _count: { _all: true },
      }),
    ]);

    const workerCountMap = new Map(workerCounts.map((w) => [w.departmentId, w._count._all]));
    const statsMap = new Map(
      departments.map((d) => [
        d.id,
        {
          ...d,
          totalComplaints: 0,
          pendingComplaints: 0,
          inProgressComplaints: 0,
          resolvedComplaints: 0,
          fieldWorkersCount: workerCountMap.get(d.id) || 0,
          avgResolutionHours: 0,
          resolutionRate: 0,
        },
      ])
    );

    for (const row of groupedCounts) {
      const target = statsMap.get(row.departmentId);
      if (!target) continue;
      const cnt = row._count._all;
      target.totalComplaints += cnt;
      if (row.status === 'PENDING') target.pendingComplaints += cnt;
      if (row.status === 'IN_PROGRESS') target.inProgressComplaints += cnt;
      if (row.status === 'RESOLVED') target.resolvedComplaints += cnt;
    }

    const durAcc = new Map();
    for (const item of resolvedDurations) {
      const entry = durAcc.get(item.departmentId) || { sum: 0, count: 0 };
      entry.sum += Math.max(0, (item.resolvedAt.getTime() - item.createdAt.getTime()) / 3600000);
      entry.count += 1;
      durAcc.set(item.departmentId, entry);
    }

    for (const [id, dept] of statsMap.entries()) {
      dept.resolutionRate =
        dept.totalComplaints > 0
          ? Number(((dept.resolvedComplaints / dept.totalComplaints) * 100).toFixed(1))
          : 0;
      const dur = durAcc.get(id);
      if (dur && dur.count > 0) {
        dept.avgResolutionHours = Number((dur.sum / dur.count).toFixed(1));
      }
    }

    return sendSuccess(res, 200, 'Department workload retrieved', {
      departments: Array.from(statsMap.values()),
    });
  } catch (err) {
    return next(err);
  }
}

export async function exportComplaintsCsv(req, res, next) {
  try {
    const query = req.validatedQuery;
    const where = buildAdminFilterWhere(query, req.user);

    const rows = await prisma.complaint.findMany({
      where,
      orderBy: { [query.sortBy]: query.sortOrder },
      take: 10000,
      include: {
        citizen: { select: { fullName: true, email: true } },
        category: { select: { name: true } },
        department: { select: { name: true } },
      },
    });

    const headers = [
      'Tracking ID',
      'Title',
      'Citizen Name',
      'Citizen Email',
      'Category',
      'Department',
      'Status',
      'Lifecycle Status',
      'Priority',
      'Priority Score',
      'Supporters',
      'State',
      'City',
      'Locality',
      'Address',
      'Latitude',
      'Longitude',
      'Submitted At',
      'Resolved At',
    ];

    const lines = [headers.map(escapeCsvCell).join(',')];
    for (const row of rows) {
      lines.push(
        [
          row.trackingId,
          row.title,
          row.citizen?.fullName || '',
          row.citizen?.email || '',
          row.category?.name || '',
          row.department?.name || 'Unassigned',
          row.status,
          row.lifecycleStatus,
          row.priority,
          row.priorityScore,
          row.supportCount,
          row.state,
          row.city,
          row.locality,
          row.address,
          row.latitude,
          row.longitude,
          row.createdAt.toISOString(),
          row.resolvedAt ? row.resolvedAt.toISOString() : '',
        ]
          .map(escapeCsvCell)
          .join(',')
      );
    }

    await recordAuditLog(prisma, {
      actorId: req.user.id,
      action: 'COMPLAINTS_CSV_EXPORTED',
      entityType: 'Complaint',
      details: { exportedCount: rows.length },
      req,
    });

    const dateStamp = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="infrawatch-complaints-${dateStamp}.csv"`
    );
    return res.status(200).send(lines.join('\r\n'));
  } catch (err) {
    return next(err);
  }
}

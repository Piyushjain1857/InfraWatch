import { prisma } from '../utils/prisma.js';
import { badRequest, conflict, forbidden, notFound } from '../utils/errors.js';
import { sendSuccess } from '../utils/response.js';
import { generateTrackingId } from '../services/trackingService.js';
import {
  storeProcessedImages,
  readStoredImage,
  deleteStoredImages,
} from '../services/storageService.js';
import {
  createNotifications,
  emitNotifications,
  notifyComplaintSubmitted,
} from '../services/notificationService.js';
import { recordAuditLog } from '../services/auditService.js';
import { findNearbyComplaints, matchWardAndZone } from '../services/geoService.js';
import { findDuplicateCandidates } from '../services/duplicateService.js';
import { computePriorityIntelligence } from '../services/priorityEngineService.js';
import { matchSlaPolicy } from '../services/slaService.js';
import { transitionComplaintLifecycle } from '../services/lifecycleService.js';
import { emitComplaintRealtimeEvent } from '../services/socketService.js';
import { invalidateCachePrefix } from '../services/redisService.js';

const COMPLAINT_DETAIL_INCLUDE = {
  category: { select: { id: true, name: true, slug: true, code: true, iconName: true } },
  department: { select: { id: true, name: true, slug: true, contactEmail: true } },
  ward: { select: { id: true, name: true, code: true } },
  zone: { select: { id: true, name: true, code: true } },
  asset: { select: { id: true, assetCode: true, name: true, category: true, condition: true } },
  citizen: { select: { id: true, fullName: true, email: true, phone: true } },
  images: {
    orderBy: { createdAt: 'asc' },
    select: {
      id: true,
      imageType: true,
      mimeType: true,
      byteSize: true,
      width: true,
      height: true,
      createdAt: true,
    },
  },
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
      changedBy: { select: { id: true, fullName: true, role: true } },
    },
  },
  workOrders: {
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      workOrderNumber: true,
      status: true,
      instructions: true,
      completionRemarks: true,
      dueAt: true,
      completedAt: true,
      assignedWorker: { select: { id: true, fullName: true } },
    },
  },
  aiAnalyses: {
    orderBy: { createdAt: 'desc' },
    take: 5,
    select: {
      id: true,
      analysisType: true,
      model: true,
      structuredResult: true,
      confidence: true,
      humanReviewRequired: true,
      humanReviewed: true,
      reviewStatus: true,
      reviewNote: true,
      createdAt: true,
    },
  },
  feedback: {
    select: {
      id: true,
      rating: true,
      comment: true,
      satisfactionConfirmed: true,
      reopenRequested: true,
      createdAt: true,
    },
  },
};

function buildCitizenWhere(citizenId, query) {
  const where = { citizenId, deletedAt: null };
  if (query.status) where.status = query.status;
  if (query.lifecycleStatus) where.lifecycleStatus = query.lifecycleStatus;
  if (query.priority) where.priority = query.priority;
  if (query.categoryId) where.categoryId = query.categoryId;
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
      { city: { contains: query.search, mode: 'insensitive' } },
      { locality: { contains: query.search, mode: 'insensitive' } },
    ];
  }
  return where;
}

async function canUserAccessComplaint(user, complaint) {
  if (['ADMIN', 'SUPER_ADMIN', 'AUDITOR'].includes(user.role)) return { allowed: true, isFullStaff: true };
  if (user.role === 'DEPARTMENT_MANAGER') {
    return {
      allowed: Boolean(user.departmentId && complaint.departmentId === user.departmentId),
      isFullStaff: true,
    };
  }
  if (user.role === 'FIELD_WORKER') {
    const assigned = await prisma.workOrder.findFirst({
      where: { complaintId: complaint.id, assignedWorkerId: user.id },
      select: { id: true },
    });
    return { allowed: Boolean(assigned), isFullStaff: true };
  }
  if (complaint.citizenId === user.id) {
    return { allowed: true, isFullStaff: false };
  }
  // Supporting citizen can read complaint status & public remarks
  const supported = await prisma.complaintSupport.findUnique({
    where: { complaintId_userId: { complaintId: complaint.id, userId: user.id } },
    select: { id: true },
  });
  return { allowed: Boolean(supported), isFullStaff: false, isSupporterOnly: Boolean(supported) };
}

export async function checkDuplicatesPreview(req, res, next) {
  try {
    const { latitude, longitude, categoryId, title, description } = req.body;
    const result = await findDuplicateCandidates({
      latitude,
      longitude,
      categoryId,
      title,
      description,
    });
    return sendSuccess(res, 200, 'Duplicate check completed', result);
  } catch (err) {
    return next(err);
  }
}

export async function getNearbyComplaints(req, res, next) {
  try {
    const { latitude, longitude, radiusMeters, limit } = req.validatedQuery;
    const nearby = await findNearbyComplaints({
      latitude,
      longitude,
      radiusMeters,
      lookbackDays: 60,
      limit,
    });
    const categories = await prisma.complaintCategory.findMany({ select: { id: true, name: true } });
    const catMap = new Map(categories.map((c) => [c.id, c.name]));

    return sendSuccess(res, 200, 'Nearby infrastructure complaints retrieved', {
      complaints: nearby.map((item) => ({
        id: item.id,
        trackingId: item.trackingId,
        title: item.title,
        status: item.status,
        lifecycleStatus: item.lifecycleStatus,
        priority: item.priority,
        priorityScore: item.priorityScore,
        supportCount: Number(item.supportCount || 0),
        categoryName: catMap.get(item.categoryId) || null,
        city: item.city,
        locality: item.locality,
        distanceMeters: item.distanceMeters,
        createdAt: item.createdAt,
      })),
    });
  } catch (err) {
    return next(err);
  }
}

export async function createComplaint(req, res, next) {
  let storedFiles = [];
  try {
    const data = req.body;

    const category = await prisma.complaintCategory.findUnique({
      where: { id: data.categoryId },
    });
    if (!category || !category.isActive) {
      throw badRequest('Selected infrastructure category is invalid or inactive', null, 'INVALID_CATEGORY');
    }

    if (data.assetId) {
      const asset = await prisma.infrastructureAsset.findUnique({ where: { id: data.assetId } });
      if (!asset) {
        throw badRequest('Referenced infrastructure asset does not exist', null, 'INVALID_ASSET');
      }
    }

    let linkedAiAnalysis = null;
    if (data.aiAnalysisId) {
      linkedAiAnalysis = await prisma.aIAnalysis.findUnique({
        where: { id: data.aiAnalysisId },
      });
    }

    const maxPhotosSetting = await prisma.systemSetting.findUnique({
      where: { key: 'max_photos_per_complaint' },
    });
    const maxPhotos = Math.min(5, Math.max(1, Number(maxPhotosSetting?.value || 5)));

    const uploadedFiles = req.files || [];
    if (uploadedFiles.length > maxPhotos) {
      throw badRequest(`Maximum of ${maxPhotos} photographs allowed per complaint`, null, 'TOO_MANY_FILES');
    }

    if (uploadedFiles.length > 0) {
      storedFiles = await storeProcessedImages(uploadedFiles);
    }

    const [{ wardId, zoneId }, priorityIntel, slaPolicy, duplicateCheck] = await Promise.all([
      matchWardAndZone({ latitude: data.latitude, longitude: data.longitude }),
      computePriorityIntelligence({
        categoryDefaultPriority: category.defaultPriority,
        aiSeverity: linkedAiAnalysis?.structuredResult?.severity || null,
        description: data.description,
        latitude: data.latitude,
        longitude: data.longitude,
        departmentId: category.defaultDepartmentId || null,
        assetId: data.assetId || null,
      }),
      matchSlaPolicy({
        categoryId: category.id,
        departmentId: category.defaultDepartmentId || null,
        priority: 'MEDIUM',
      }),
      findDuplicateCandidates({
        latitude: data.latitude,
        longitude: data.longitude,
        categoryId: category.id,
        title: data.title,
        description: data.description,
        imageHashes: storedFiles.map((f) => f.perceptualHash).filter(Boolean),
      }),
    ]);

    const slaDueAt = slaPolicy
      ? new Date(Date.now() + slaPolicy.resolutionTargetMinutes * 60000)
      : null;

    const { complaint, notifications } = await prisma.$transaction(async (tx) => {
      const trackingId = await generateTrackingId(tx);

      const created = await tx.complaint.create({
        data: {
          trackingId,
          citizenId: req.user.id,
          categoryId: category.id,
          wardId,
          zoneId,
          assetId: data.assetId || null,
          slaPolicyId: slaPolicy?.id || null,
          slaDueAt,
          title: data.title,
          description: data.description,
          originalLanguage: data.originalLanguage || 'en',
          state: data.state,
          city: data.city,
          locality: data.locality,
          address: data.address,
          landmark: data.landmark,
          postalCode: data.postalCode,
          latitude: data.latitude,
          longitude: data.longitude,
          status: 'PENDING',
          lifecycleStatus: 'SUBMITTED',
          priority: 'MEDIUM',
          priorityScore: priorityIntel.score,
          priorityFactors: priorityIntel.factors,
          aiRecommendedPriority:
            linkedAiAnalysis?.structuredResult?.recommendedPriority || priorityIntel.recommendedPriority,
        },
      });

      if (storedFiles.length > 0) {
        await tx.complaintImage.createMany({
          data: storedFiles.map((file) => ({
            complaintId: created.id,
            uploadedById: req.user.id,
            imageType: 'CITIZEN_EVIDENCE',
            storageKey: file.storageKey,
            mimeType: file.mimeType,
            byteSize: file.byteSize,
            width: file.width,
            height: file.height,
            perceptualHash: file.perceptualHash,
            storageProvider: file.storageProvider,
          })),
        });
      }

      if (linkedAiAnalysis && !linkedAiAnalysis.complaintId) {
        await tx.aIAnalysis.update({
          where: { id: linkedAiAnalysis.id },
          data: { complaintId: created.id },
        });
      }

      await tx.complaintStatusHistory.create({
        data: {
          complaintId: created.id,
          changedById: req.user.id,
          fromStatus: null,
          toStatus: 'PENDING',
          fromLifecycleStatus: null,
          toLifecycleStatus: 'SUBMITTED',
          note: 'Complaint registered by citizen.',
        },
      });

      if (duplicateCheck.candidates.length > 0) {
        for (const cand of duplicateCheck.candidates.slice(0, 3)) {
          await tx.complaintDuplicate.create({
            data: {
              sourceComplaintId: created.id,
              targetComplaintId: cand.id,
              similarityScore: cand.similarityScore,
              distanceMeters: cand.distanceMeters,
              reasons: cand.reasons,
              status: 'PENDING_REVIEW',
            },
          });
        }
      }

      const createdNotes = await notifyComplaintSubmitted(tx, created, category.name);

      await recordAuditLog(tx, {
        actorId: req.user.id,
        action: 'COMPLAINT_CREATED',
        entityType: 'Complaint',
        entityId: created.id,
        details: {
          trackingId: created.trackingId,
          category: category.name,
          priorityScore: created.priorityScore,
          potentialDuplicates: duplicateCheck.candidates.length,
        },
        req,
      });

      const fullComplaint = await tx.complaint.findUnique({
        where: { id: created.id },
        include: COMPLAINT_DETAIL_INCLUDE,
      });

      return { complaint: fullComplaint, notifications: createdNotes };
    });

    emitNotifications(notifications);
    emitComplaintRealtimeEvent('complaint:created', complaint);
    invalidateCachePrefix('public:');
    invalidateCachePrefix('dashboard:');

    return sendSuccess(res, 201, 'Complaint submitted successfully', {
      complaint,
      potentialDuplicates: duplicateCheck.candidates,
    });
  } catch (err) {
    if (storedFiles.length > 0) {
      await deleteStoredImages(storedFiles).catch(() => {});
    }
    return next(err);
  }
}

export async function supportComplaint(req, res, next) {
  let storedFiles = [];
  try {
    const { id } = req.params;
    const { comment } = req.body || {};

    const complaint = await prisma.complaint.findUnique({
      where: { id },
      include: { category: true },
    });
    if (!complaint || complaint.deletedAt) {
      throw notFound('Complaint not found');
    }

    if (complaint.citizenId === req.user.id) {
      throw badRequest('You cannot endorse your own complaint as a separate supporter', null, 'SELF_SUPPORT_BLOCKED');
    }

    const existingSupport = await prisma.complaintSupport.findUnique({
      where: { complaintId_userId: { complaintId: id, userId: req.user.id } },
    });
    if (existingSupport) {
      throw conflict('You have already supported this complaint', 'ALREADY_SUPPORTED');
    }

    const uploadedFiles = req.files || [];
    if (uploadedFiles.length > 0) {
      storedFiles = await storeProcessedImages(uploadedFiles);
    }

    const nextSupportCount = (complaint.supportCount || 0) + 1;
    const priorityIntel = await computePriorityIntelligence({
      categoryDefaultPriority: complaint.category?.defaultPriority || 'MEDIUM',
      aiSeverity: complaint.aiRecommendedPriority,
      supportCount: nextSupportCount,
      createdAt: complaint.createdAt,
      description: complaint.description,
      latitude: complaint.latitude,
      longitude: complaint.longitude,
      departmentId: complaint.departmentId,
      assetId: complaint.assetId,
      slaDueAt: complaint.slaDueAt,
      excludeComplaintId: complaint.id,
    });

    const { updated, notifications } = await prisma.$transaction(async (tx) => {
      let evidenceImageId = null;
      if (storedFiles.length > 0) {
        for (const file of storedFiles) {
          const img = await tx.complaintImage.create({
            data: {
              complaintId: id,
              uploadedById: req.user.id,
              imageType: 'SUPPORT_EVIDENCE',
              storageKey: file.storageKey,
              mimeType: file.mimeType,
              byteSize: file.byteSize,
              width: file.width,
              height: file.height,
              perceptualHash: file.perceptualHash,
              storageProvider: file.storageProvider,
            },
          });
          if (!evidenceImageId) evidenceImageId = img.id;
        }
      }

      await tx.complaintSupport.create({
        data: {
          complaintId: id,
          userId: req.user.id,
          comment: comment || null,
          evidenceImageId,
        },
      });

      const updatedComplaint = await tx.complaint.update({
        where: { id },
        data: {
          supportCount: nextSupportCount,
          priorityScore: priorityIntel.score,
          priorityFactors: priorityIntel.factors,
          aiRecommendedPriority: priorityIntel.recommendedPriority,
        },
      });

      const notes = await createNotifications(tx, [
        {
          userId: complaint.citizenId,
          complaintId: id,
          type: 'COMPLAINT_SUPPORTED',
          title: `Community Support Added: ${complaint.trackingId}`,
          message: `Another resident supported your report (${nextSupportCount} total supporters).`,
        },
      ]);

      await recordAuditLog(tx, {
        actorId: req.user.id,
        action: 'COMPLAINT_SUPPORTED',
        entityType: 'Complaint',
        entityId: id,
        details: { trackingId: complaint.trackingId, supportCount: nextSupportCount },
        req,
      });

      return { updated: updatedComplaint, notifications: notes };
    });

    emitNotifications(notifications);
    emitComplaintRealtimeEvent('complaint:updated', updated);

    return sendSuccess(res, 201, 'Support endorsement recorded', {
      supportCount: updated.supportCount,
      priorityScore: updated.priorityScore,
    });
  } catch (err) {
    if (storedFiles.length > 0) {
      await deleteStoredImages(storedFiles).catch(() => {});
    }
    return next(err);
  }
}

export async function reopenComplaint(req, res, next) {
  let storedFiles = [];
  try {
    const { id } = req.params;
    const { reason } = req.body;

    const complaint = await prisma.complaint.findUnique({ where: { id } });
    if (!complaint || complaint.deletedAt) {
      throw notFound('Complaint not found');
    }

    if (complaint.citizenId !== req.user.id && !['ADMIN', 'SUPER_ADMIN'].includes(req.user.role)) {
      throw forbidden('Only the submitting citizen or administrator may reopen this complaint');
    }

    if (complaint.lifecycleStatus !== 'RESOLVED' && complaint.status !== 'RESOLVED') {
      throw badRequest('Only resolved complaints can be reopened', null, 'NOT_RESOLVED');
    }

    const uploadedFiles = req.files || [];
    if (uploadedFiles.length > 0) {
      storedFiles = await storeProcessedImages(uploadedFiles);
    }

    const { updatedComplaint, notifications } = await prisma.$transaction(async (tx) => {
      const evidenceIds = [];
      for (const file of storedFiles) {
        const img = await tx.complaintImage.create({
          data: {
            complaintId: id,
            uploadedById: req.user.id,
            imageType: 'CITIZEN_EVIDENCE',
            storageKey: file.storageKey,
            mimeType: file.mimeType,
            byteSize: file.byteSize,
            width: file.width,
            height: file.height,
            perceptualHash: file.perceptualHash,
            storageProvider: file.storageProvider,
          },
        });
        evidenceIds.push(img.id);
      }

      return transitionComplaintLifecycle(tx, {
        complaint,
        toLifecycleStatus: 'REOPENED',
        actorId: req.user.id,
        note: reason,
        evidenceImageIds: evidenceIds,
        req,
      });
    });

    emitNotifications(notifications);
    emitComplaintRealtimeEvent('complaint:updated', updatedComplaint);
    invalidateCachePrefix('dashboard:');

    return sendSuccess(res, 200, 'Complaint reopened for re-inspection', { complaint: updatedComplaint });
  } catch (err) {
    if (storedFiles.length > 0) {
      await deleteStoredImages(storedFiles).catch(() => {});
    }
    return next(err);
  }
}

export async function listMyComplaints(req, res, next) {
  try {
    const query = req.validatedQuery;
    const where = buildCitizenWhere(req.user.id, query);
    const skip = (query.page - 1) * query.limit;

    const [complaints, total, totalAll, pendingAll, inProgressAll, resolvedAll, supportedCount] = await Promise.all([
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
          city: true,
          state: true,
          locality: true,
          latitude: true,
          longitude: true,
          slaDueAt: true,
          resolvedAt: true,
          createdAt: true,
          updatedAt: true,
          category: { select: { id: true, name: true, iconName: true } },
          department: { select: { id: true, name: true } },
          feedback: { select: { id: true, rating: true } },
          _count: { select: { images: true, remarks: true, supports: true } },
        },
      }),
      prisma.complaint.count({ where }),
      prisma.complaint.count({ where: { citizenId: req.user.id, deletedAt: null } }),
      prisma.complaint.count({ where: { citizenId: req.user.id, deletedAt: null, status: 'PENDING' } }),
      prisma.complaint.count({ where: { citizenId: req.user.id, deletedAt: null, status: 'IN_PROGRESS' } }),
      prisma.complaint.count({ where: { citizenId: req.user.id, deletedAt: null, status: 'RESOLVED' } }),
      prisma.complaintSupport.count({ where: { userId: req.user.id } }),
    ]);

    return sendSuccess(
      res,
      200,
      'Citizen complaints retrieved',
      {
        complaints,
        summary: {
          total: totalAll,
          pending: pendingAll,
          inProgress: inProgressAll,
          resolved: resolvedAll,
          supportedCount,
        },
      },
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

export async function getComplaintById(req, res, next) {
  try {
    const { id } = req.params;
    const isAdminOrStaff = ['ADMIN', 'SUPER_ADMIN', 'DEPARTMENT_MANAGER', 'AUDITOR', 'FIELD_WORKER'].includes(
      req.user.role
    );

    const complaint = await prisma.complaint.findUnique({
      where: { id },
      include: {
        ...COMPLAINT_DETAIL_INCLUDE,
        remarks: {
          where: isAdminOrStaff ? {} : { isPublic: true },
          orderBy: { createdAt: 'asc' },
          select: {
            id: true,
            content: true,
            isPublic: true,
            isResolutionRemark: true,
            createdAt: true,
            author: { select: { id: true, fullName: true, role: true } },
          },
        },
      },
    });

    if (!complaint || complaint.deletedAt) {
      throw notFound('Complaint not found');
    }

    const access = await canUserAccessComplaint(req.user, complaint);
    if (!access.allowed) {
      throw forbidden('You are not authorized to view this complaint');
    }

    if (access.isSupporterOnly) {
      complaint.citizen = undefined;
    }

    return sendSuccess(res, 200, 'Complaint details retrieved', { complaint });
  } catch (err) {
    return next(err);
  }
}

export async function getComplaintHistory(req, res, next) {
  try {
    const { id } = req.params;
    const complaint = await prisma.complaint.findUnique({
      where: { id },
      select: { id: true, citizenId: true, departmentId: true, trackingId: true, deletedAt: true },
    });

    if (!complaint || complaint.deletedAt) {
      throw notFound('Complaint not found');
    }

    const access = await canUserAccessComplaint(req.user, complaint);
    if (!access.allowed) {
      throw forbidden('You are not authorized to view history for this complaint');
    }

    const history = await prisma.complaintStatusHistory.findMany({
      where: { complaintId: id },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        fromStatus: true,
        toStatus: true,
        fromLifecycleStatus: true,
        toLifecycleStatus: true,
        note: true,
        evidenceImageIds: true,
        createdAt: true,
        changedBy: { select: { id: true, fullName: true, role: true } },
      },
    });

    return sendSuccess(res, 200, 'Complaint status history retrieved', {
      trackingId: complaint.trackingId,
      history,
    });
  } catch (err) {
    return next(err);
  }
}

export async function getComplaintImage(req, res, next) {
  try {
    const { id, imageId } = req.params;

    const image = await prisma.complaintImage.findUnique({
      where: { id: imageId },
      include: {
        complaint: { select: { id: true, citizenId: true, departmentId: true, deletedAt: true } },
      },
    });

    if (!image || image.complaintId !== id || image.complaint.deletedAt) {
      throw notFound('Image not found');
    }

    const access = await canUserAccessComplaint(req.user, image.complaint);
    if (!access.allowed) {
      throw forbidden('You are not authorized to access this photograph');
    }

    const buffer = await readStoredImage(image);
    res.setHeader('Content-Type', image.mimeType);
    res.setHeader('Content-Length', String(buffer.length));
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.setHeader('Content-Disposition', `inline; filename="${image.storageKey}"`);
    return res.status(200).send(buffer);
  } catch (err) {
    return next(err);
  }
}

export async function submitComplaintFeedback(req, res, next) {
  try {
    const { id } = req.params;
    const { rating, comment, satisfactionConfirmed, reopenRequested, surveyResponses } = req.body;

    const complaint = await prisma.complaint.findUnique({
      where: { id },
      include: { feedback: true },
    });

    if (!complaint || complaint.deletedAt) {
      throw notFound('Complaint not found');
    }

    if (complaint.citizenId !== req.user.id) {
      throw forbidden('Only the submitting citizen can provide feedback for this complaint');
    }

    if (complaint.status !== 'RESOLVED') {
      throw badRequest('Feedback can only be submitted after the complaint is resolved', null, 'NOT_RESOLVED');
    }

    if (complaint.feedback) {
      throw conflict('Feedback has already been submitted for this complaint', 'FEEDBACK_EXISTS');
    }

    const feedback = await prisma.$transaction(async (tx) => {
      const created = await tx.feedback.create({
        data: {
          complaintId: complaint.id,
          citizenId: req.user.id,
          rating,
          comment,
          satisfactionConfirmed: satisfactionConfirmed ?? true,
          reopenRequested: reopenRequested ?? false,
          surveyResponses: surveyResponses ?? undefined,
        },
      });

      await recordAuditLog(tx, {
        actorId: req.user.id,
        action: 'COMPLAINT_FEEDBACK_SUBMITTED',
        entityType: 'Feedback',
        entityId: created.id,
        details: { complaintId: complaint.id, trackingId: complaint.trackingId, rating },
        req,
      });

      return created;
    });

    return sendSuccess(res, 201, 'Thank you for your feedback', { feedback });
  } catch (err) {
    return next(err);
  }
}

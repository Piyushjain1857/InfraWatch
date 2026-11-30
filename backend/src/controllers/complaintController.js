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
  emitNotifications,
  notifyComplaintSubmitted,
} from '../services/notificationService.js';
import { recordAuditLog } from '../services/auditService.js';

const COMPLAINT_DETAIL_INCLUDE = {
  category: { select: { id: true, name: true, slug: true, iconName: true } },
  department: { select: { id: true, name: true, slug: true, contactEmail: true } },
  citizen: { select: { id: true, fullName: true, email: true, phone: true } },
  images: {
    orderBy: { createdAt: 'asc' },
    select: {
      id: true,
      imageType: true,
      mimeType: true,
      byteSize: true,
      createdAt: true,
    },
  },
  statusHistory: {
    orderBy: { createdAt: 'asc' },
    select: {
      id: true,
      fromStatus: true,
      toStatus: true,
      note: true,
      createdAt: true,
      changedBy: { select: { id: true, fullName: true, role: true } },
    },
  },
  feedback: {
    select: { id: true, rating: true, comment: true, createdAt: true },
  },
};

function buildCitizenWhere(citizenId, query) {
  const where = { citizenId };
  if (query.status) where.status = query.status;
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

    const { complaint, notifications } = await prisma.$transaction(async (tx) => {
      const trackingId = await generateTrackingId(tx);

      const created = await tx.complaint.create({
        data: {
          trackingId,
          citizenId: req.user.id,
          categoryId: category.id,
          title: data.title,
          description: data.description,
          state: data.state,
          city: data.city,
          locality: data.locality,
          address: data.address,
          landmark: data.landmark,
          postalCode: data.postalCode,
          latitude: data.latitude,
          longitude: data.longitude,
          status: 'PENDING',
          priority: 'MEDIUM',
        },
        include: {
          category: { select: { id: true, name: true, slug: true, iconName: true } },
          images: {
            select: { id: true, imageType: true, mimeType: true, byteSize: true, createdAt: true },
          },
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
            storageProvider: file.storageProvider,
          })),
        });
      }

      await tx.complaintStatusHistory.create({
        data: {
          complaintId: created.id,
          changedById: req.user.id,
          fromStatus: null,
          toStatus: 'PENDING',
          note: 'Complaint registered by citizen.',
        },
      });

      const createdNotes = await notifyComplaintSubmitted(tx, created, category.name);

      await recordAuditLog(tx, {
        actorId: req.user.id,
        action: 'COMPLAINT_CREATED',
        entityType: 'Complaint',
        entityId: created.id,
        details: { trackingId: created.trackingId, category: category.name },
        req,
      });

      const fullComplaint = await tx.complaint.findUnique({
        where: { id: created.id },
        include: COMPLAINT_DETAIL_INCLUDE,
      });

      return { complaint: fullComplaint, notifications: createdNotes };
    });

    emitNotifications(notifications);

    return sendSuccess(res, 201, 'Complaint submitted successfully', { complaint });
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

    const [complaints, total, totalAll, pendingAll, inProgressAll, resolvedAll] = await Promise.all([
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
          priority: true,
          city: true,
          state: true,
          locality: true,
          latitude: true,
          longitude: true,
          resolvedAt: true,
          createdAt: true,
          updatedAt: true,
          category: { select: { id: true, name: true, iconName: true } },
          department: { select: { id: true, name: true } },
          feedback: { select: { id: true, rating: true } },
          _count: { select: { images: true, remarks: true } },
        },
      }),
      prisma.complaint.count({ where }),
      prisma.complaint.count({ where: { citizenId: req.user.id } }),
      prisma.complaint.count({ where: { citizenId: req.user.id, status: 'PENDING' } }),
      prisma.complaint.count({ where: { citizenId: req.user.id, status: 'IN_PROGRESS' } }),
      prisma.complaint.count({ where: { citizenId: req.user.id, status: 'RESOLVED' } }),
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
    const isAdmin = req.user.role === 'ADMIN' || req.user.role === 'SUPER_ADMIN';

    const complaint = await prisma.complaint.findUnique({
      where: { id },
      include: {
        ...COMPLAINT_DETAIL_INCLUDE,
        remarks: {
          where: isAdmin ? {} : { isPublic: true },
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

    if (!complaint) {
      throw notFound('Complaint not found');
    }

    if (!isAdmin && complaint.citizenId !== req.user.id) {
      throw forbidden('You are not authorized to view this complaint');
    }

    return sendSuccess(res, 200, 'Complaint details retrieved', { complaint });
  } catch (err) {
    return next(err);
  }
}

export async function getComplaintHistory(req, res, next) {
  try {
    const { id } = req.params;
    const isAdmin = req.user.role === 'ADMIN' || req.user.role === 'SUPER_ADMIN';

    const complaint = await prisma.complaint.findUnique({
      where: { id },
      select: { id: true, citizenId: true, trackingId: true },
    });

    if (!complaint) {
      throw notFound('Complaint not found');
    }

    if (!isAdmin && complaint.citizenId !== req.user.id) {
      throw forbidden('You are not authorized to view history for this complaint');
    }

    const history = await prisma.complaintStatusHistory.findMany({
      where: { complaintId: id },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        fromStatus: true,
        toStatus: true,
        note: true,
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
    const isAdmin = req.user.role === 'ADMIN' || req.user.role === 'SUPER_ADMIN';

    const image = await prisma.complaintImage.findUnique({
      where: { id: imageId },
      include: {
        complaint: { select: { id: true, citizenId: true } },
      },
    });

    if (!image || image.complaintId !== id) {
      throw notFound('Image not found');
    }

    if (!isAdmin && image.complaint.citizenId !== req.user.id) {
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
    const { rating, comment } = req.body;

    const complaint = await prisma.complaint.findUnique({
      where: { id },
      include: { feedback: true },
    });

    if (!complaint) {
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

import { prisma } from '../utils/prisma.js';
import { badRequest, notFound } from '../utils/errors.js';
import { escapeCsvCell, sendSuccess } from '../utils/response.js';
import {
  emitNotifications,
  notifyCriticalPriority,
  notifyDepartmentAssigned,
  notifyPublicRemark,
  notifyStatusChange,
} from '../services/notificationService.js';
import { recordAuditLog } from '../services/auditService.js';
import { deleteStoredImages, storeProcessedImages } from '../services/storageService.js';

function buildAdminFilterWhere(query) {
  const where = {};
  if (query.status) where.status = query.status;
  if (query.priority) where.priority = query.priority;
  if (query.categoryId) where.categoryId = query.categoryId;
  if (query.departmentId) where.departmentId = query.departmentId;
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
    const where = buildAdminFilterWhere(query);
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
          priority: true,
          state: true,
          city: true,
          locality: true,
          latitude: true,
          longitude: true,
          resolvedAt: true,
          createdAt: true,
          updatedAt: true,
          citizen: { select: { id: true, fullName: true, email: true } },
          category: { select: { id: true, name: true, iconName: true } },
          department: { select: { id: true, name: true } },
          _count: { select: { images: true, remarks: true } },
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
    const where = buildAdminFilterWhere(query);

    const complaints = await prisma.complaint.findMany({
      where,
      orderBy: [{ priority: 'desc' }, { createdAt: 'desc' }],
      take: 1000,
      select: {
        id: true,
        trackingId: true,
        title: true,
        status: true,
        priority: true,
        city: true,
        locality: true,
        state: true,
        latitude: true,
        longitude: true,
        createdAt: true,
        category: { select: { id: true, name: true } },
        department: { select: { id: true, name: true } },
      },
    });

    return sendSuccess(res, 200, 'Map complaints retrieved', { complaints });
  } catch (err) {
    return next(err);
  }
}

export async function updateComplaintStatus(req, res, next) {
  try {
    const { id } = req.params;
    const { status, remark } = req.body;

    const existing = await prisma.complaint.findUnique({ where: { id } });
    if (!existing) {
      throw notFound('Complaint not found');
    }

    if (existing.status === status && !remark?.trim()) {
      throw badRequest(`Complaint is already marked as ${status.replace('_', ' ')}`);
    }

    const { updated, notifications } = await prisma.$transaction(async (tx) => {
      const nextResolvedAt =
        status === 'RESOLVED' ? existing.resolvedAt || new Date() : null;

      const updatedComplaint = await tx.complaint.update({
        where: { id },
        data: {
          status,
          resolvedAt: nextResolvedAt,
        },
        include: {
          category: { select: { id: true, name: true } },
          department: { select: { id: true, name: true } },
        },
      });

      await tx.complaintStatusHistory.create({
        data: {
          complaintId: id,
          changedById: req.user.id,
          fromStatus: existing.status,
          toStatus: status,
          note: remark?.trim() || `Status updated to ${status.replace('_', ' ')}`,
        },
      });

      if (remark?.trim()) {
        await tx.complaintRemark.create({
          data: {
            complaintId: id,
            authorId: req.user.id,
            content: remark.trim(),
            isPublic: true,
            isResolutionRemark: status === 'RESOLVED',
          },
        });
      }

      const notes = await notifyStatusChange(tx, updatedComplaint, status, remark?.trim());

      await recordAuditLog(tx, {
        actorId: req.user.id,
        action: 'COMPLAINT_STATUS_UPDATED',
        entityType: 'Complaint',
        entityId: id,
        details: {
          trackingId: existing.trackingId,
          fromStatus: existing.status,
          toStatus: status,
        },
        req,
      });

      return { updated: updatedComplaint, notifications: notes };
    });

    emitNotifications(notifications);
    return sendSuccess(res, 200, 'Complaint status updated', { complaint: updated });
  } catch (err) {
    return next(err);
  }
}

export async function bulkUpdateComplaintStatus(req, res, next) {
  try {
    const { complaintIds, status, remark } = req.body;
    const uniqueIds = [...new Set(complaintIds)];

    const complaints = await prisma.complaint.findMany({
      where: { id: { in: uniqueIds } },
    });

    if (complaints.length === 0) {
      throw notFound('No matching complaints found for bulk update');
    }

    const notifications = [];

    await prisma.$transaction(async (tx) => {
      for (const comp of complaints) {
        const nextResolvedAt = status === 'RESOLVED' ? comp.resolvedAt || new Date() : null;
        await tx.complaint.update({
          where: { id: comp.id },
          data: { status, resolvedAt: nextResolvedAt },
        });

        await tx.complaintStatusHistory.create({
          data: {
            complaintId: comp.id,
            changedById: req.user.id,
            fromStatus: comp.status,
            toStatus: status,
            note: remark?.trim() || `Bulk status update to ${status.replace('_', ' ')}`,
          },
        });

        if (remark?.trim()) {
          await tx.complaintRemark.create({
            data: {
              complaintId: comp.id,
              authorId: req.user.id,
              content: remark.trim(),
              isPublic: true,
              isResolutionRemark: status === 'RESOLVED',
            },
          });
        }

        const notes = await notifyStatusChange(tx, comp, status, remark?.trim());
        notifications.push(...notes);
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
    const { priority, note } = req.body;

    const existing = await prisma.complaint.findUnique({ where: { id } });
    if (!existing) {
      throw notFound('Complaint not found');
    }

    const { updated, notifications } = await prisma.$transaction(async (tx) => {
      const updatedComplaint = await tx.complaint.update({
        where: { id },
        data: { priority },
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
          note: note || null,
        },
        req,
      });

      return { updated: updatedComplaint, notifications: notes };
    });

    emitNotifications(notifications);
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
    if (!existing) {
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
    if (!existing) {
      throw notFound('Complaint not found');
    }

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

    if (!existing) {
      throw notFound('Complaint not found');
    }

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

export async function getAdminDashboard(_req, res, next) {
  try {
    const startOfToday = new Date();
    startOfToday.setUTCHours(0, 0, 0, 0);

    const [
      totalComplaints,
      pendingComplaints,
      inProgressComplaints,
      resolvedComplaints,
      criticalComplaints,
      complaintsToday,
      resolvedTimestamps,
      recentCritical,
    ] = await Promise.all([
      prisma.complaint.count(),
      prisma.complaint.count({ where: { status: 'PENDING' } }),
      prisma.complaint.count({ where: { status: 'IN_PROGRESS' } }),
      prisma.complaint.count({ where: { status: 'RESOLVED' } }),
      prisma.complaint.count({ where: { priority: 'CRITICAL', status: { not: 'RESOLVED' } } }),
      prisma.complaint.count({ where: { createdAt: { gte: startOfToday } } }),
      prisma.complaint.findMany({
        where: { status: 'RESOLVED', resolvedAt: { not: null } },
        select: { createdAt: true, resolvedAt: true },
        orderBy: { resolvedAt: 'desc' },
        take: 1000,
      }),
      prisma.complaint.findMany({
        where: { priority: 'CRITICAL', status: { not: 'RESOLVED' } },
        orderBy: { createdAt: 'desc' },
        take: 6,
        select: {
          id: true,
          trackingId: true,
          title: true,
          city: true,
          locality: true,
          status: true,
          priority: true,
          createdAt: true,
          category: { select: { name: true } },
          department: { select: { name: true } },
        },
      }),
    ]);

    const resolutionRate =
      totalComplaints > 0 ? Number(((resolvedComplaints / totalComplaints) * 100).toFixed(1)) : 0;

    let avgResolutionHours = 0;
    if (resolvedTimestamps.length > 0) {
      const sumHours = resolvedTimestamps.reduce((acc, item) => {
        return acc + Math.max(0, (item.resolvedAt.getTime() - item.createdAt.getTime()) / 3600000);
      }, 0);
      avgResolutionHours = Number((sumHours / resolvedTimestamps.length).toFixed(1));
    }

    return sendSuccess(res, 200, 'Dashboard statistics retrieved', {
      stats: {
        totalComplaints,
        pendingComplaints,
        inProgressComplaints,
        resolvedComplaints,
        criticalComplaints,
        resolutionRate,
        avgResolutionHours,
        complaintsToday,
      },
      recentCritical,
    });
  } catch (err) {
    return next(err);
  }
}

export async function getAdminAnalytics(_req, res, next) {
  try {
    const [categories, departments, complaints] = await Promise.all([
      prisma.complaintCategory.findMany({
        orderBy: { sortOrder: 'asc' },
        select: { id: true, name: true },
      }),
      prisma.department.findMany({
        orderBy: { name: 'asc' },
        select: { id: true, name: true },
      }),
      prisma.complaint.findMany({
        select: {
          id: true,
          status: true,
          priority: true,
          categoryId: true,
          departmentId: true,
          city: true,
          createdAt: true,
          resolvedAt: true,
        },
      }),
    ]);

    // Build last 6 calendar months buckets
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
        resolutionRate: 0,
        avgHours: 0,
        _durationSum: 0,
        _durationCount: 0,
      };
      monthBuckets.push(bucket);
      monthMap.set(key, bucket);
    }

    const catMap = new Map(
      categories.map((c) => [c.id, { category: c.name, total: 0, resolved: 0 }])
    );
    const deptMap = new Map(
      departments.map((d) => [
        d.id,
        {
          department: d.name,
          total: 0,
          pending: 0,
          inProgress: 0,
          resolved: 0,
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
      }

      if (c.departmentId && deptMap.has(c.departmentId)) {
        const dEntry = deptMap.get(c.departmentId);
        dEntry.total += 1;
        if (c.status === 'PENDING') dEntry.pending += 1;
        if (c.status === 'IN_PROGRESS') dEntry.inProgress += 1;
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
      byCity,
    });
  } catch (err) {
    return next(err);
  }
}

export async function getAdminDepartmentsWorkload(_req, res, next) {
  try {
    const [departments, groupedCounts, resolvedDurations] = await Promise.all([
      prisma.department.findMany({ orderBy: { name: 'asc' } }),
      prisma.complaint.groupBy({
        by: ['departmentId', 'status'],
        where: { departmentId: { not: null } },
        _count: { _all: true },
      }),
      prisma.complaint.findMany({
        where: { departmentId: { not: null }, status: 'RESOLVED', resolvedAt: { not: null } },
        select: { departmentId: true, createdAt: true, resolvedAt: true },
      }),
    ]);

    const statsMap = new Map(
      departments.map((d) => [
        d.id,
        {
          ...d,
          totalComplaints: 0,
          pendingComplaints: 0,
          inProgressComplaints: 0,
          resolvedComplaints: 0,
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
    const where = buildAdminFilterWhere(query);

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
      'Priority',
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
          row.priority,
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

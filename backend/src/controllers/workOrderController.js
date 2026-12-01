import crypto from 'node:crypto';
import { prisma } from '../utils/prisma.js';
import { badRequest, forbidden, notFound } from '../utils/errors.js';
import { sendSuccess } from '../utils/response.js';
import { recordAuditLog } from '../services/auditService.js';
import { createNotifications, emitNotifications } from '../services/notificationService.js';
import { storeProcessedImages, deleteStoredImages } from '../services/storageService.js';
import { transitionComplaintLifecycle } from '../services/lifecycleService.js';
import { emitComplaintRealtimeEvent, emitWorkOrderRealtimeEvent } from '../services/socketService.js';

function generateWorkOrderNumber() {
  const year = new Date().getUTCFullYear();
  const token = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `WO-${year}-${token}`;
}

const WORK_ORDER_INCLUDE = {
  department: { select: { id: true, name: true, code: true } },
  assignedWorker: {
    select: {
      id: true,
      fullName: true,
      email: true,
      phone: true,
      fieldWorkerProfile: {
        select: { badgeNumber: true, specialization: true, vehicleCode: true },
      },
    },
  },
  assignedBy: { select: { id: true, fullName: true, role: true } },
  complaint: {
    select: {
      id: true,
      trackingId: true,
      title: true,
      description: true,
      priority: true,
      priorityScore: true,
      status: true,
      lifecycleStatus: true,
      city: true,
      locality: true,
      address: true,
      landmark: true,
      latitude: true,
      longitude: true,
      slaDueAt: true,
      category: { select: { id: true, name: true } },
      images: {
        orderBy: { createdAt: 'asc' },
        select: { id: true, imageType: true, mimeType: true, createdAt: true },
      },
    },
  },
  activities: {
    orderBy: { createdAt: 'asc' },
    include: {
      actor: { select: { id: true, fullName: true, role: true } },
    },
  },
};

export async function listWorkOrders(req, res, next) {
  try {
    const status = req.query.status || undefined;
    const where = {
      ...(status ? { status } : {}),
    };

    if (req.user.role === 'FIELD_WORKER') {
      where.assignedWorkerId = req.user.id;
    } else if (req.user.role === 'DEPARTMENT_MANAGER') {
      if (!req.user.departmentId) {
        return sendSuccess(res, 200, 'Work orders retrieved', { workOrders: [] });
      }
      where.departmentId = req.user.departmentId;
    } else if (req.query.departmentId) {
      where.departmentId = req.query.departmentId;
    }

    const workOrders = await prisma.workOrder.findMany({
      where,
      orderBy: [{ dueAt: 'asc' }, { createdAt: 'desc' }],
      take: 100,
      include: WORK_ORDER_INCLUDE,
    });

    return sendSuccess(res, 200, 'Work orders retrieved', { workOrders });
  } catch (err) {
    return next(err);
  }
}

export async function listAvailableWorkers(req, res, next) {
  try {
    const departmentId =
      req.user.role === 'DEPARTMENT_MANAGER'
        ? req.user.departmentId
        : req.query.departmentId || undefined;

    const workers = await prisma.user.findMany({
      where: {
        role: 'FIELD_WORKER',
        isActive: true,
        ...(departmentId ? { departmentId } : {}),
      },
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        departmentId: true,
        department: { select: { id: true, name: true } },
        fieldWorkerProfile: true,
        _count: {
          select: {
            assignedWorkOrders: {
              where: { status: { in: ['ASSIGNED', 'ACCEPTED', 'IN_PROGRESS', 'PAUSED'] } },
            },
          },
        },
      },
      orderBy: { fullName: 'asc' },
    });

    return sendSuccess(res, 200, 'Field workers retrieved', {
      workers: workers.map((w) => ({
        ...w,
        activeTaskCount: w._count.assignedWorkOrders,
      })),
    });
  } catch (err) {
    return next(err);
  }
}

export async function getWorkerStats(req, res, next) {
  try {
    const workerId = req.user.role === 'FIELD_WORKER' ? req.user.id : req.query.workerId || req.user.id;
    const now = new Date();

    const [profile, tasks, recentActivity] = await Promise.all([
      prisma.fieldWorkerProfile.findUnique({ where: { userId: workerId } }),
      prisma.workOrder.findMany({
        where: { assignedWorkerId: workerId },
        include: {
          complaint: {
            select: { id: true, trackingId: true, title: true, priority: true, locality: true, city: true },
          },
        },
        orderBy: [{ dueAt: 'asc' }, { createdAt: 'desc' }],
      }),
      prisma.workOrderActivity.findMany({
        where: { actorId: workerId },
        orderBy: { createdAt: 'desc' },
        take: 15,
        include: {
          workOrder: { select: { workOrderNumber: true } },
        },
      }),
    ]);

    const activeTasks = tasks.filter((t) => ['ASSIGNED', 'ACCEPTED', 'IN_PROGRESS', 'PAUSED'].includes(t.status));
    const overdueTasks = activeTasks.filter((t) => t.dueAt && t.dueAt.getTime() < now.getTime());
    const completedTasks = tasks.filter((t) => ['COMPLETED', 'VERIFIED'].includes(t.status));
    const estimatedHours = activeTasks.reduce((acc, t) => acc + (t.estimatedHours || 2), 0);

    return sendSuccess(res, 200, 'Field worker statistics retrieved', {
      profile,
      summary: {
        activeCount: activeTasks.length,
        overdueCount: overdueTasks.length,
        completedCount: completedTasks.length,
        estimatedWorkloadHours: Number(estimatedHours.toFixed(1)),
      },
      schedule: activeTasks.slice(0, 10),
      recentActivity,
    });
  } catch (err) {
    return next(err);
  }
}

export async function createWorkOrder(req, res, next) {
  try {
    const { complaintId, assignedWorkerId, instructions, estimatedHours, dueAt } = req.body;

    const [complaint, worker] = await Promise.all([
      prisma.complaint.findUnique({ where: { id: complaintId } }),
      prisma.user.findUnique({
        where: { id: assignedWorkerId },
        include: { fieldWorkerProfile: true },
      }),
    ]);

    if (!complaint || complaint.deletedAt) {
      throw notFound('Complaint not found');
    }
    if (!worker || !worker.isActive || worker.role !== 'FIELD_WORKER') {
      throw badRequest('Selected assignee must be an active Field Worker', null, 'INVALID_WORKER');
    }

    if (req.user.role === 'DEPARTMENT_MANAGER') {
      if (!req.user.departmentId || (complaint.departmentId && complaint.departmentId !== req.user.departmentId)) {
        throw forbidden('Department managers can only dispatch work orders for their own department');
      }
      if (worker.departmentId && worker.departmentId !== req.user.departmentId) {
        throw forbidden('Field worker belongs to a different department');
      }
    }

    const effectiveDeptId = complaint.departmentId || worker.departmentId || req.user.departmentId;
    if (!effectiveDeptId) {
      throw badRequest('Assign a municipal department to the complaint before creating a work order', null, 'DEPARTMENT_REQUIRED');
    }

    const { workOrder, updatedComplaint, notifications } = await prisma.$transaction(async (tx) => {
      let currentComplaint = complaint;
      if (!currentComplaint.departmentId) {
        currentComplaint = await tx.complaint.update({
          where: { id: complaint.id },
          data: { departmentId: effectiveDeptId },
        });
      }

      const createdWo = await tx.workOrder.create({
        data: {
          workOrderNumber: generateWorkOrderNumber(),
          complaintId: complaint.id,
          departmentId: effectiveDeptId,
          assignedWorkerId: worker.id,
          assignedById: req.user.id,
          status: 'ASSIGNED',
          instructions,
          estimatedHours: estimatedHours ?? 3,
          dueAt: dueAt ? new Date(dueAt) : complaint.slaDueAt || new Date(Date.now() + 24 * 3600000),
        },
        include: WORK_ORDER_INCLUDE,
      });

      await tx.workOrderActivity.create({
        data: {
          workOrderId: createdWo.id,
          actorId: req.user.id,
          action: 'WORK_ORDER_ASSIGNED',
          previousStatus: null,
          newStatus: 'ASSIGNED',
          remarks: instructions,
        },
      });

      let lifecycleRes = { updatedComplaint: currentComplaint, notifications: [] };
      if (['SUBMITTED', 'UNDER_REVIEW', 'VERIFIED', 'REOPENED'].includes(currentComplaint.lifecycleStatus)) {
        lifecycleRes = await transitionComplaintLifecycle(tx, {
          complaint: currentComplaint,
          toLifecycleStatus: 'ASSIGNED',
          actorId: req.user.id,
          note: `Work order ${createdWo.workOrderNumber} assigned to field technician ${worker.fullName}.`,
          req,
        });
      }

      const workerNotes = await createNotifications(tx, [
        {
          userId: worker.id,
          complaintId: complaint.id,
          type: 'WORK_ORDER_ASSIGNED',
          title: `New Work Order: ${createdWo.workOrderNumber}`,
          message: `Assigned ${complaint.trackingId} (${complaint.title}) in ${complaint.locality}.`,
        },
      ]);

      await recordAuditLog(tx, {
        actorId: req.user.id,
        action: 'WORK_ORDER_CREATED',
        entityType: 'WorkOrder',
        entityId: createdWo.id,
        details: {
          workOrderNumber: createdWo.workOrderNumber,
          complaintId: complaint.id,
          assignedWorkerId: worker.id,
        },
        req,
      });

      return {
        workOrder: createdWo,
        updatedComplaint: lifecycleRes.updatedComplaint,
        notifications: [...lifecycleRes.notifications, ...workerNotes],
      };
    });

    emitNotifications(notifications);
    emitWorkOrderRealtimeEvent('workorder:assigned', workOrder);
    emitComplaintRealtimeEvent('complaint:updated', updatedComplaint);

    return sendSuccess(res, 201, 'Work order created and dispatched', { workOrder });
  } catch (err) {
    return next(err);
  }
}

async function runWorkerStatusAction(req, res, next, actionConfig) {
  let storedFiles = [];
  try {
    const { id } = req.params;
    const { remarks = '', difficultyNotes = '' } = req.body || {};

    const workOrder = await prisma.workOrder.findUnique({
      where: { id },
      include: { complaint: true },
    });
    if (!workOrder) {
      throw notFound('Work order not found');
    }

    if (workOrder.assignedWorkerId !== req.user.id && !['ADMIN', 'SUPER_ADMIN', 'DEPARTMENT_MANAGER'].includes(req.user.role)) {
      throw forbidden('You are not assigned to this work order');
    }

    if (!actionConfig.allowedFrom.includes(workOrder.status)) {
      throw badRequest(
        `Cannot ${actionConfig.actionName.toLowerCase()} from work order status ${workOrder.status}`,
        null,
        'INVALID_WORK_ORDER_TRANSITION'
      );
    }

    if (actionConfig.requireRemarks && remarks.trim().length < 5) {
      throw badRequest('Completion remarks (at least 5 characters) are required', null, 'REMARK_REQUIRED');
    }

    const uploadedFiles = req.files || [];
    if (uploadedFiles.length > 0) {
      storedFiles = await storeProcessedImages(uploadedFiles);
    }

    const now = new Date();
    const { updatedWo, updatedComplaint, notifications } = await prisma.$transaction(async (tx) => {
      const evidenceIds = [];
      for (const file of storedFiles) {
        const img = await tx.complaintImage.create({
          data: {
            complaintId: workOrder.complaintId,
            uploadedById: req.user.id,
            workOrderId: workOrder.id,
            imageType: actionConfig.imageType || 'PROGRESS_EVIDENCE',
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

      const updateFields = {
        status: actionConfig.nextStatus,
        ...(actionConfig.nextStatus === 'ACCEPTED' ? { acceptedAt: workOrder.acceptedAt || now } : {}),
        ...(actionConfig.nextStatus === 'IN_PROGRESS' ? { startedAt: workOrder.startedAt || now, pausedAt: null } : {}),
        ...(actionConfig.nextStatus === 'PAUSED' ? { pausedAt: now } : {}),
        ...(actionConfig.nextStatus === 'COMPLETED' ? { completedAt: now, completionRemarks: remarks.trim() } : {}),
        ...(difficultyNotes.trim() ? { difficultyNotes: difficultyNotes.trim() } : {}),
      };

      const savedWo = await tx.workOrder.update({
        where: { id: workOrder.id },
        data: updateFields,
        include: WORK_ORDER_INCLUDE,
      });

      await tx.workOrderActivity.create({
        data: {
          workOrderId: workOrder.id,
          actorId: req.user.id,
          action: actionConfig.actionName,
          previousStatus: workOrder.status,
          newStatus: actionConfig.nextStatus,
          remarks: remarks.trim() || difficultyNotes.trim() || null,
          evidenceImageIds: evidenceIds.length ? evidenceIds : undefined,
        },
      });

      let complaintAfter = workOrder.complaint;
      const notes = [];

      if (
        actionConfig.complaintLifecycleTarget &&
        workOrder.complaint.lifecycleStatus !== actionConfig.complaintLifecycleTarget &&
        ['ASSIGNED', 'IN_PROGRESS', 'VERIFIED', 'REOPENED'].includes(workOrder.complaint.lifecycleStatus)
      ) {
        const resLc = await transitionComplaintLifecycle(tx, {
          complaint: workOrder.complaint,
          toLifecycleStatus: actionConfig.complaintLifecycleTarget,
          actorId: req.user.id,
          note: remarks.trim() || `${actionConfig.actionName} by field technician.`,
          evidenceImageIds: evidenceIds,
          req,
        });
        complaintAfter = resLc.updatedComplaint;
        notes.push(...resLc.notifications);
      }

      if (actionConfig.nextStatus === 'COMPLETED') {
        const profile = await tx.fieldWorkerProfile.findUnique({ where: { userId: workOrder.assignedWorkerId } });
        if (profile) {
          const durationHrs = workOrder.startedAt
            ? Math.max(0.2, (now.getTime() - workOrder.startedAt.getTime()) / 3600000)
            : 2;
          const prevCount = profile.completedTasksCount || 0;
          const nextCount = prevCount + 1;
          const nextAvg = Number((((profile.avgCompletionHours || 0) * prevCount + durationHrs) / nextCount).toFixed(1));
          await tx.fieldWorkerProfile.update({
            where: { userId: workOrder.assignedWorkerId },
            data: { completedTasksCount: nextCount, avgCompletionHours: nextAvg },
          });
        }

        const supervisors = await tx.user.findMany({
          where: {
            isActive: true,
            OR: [
              { role: { in: ['ADMIN', 'SUPER_ADMIN'] } },
              { role: 'DEPARTMENT_MANAGER', departmentId: workOrder.departmentId },
            ],
          },
          select: { id: true },
        });
        if (supervisors.length > 0) {
          const supNotes = await createNotifications(
            tx,
            supervisors.map((s) => ({
              userId: s.id,
              complaintId: workOrder.complaintId,
              type: 'REPAIR_VERIFICATION_READY',
              title: `Repair Completed: ${workOrder.complaint.trackingId}`,
              message: `Work order ${workOrder.workOrderNumber} completed and awaiting quality verification.`,
            }))
          );
          notes.push(...supNotes);
        }
      }

      await recordAuditLog(tx, {
        actorId: req.user.id,
        action: `WORK_ORDER_${actionConfig.actionName}`,
        entityType: 'WorkOrder',
        entityId: workOrder.id,
        details: { workOrderNumber: workOrder.workOrderNumber, toStatus: actionConfig.nextStatus },
        req,
      });

      return { updatedWo: savedWo, updatedComplaint: complaintAfter, notifications: notes };
    });

    emitNotifications(notifications);
    emitWorkOrderRealtimeEvent('workorder:updated', updatedWo);
    emitComplaintRealtimeEvent('complaint:updated', updatedComplaint);

    return sendSuccess(res, 200, `Work order ${actionConfig.actionName.toLowerCase().replace(/_/g, ' ')}`, {
      workOrder: updatedWo,
    });
  } catch (err) {
    if (storedFiles.length > 0) {
      await deleteStoredImages(storedFiles).catch(() => {});
    }
    return next(err);
  }
}

export const acceptWorkOrder = (req, res, next) =>
  runWorkerStatusAction(req, res, next, {
    actionName: 'ACCEPTED',
    allowedFrom: ['ASSIGNED'],
    nextStatus: 'ACCEPTED',
  });

export const startWorkOrder = (req, res, next) =>
  runWorkerStatusAction(req, res, next, {
    actionName: 'STARTED',
    allowedFrom: ['ASSIGNED', 'ACCEPTED', 'PAUSED'],
    nextStatus: 'IN_PROGRESS',
    complaintLifecycleTarget: 'IN_PROGRESS',
    imageType: 'PROGRESS_EVIDENCE',
  });

export const pauseWorkOrder = (req, res, next) =>
  runWorkerStatusAction(req, res, next, {
    actionName: 'PAUSED',
    allowedFrom: ['IN_PROGRESS'],
    nextStatus: 'PAUSED',
  });

export const uploadWorkOrderProgress = (req, res, next) =>
  runWorkerStatusAction(req, res, next, {
    actionName: 'PROGRESS_UPLOADED',
    allowedFrom: ['ACCEPTED', 'IN_PROGRESS', 'PAUSED'],
    nextStatus: 'IN_PROGRESS',
    imageType: 'PROGRESS_EVIDENCE',
  });

export const completeWorkOrder = (req, res, next) =>
  runWorkerStatusAction(req, res, next, {
    actionName: 'COMPLETED',
    allowedFrom: ['ACCEPTED', 'IN_PROGRESS', 'PAUSED'],
    nextStatus: 'COMPLETED',
    complaintLifecycleTarget: 'REPAIR_COMPLETED',
    imageType: 'RESOLUTION_EVIDENCE',
    requireRemarks: true,
  });

export async function verifyWorkOrder(req, res, next) {
  try {
    const { id } = req.params;
    const { decision, remarks } = req.body;

    const workOrder = await prisma.workOrder.findUnique({
      where: { id },
      include: { complaint: true },
    });
    if (!workOrder) {
      throw notFound('Work order not found');
    }

    if (req.user.role === 'DEPARTMENT_MANAGER' && workOrder.departmentId !== req.user.departmentId) {
      throw forbidden('Department managers can only verify work orders in their own department');
    }

    if (workOrder.status !== 'COMPLETED') {
      throw badRequest('Only completed work orders can undergo quality verification');
    }

    const { updatedWo, updatedComplaint, notifications } = await prisma.$transaction(async (tx) => {
      const savedWo = await tx.workOrder.update({
        where: { id },
        data: {
          status: decision,
          verifiedAt: new Date(),
          verifiedById: req.user.id,
        },
        include: WORK_ORDER_INCLUDE,
      });

      await tx.workOrderActivity.create({
        data: {
          workOrderId: id,
          actorId: req.user.id,
          action: `QUALITY_${decision}`,
          previousStatus: 'COMPLETED',
          newStatus: decision,
          remarks,
        },
      });

      const targetLifecycle = decision === 'VERIFIED' ? 'RESOLVED' : 'IN_PROGRESS';
      const lifecycleRes = await transitionComplaintLifecycle(tx, {
        complaint: workOrder.complaint,
        toLifecycleStatus: targetLifecycle,
        actorId: req.user.id,
        note: remarks,
        allowSimplifiedShortcut: true,
        req,
      });

      return {
        updatedWo: savedWo,
        updatedComplaint: lifecycleRes.updatedComplaint,
        notifications: lifecycleRes.notifications,
      };
    });

    emitNotifications(notifications);
    emitWorkOrderRealtimeEvent('workorder:updated', updatedWo);
    emitComplaintRealtimeEvent('complaint:updated', updatedComplaint);

    return sendSuccess(res, 200, `Work order ${decision.toLowerCase()}`, { workOrder: updatedWo });
  } catch (err) {
    return next(err);
  }
}

export async function updateWorkerLocationConsent(req, res, next) {
  try {
    const { locationConsentGranted, latitude, longitude, isAvailable } = req.body;

    const profile = await prisma.fieldWorkerProfile.findUnique({
      where: { userId: req.user.id },
    });
    if (!profile) {
      throw notFound('Field worker profile not found');
    }

    const updated = await prisma.fieldWorkerProfile.update({
      where: { userId: req.user.id },
      data: {
        locationConsentGranted,
        ...(isAvailable !== undefined ? { isAvailable } : {}),
        ...(locationConsentGranted && latitude !== undefined && longitude !== undefined
          ? { lastKnownLat: latitude, lastKnownLng: longitude, lastLocationUpdatedAt: new Date() }
          : !locationConsentGranted
            ? { lastKnownLat: null, lastKnownLng: null, lastLocationUpdatedAt: null }
            : {}),
      },
    });

    return sendSuccess(res, 200, 'Field worker availability and location consent updated', { profile: updated });
  } catch (err) {
    return next(err);
  }
}

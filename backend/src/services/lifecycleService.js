import { badRequest } from '../utils/errors.js';
import { recordAuditLog } from './auditService.js';
import { createNotifications } from './notificationService.js';

export const LIFECYCLE_STATUSES = [
  'SUBMITTED',
  'UNDER_REVIEW',
  'VERIFIED',
  'ASSIGNED',
  'IN_PROGRESS',
  'REPAIR_COMPLETED',
  'QUALITY_VERIFICATION',
  'RESOLVED',
  'REOPENED',
  'DUPLICATE',
  'REJECTED',
  'CANCELLED',
];

export const ALLOWED_LIFECYCLE_TRANSITIONS = {
  SUBMITTED: ['UNDER_REVIEW', 'VERIFIED', 'ASSIGNED', 'DUPLICATE', 'REJECTED', 'CANCELLED'],
  UNDER_REVIEW: ['VERIFIED', 'ASSIGNED', 'DUPLICATE', 'REJECTED', 'CANCELLED'],
  VERIFIED: ['ASSIGNED', 'IN_PROGRESS', 'DUPLICATE', 'REJECTED', 'CANCELLED'],
  ASSIGNED: ['IN_PROGRESS', 'VERIFIED', 'CANCELLED'],
  IN_PROGRESS: ['REPAIR_COMPLETED', 'ASSIGNED', 'CANCELLED'],
  REPAIR_COMPLETED: ['QUALITY_VERIFICATION', 'IN_PROGRESS', 'RESOLVED'],
  QUALITY_VERIFICATION: ['RESOLVED', 'IN_PROGRESS', 'REOPENED'],
  RESOLVED: ['REOPENED'],
  REOPENED: ['UNDER_REVIEW', 'VERIFIED', 'ASSIGNED', 'IN_PROGRESS'],
  DUPLICATE: ['UNDER_REVIEW'],
  REJECTED: ['UNDER_REVIEW'],
  CANCELLED: [],
};

const REMARK_REQUIRED_STATUSES = new Set(['RESOLVED', 'REJECTED', 'DUPLICATE', 'REOPENED', 'CANCELLED']);

export function deriveCitizenStatus(lifecycleStatus) {
  if (['SUBMITTED', 'UNDER_REVIEW', 'VERIFIED', 'REOPENED'].includes(lifecycleStatus)) {
    return 'PENDING';
  }
  if (['ASSIGNED', 'IN_PROGRESS', 'REPAIR_COMPLETED', 'QUALITY_VERIFICATION'].includes(lifecycleStatus)) {
    return 'IN_PROGRESS';
  }
  return 'RESOLVED';
}

export function canTransitionLifecycle(fromLifecycleStatus, toLifecycleStatus) {
  if (fromLifecycleStatus === toLifecycleStatus) return false;
  const allowed = ALLOWED_LIFECYCLE_TRANSITIONS[fromLifecycleStatus] || [];
  return allowed.includes(toLifecycleStatus);
}

/**
 * Resolve target lifecycle status when an admin uses the simplified status API (PENDING / IN_PROGRESS / RESOLVED)
 * while still blocking invalid backward jumps (e.g. RESOLVED -> PENDING without REOPENED).
 */
export function resolveSimplifiedTransition(currentLifecycleStatus, targetSimpleStatus) {
  if (targetSimpleStatus === 'RESOLVED') {
    if (currentLifecycleStatus === 'RESOLVED') return null;
    if (['DUPLICATE', 'REJECTED', 'CANCELLED'].includes(currentLifecycleStatus)) return null;
    return 'RESOLVED';
  }
  if (targetSimpleStatus === 'IN_PROGRESS') {
    if (currentLifecycleStatus === 'RESOLVED') return null;
    if (['IN_PROGRESS', 'ASSIGNED', 'REPAIR_COMPLETED', 'QUALITY_VERIFICATION'].includes(currentLifecycleStatus)) {
      return null;
    }
    return 'IN_PROGRESS';
  }
  if (targetSimpleStatus === 'PENDING') {
    if (currentLifecycleStatus === 'RESOLVED') return 'REOPENED';
    if (['SUBMITTED', 'UNDER_REVIEW', 'VERIFIED', 'REOPENED'].includes(currentLifecycleStatus)) return null;
    return 'UNDER_REVIEW';
  }
  return null;
}

export async function transitionComplaintLifecycle(
  tx,
  {
    complaint,
    toLifecycleStatus,
    actorId,
    note = '',
    evidenceImageIds = null,
    allowSimplifiedShortcut = false,
    req = null,
  }
) {
  const fromLifecycleStatus = complaint.lifecycleStatus || 'SUBMITTED';

  if (!allowSimplifiedShortcut && !canTransitionLifecycle(fromLifecycleStatus, toLifecycleStatus)) {
    throw badRequest(
      `Invalid status transition from ${fromLifecycleStatus} to ${toLifecycleStatus}`,
      {
        fromLifecycleStatus,
        toLifecycleStatus,
        allowedNext: ALLOWED_LIFECYCLE_TRANSITIONS[fromLifecycleStatus] || [],
      },
      'INVALID_STATUS_TRANSITION'
    );
  }

  if (allowSimplifiedShortcut && fromLifecycleStatus === 'RESOLVED' && toLifecycleStatus !== 'REOPENED') {
    throw badRequest(
      'Resolved complaints can only transition to REOPENED.',
      { fromLifecycleStatus, toLifecycleStatus },
      'INVALID_STATUS_TRANSITION'
    );
  }

  const trimmedNote = String(note || '').trim();
  if (REMARK_REQUIRED_STATUSES.has(toLifecycleStatus) && trimmedNote.length < 5) {
    throw badRequest(
      `Remarks (at least 5 characters) are required when moving a complaint to ${toLifecycleStatus.replace(/_/g, ' ')}.`,
      null,
      'REMARK_REQUIRED'
    );
  }

  const fromSimpleStatus = complaint.status;
  const toSimpleStatus = deriveCitizenStatus(toLifecycleStatus);
  const now = new Date();

  const updateData = {
    lifecycleStatus: toLifecycleStatus,
    status: toSimpleStatus,
    ...(toLifecycleStatus === 'VERIFIED' ? { verifiedAt: complaint.verifiedAt || now, verifiedById: actorId } : {}),
    ...(toLifecycleStatus === 'RESOLVED' ? { resolvedAt: complaint.resolvedAt || now } : {}),
    ...(toLifecycleStatus === 'REOPENED' ? { resolvedAt: null } : {}),
    ...(toSimpleStatus !== 'RESOLVED' && toLifecycleStatus !== 'RESOLVED' ? { resolvedAt: null } : {}),
  };

  const updatedComplaint = await tx.complaint.update({
    where: { id: complaint.id },
    data: updateData,
    include: {
      category: { select: { id: true, name: true } },
      department: { select: { id: true, name: true } },
      ward: { select: { id: true, name: true, code: true } },
    },
  });

  await tx.complaintStatusHistory.create({
    data: {
      complaintId: complaint.id,
      changedById: actorId,
      fromStatus: fromSimpleStatus,
      toStatus: toSimpleStatus,
      fromLifecycleStatus,
      toLifecycleStatus,
      note: trimmedNote || `Status updated to ${toLifecycleStatus.replace(/_/g, ' ')}`,
      evidenceImageIds: evidenceImageIds?.length ? evidenceImageIds : undefined,
    },
  });

  if (trimmedNote) {
    await tx.complaintRemark.create({
      data: {
        complaintId: complaint.id,
        authorId: actorId,
        content: trimmedNote,
        isPublic: true,
        isResolutionRemark: toLifecycleStatus === 'RESOLVED',
      },
    });
  }

  const notifType =
    toLifecycleStatus === 'RESOLVED'
      ? 'COMPLAINT_RESOLVED'
      : toLifecycleStatus === 'REOPENED'
        ? 'COMPLAINT_REOPENED'
        : toLifecycleStatus === 'QUALITY_VERIFICATION' || toLifecycleStatus === 'REPAIR_COMPLETED'
          ? 'REPAIR_VERIFICATION_READY'
          : 'STATUS_UPDATED';

  const notifications = await createNotifications(tx, [
    {
      userId: complaint.citizenId,
      complaintId: complaint.id,
      type: notifType,
      title: `Complaint ${complaint.trackingId}: ${toLifecycleStatus.replace(/_/g, ' ')}`,
      message: `${complaint.title} moved to ${toLifecycleStatus.replace(/_/g, ' ')}.${trimmedNote ? ` Note: ${trimmedNote}` : ''}`,
    },
  ]);

  await recordAuditLog(tx, {
    actorId,
    action: 'COMPLAINT_LIFECYCLE_TRANSITIONED',
    entityType: 'Complaint',
    entityId: complaint.id,
    details: {
      trackingId: complaint.trackingId,
      fromStatus: fromSimpleStatus,
      toStatus: toSimpleStatus,
      fromLifecycleStatus,
      toLifecycleStatus,
    },
    req,
  });

  return { updatedComplaint, notifications };
}

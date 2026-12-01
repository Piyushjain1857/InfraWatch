import { EventEmitter } from "node:events";
import { prisma } from "../utils/prisma.js";
import { emitSocketNotification } from "./socketService.js";

const notificationBus = new EventEmitter();
notificationBus.setMaxListeners(500);

export function subscribeToUserNotifications(userId, listener) {
  const channel = `user:${userId}`;
  notificationBus.on(channel, listener);
  return () => notificationBus.off(channel, listener);
}

export function emitNotifications(notifications) {
  for (const note of notifications || []) {
    notificationBus.emit(`user:${note.userId}`, note);
    emitSocketNotification(note);
  }
}

export async function createNotifications(tx, records) {
  if (!records?.length) return [];
  const created = [];
  for (const rec of records) {
    const item = await tx.notification.create({ data: rec });
    created.push(item);
  }
  return created;
}

export async function notifyComplaintSubmitted(tx, complaint, categoryName) {
  const notifications = [
    {
      userId: complaint.citizenId,
      complaintId: complaint.id,
      type: "COMPLAINT_SUBMITTED",
      title: "Complaint Submitted Successfully",
      message: `Your report ${complaint.trackingId} (${categoryName}) has been registered and is pending review.`,
    },
  ];

  const admins = await tx.user.findMany({
    where: { role: { in: ["ADMIN", "SUPER_ADMIN"] }, isActive: true },
    select: { id: true },
  });

  for (const admin of admins) {
    notifications.push({
      userId: admin.id,
      complaintId: complaint.id,
      type: "ADMIN_NEW_COMPLAINT",
      title: `New Infrastructure Report: ${complaint.trackingId}`,
      message: `${complaint.title} reported in ${complaint.city} (${categoryName}).`,
    });
  }

  return createNotifications(tx, notifications);
}

export async function notifyStatusChange(tx, complaint, toStatus, remarkText) {
  const isResolved = toStatus === "RESOLVED";
  const label = toStatus.replace(/_/g, " ");
  return createNotifications(tx, [
    {
      userId: complaint.citizenId,
      complaintId: complaint.id,
      type: isResolved ? "COMPLAINT_RESOLVED" : "STATUS_UPDATED",
      title: isResolved
        ? `Complaint ${complaint.trackingId} Resolved`
        : `Complaint ${complaint.trackingId} Status Updated`,
      message: isResolved
        ? `Your complaint "${complaint.title}" has been marked Resolved. ${remarkText ? `Note: ${remarkText}` : ""}`.trim()
        : `Status changed to ${label}.${remarkText ? ` Note: ${remarkText}` : ""}`,
    },
  ]);
}

export async function notifyDepartmentAssigned(tx, complaint, department) {
  const payloads = [
    {
      userId: complaint.citizenId,
      complaintId: complaint.id,
      type: "DEPARTMENT_ASSIGNED",
      title: `Department Assigned: ${complaint.trackingId}`,
      message: department
        ? `Your complaint has been assigned to ${department.name}.`
        : `Department assignment for your complaint has been updated.`,
    },
  ];

  if (department) {
    const deptStaff = await tx.user.findMany({
      where: {
        role: { in: ["ADMIN", "SUPER_ADMIN", "DEPARTMENT_MANAGER"] },
        isActive: true,
        departmentId: department.id,
      },
      select: { id: true },
    });

    for (const staff of deptStaff) {
      payloads.push({
        userId: staff.id,
        complaintId: complaint.id,
        type: "DEPARTMENT_ASSIGNED",
        title: `Assigned to ${department.name}: ${complaint.trackingId}`,
        message: `"${complaint.title}" (${complaint.city}) was assigned to your department.`,
      });
    }
  }

  return createNotifications(tx, payloads);
}

export async function notifyCriticalPriority(tx, complaint) {
  const admins = await tx.user.findMany({
    where: { role: { in: ["ADMIN", "SUPER_ADMIN"] }, isActive: true },
    select: { id: true },
  });

  const payloads = admins.map((admin) => ({
    userId: admin.id,
    complaintId: complaint.id,
    type: "CRITICAL_ALERT",
    title: `CRITICAL Priority Alert: ${complaint.trackingId}`,
    message: `"${complaint.title}" in ${complaint.city} has been escalated to CRITICAL priority.`,
  }));

  return createNotifications(tx, payloads);
}

export async function notifyPublicRemark(tx, complaint, content) {
  const excerpt =
    content.length > 140 ? `${content.slice(0, 137)}...` : content;
  return createNotifications(tx, [
    {
      userId: complaint.citizenId,
      complaintId: complaint.id,
      type: "REMARK_ADDED",
      title: `New Official Remark on ${complaint.trackingId}`,
      message: excerpt,
    },
  ]);
}

export async function listUserNotifications(
  userId,
  { page = 1, limit = 20, unreadOnly = false },
) {
  const where = {
    userId,
    ...(unreadOnly ? { isRead: false } : {}),
  };
  const skip = (page - 1) * limit;

  const [items, total, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip,
      take: limit,
      include: {
        complaint: {
          select: {
            id: true,
            trackingId: true,
            title: true,
            status: true,
            lifecycleStatus: true,
          },
        },
      },
    }),
    prisma.notification.count({ where }),
    prisma.notification.count({ where: { userId, isRead: false } }),
  ]);

  return {
    items,
    unreadCount,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

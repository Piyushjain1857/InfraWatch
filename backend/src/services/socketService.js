import { Server as SocketIOServer } from 'socket.io';
import { env } from '../utils/env.js';
import { ACCESS_COOKIE } from '../utils/cookies.js';
import { verifyAccessToken } from '../utils/crypto.js';
import { prisma } from '../utils/prisma.js';
import { logger } from '../utils/logger.js';

let ioInstance = null;
let dashboardInvalidationTimer = null;

function parseCookiesFromHeader(cookieHeader = '') {
  const result = {};
  for (const part of String(cookieHeader || '').split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      try {
        result[k] = decodeURIComponent(v);
      } catch {
        result[k] = v;
      }
    }
  }
  return result;
}

export function initSocketServer(httpServer) {
  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: (origin, callback) => {
        if (!origin || env.ALLOWED_ORIGINS.includes(origin)) {
          return callback(null, true);
        }
        return callback(new Error('Origin not allowed by Socket.IO CORS'));
      },
      credentials: true,
    },
    transports: ['websocket', 'polling'],
  });

  io.use(async (socket, next) => {
    try {
      const parsedCookies = parseCookiesFromHeader(socket.handshake.headers?.cookie || '');
      const authHeader = socket.handshake.auth?.token || socket.handshake.headers?.authorization;
      const bearerToken =
        typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
          ? authHeader.slice(7).trim()
          : typeof authHeader === 'string'
            ? authHeader.trim()
            : null;

      const token = parsedCookies[ACCESS_COOKIE] || bearerToken;
      if (!token) {
        return next(new Error('UNAUTHORIZED'));
      }

      const payload = verifyAccessToken(token);
      if (payload.sid) {
        const session = await prisma.session.findUnique({
          where: { id: payload.sid },
          select: { revokedAt: true, expiresAt: true },
        });
        if (!session || session.revokedAt !== null || session.expiresAt <= new Date()) {
          return next(new Error('SESSION_REVOKED'));
        }
      }

      const user = await prisma.user.findUnique({
        where: { id: payload.sub },
        select: { id: true, fullName: true, role: true, departmentId: true, isActive: true },
      });
      if (!user || !user.isActive) {
        return next(new Error('ACCOUNT_INACTIVE'));
      }

      socket.user = user;
      return next();
    } catch {
      return next(new Error('INVALID_TOKEN'));
    }
  });

  io.on('connection', (socket) => {
    const user = socket.user;
    socket.join(`user:${user.id}`);

    if (['ADMIN', 'SUPER_ADMIN', 'AUDITOR'].includes(user.role)) {
      socket.join('admin:command');
    }
    if (user.departmentId) {
      socket.join(`department:${user.departmentId}`);
    }

    socket.emit('socket:ready', {
      userId: user.id,
      role: user.role,
      connectedAt: new Date().toISOString(),
    });

    socket.on('complaint:subscribe', async (complaintId, ack) => {
      try {
        if (!complaintId || typeof complaintId !== 'string') {
          return ack?.({ ok: false, error: 'Invalid complaint ID' });
        }
        const complaint = await prisma.complaint.findUnique({
          where: { id: complaintId },
          select: { id: true, citizenId: true, departmentId: true },
        });
        if (!complaint) {
          return ack?.({ ok: false, error: 'Complaint not found' });
        }

        const isGlobalStaff = ['ADMIN', 'SUPER_ADMIN', 'AUDITOR'].includes(user.role);
        const isDeptManager =
          user.role === 'DEPARTMENT_MANAGER' && user.departmentId && complaint.departmentId === user.departmentId;
        const isOwner = complaint.citizenId === user.id;
        let isAssignedWorker = false;
        if (user.role === 'FIELD_WORKER') {
          const wo = await prisma.workOrder.findFirst({
            where: { complaintId, assignedWorkerId: user.id },
            select: { id: true },
          });
          isAssignedWorker = Boolean(wo);
        }

        if (!isGlobalStaff && !isDeptManager && !isOwner && !isAssignedWorker) {
          return ack?.({ ok: false, error: 'Forbidden room subscription' });
        }

        socket.join(`complaint:${complaintId}`);
        return ack?.({ ok: true });
      } catch {
        return ack?.({ ok: false, error: 'Subscription failed' });
      }
    });

    socket.on('complaint:unsubscribe', (complaintId) => {
      if (complaintId && typeof complaintId === 'string') {
        socket.leave(`complaint:${complaintId}`);
      }
    });
  });

  ioInstance = io;
  logger.info('Socket.IO real-time gateway initialized');
  return io;
}

export function getSocketIO() {
  return ioInstance;
}

export function emitSocketNotification(notification) {
  if (!ioInstance || !notification?.userId) return;
  ioInstance.to(`user:${notification.userId}`).emit('notification:new', notification);
}

export function emitComplaintRealtimeEvent(eventName, complaint) {
  if (!ioInstance || !complaint) return;
  const payload = {
    id: complaint.id,
    trackingId: complaint.trackingId,
    title: complaint.title,
    status: complaint.status,
    lifecycleStatus: complaint.lifecycleStatus,
    priority: complaint.priority,
    priorityScore: complaint.priorityScore,
    departmentId: complaint.departmentId,
    city: complaint.city,
    locality: complaint.locality,
    updatedAt: complaint.updatedAt,
  };

  ioInstance.to('admin:command').emit(eventName, payload);
  ioInstance.to(`complaint:${complaint.id}`).emit(eventName, payload);
  if (complaint.departmentId) {
    ioInstance.to(`department:${complaint.departmentId}`).emit(eventName, payload);
  }
  scheduleDashboardRefreshBroadcast();
}

export function emitWorkOrderRealtimeEvent(eventName, workOrder) {
  if (!ioInstance || !workOrder) return;
  ioInstance.to(`user:${workOrder.assignedWorkerId}`).emit(eventName, workOrder);
  if (workOrder.departmentId) {
    ioInstance.to(`department:${workOrder.departmentId}`).emit(eventName, workOrder);
  }
  ioInstance.to('admin:command').emit(eventName, workOrder);
  scheduleDashboardRefreshBroadcast();
}

export function emitSlaRealtimeAlert(escalationPayload) {
  if (!ioInstance || !escalationPayload) return;
  ioInstance.to('admin:command').emit('sla:alert', escalationPayload);
  if (escalationPayload.departmentId) {
    ioInstance.to(`department:${escalationPayload.departmentId}`).emit('sla:alert', escalationPayload);
  }
  scheduleDashboardRefreshBroadcast();
}

export function scheduleDashboardRefreshBroadcast() {
  if (!ioInstance || dashboardInvalidationTimer) return;
  // Batch rapid dashboard updates within 1.5s windows
  dashboardInvalidationTimer = setTimeout(() => {
    dashboardInvalidationTimer = null;
    ioInstance?.to('admin:command').emit('dashboard:metrics_updated', {
      timestamp: new Date().toISOString(),
    });
  }, 1500);
}

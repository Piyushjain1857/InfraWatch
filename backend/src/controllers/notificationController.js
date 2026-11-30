import { prisma } from '../utils/prisma.js';
import { notFound } from '../utils/errors.js';
import { sendSuccess } from '../utils/response.js';
import {
  listUserNotifications,
  subscribeToUserNotifications,
} from '../services/notificationService.js';

export async function getNotifications(req, res, next) {
  try {
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(50, Math.max(1, Number(req.query.limit || 20)));
    const unreadOnly = req.query.unreadOnly === 'true';

    const result = await listUserNotifications(req.user.id, { page, limit, unreadOnly });
    return sendSuccess(
      res,
      200,
      'Notifications retrieved',
      {
        notifications: result.items,
        unreadCount: result.unreadCount,
      },
      { pagination: result.pagination }
    );
  } catch (err) {
    return next(err);
  }
}

export async function markNotificationRead(req, res, next) {
  try {
    const { id } = req.params;
    const existing = await prisma.notification.findFirst({
      where: { id, userId: req.user.id },
    });
    if (!existing) {
      throw notFound('Notification not found');
    }

    const updated = await prisma.notification.update({
      where: { id },
      data: {
        isRead: true,
        readAt: existing.readAt || new Date(),
      },
    });

    const unreadCount = await prisma.notification.count({
      where: { userId: req.user.id, isRead: false },
    });

    return sendSuccess(res, 200, 'Notification marked as read', {
      notification: updated,
      unreadCount,
    });
  } catch (err) {
    return next(err);
  }
}

export async function markAllNotificationsRead(req, res, next) {
  try {
    await prisma.notification.updateMany({
      where: { userId: req.user.id, isRead: false },
      data: { isRead: true, readAt: new Date() },
    });

    return sendSuccess(res, 200, 'All notifications marked as read', { unreadCount: 0 });
  } catch (err) {
    return next(err);
  }
}

export async function streamNotifications(req, res) {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const unreadCount = await prisma.notification
    .count({ where: { userId: req.user.id, isRead: false } })
    .catch(() => 0);

  res.write(`event: connected\ndata: ${JSON.stringify({ unreadCount })}\n\n`);

  const unsubscribe = subscribeToUserNotifications(req.user.id, (notification) => {
    res.write(`event: notification\ndata: ${JSON.stringify(notification)}\n\n`);
  });

  const keepAlive = setInterval(() => {
    res.write(`: keepalive ${Date.now()}\n\n`);
  }, 25000);

  req.on('close', () => {
    clearInterval(keepAlive);
    unsubscribe();
  });
}

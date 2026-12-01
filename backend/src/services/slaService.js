import { Queue, Worker } from 'bullmq';
import { prisma } from '../utils/prisma.js';
import { env } from '../utils/env.js';
import { logger } from '../utils/logger.js';
import { getRedisClient, isRedisAvailable } from './redisService.js';
import { createNotifications, emitNotifications } from './notificationService.js';
import { emitSlaRealtimeAlert } from './socketService.js';
import { isFeatureEnabled } from './featureFlagService.js';

let slaQueue = null;
let slaWorker = null;
let fallbackInterval = null;
let jobStats = {
  mode: 'local-fallback',
  lastRunAt: null,
  lastEscalationsCount: 0,
  deadLetterCount: 0,
};

export async function matchSlaPolicy({ categoryId = null, departmentId = null, priority = 'MEDIUM' }) {
  const specific = categoryId
    ? await prisma.sLAPolicy.findFirst({
        where: { categoryId, priority, isActive: true },
      })
    : null;
  if (specific) return specific;

  if (departmentId) {
    const deptSpecific = await prisma.sLAPolicy.findFirst({
      where: { departmentId, categoryId: null, priority, isActive: true },
    });
    if (deptSpecific) return deptSpecific;
  }

  return prisma.sLAPolicy.findFirst({
    where: { categoryId: null, priority, isActive: true },
  });
}

export async function assignSlaDeadline(complaint) {
  const policy = await matchSlaPolicy({
    categoryId: complaint.categoryId,
    departmentId: complaint.departmentId,
    priority: complaint.priority,
  });
  if (!policy) return null;

  const baseTime = new Date(complaint.createdAt || Date.now());
  const slaDueAt = new Date(baseTime.getTime() + policy.resolutionTargetMinutes * 60000);
  await prisma.complaint.update({
    where: { id: complaint.id },
    data: {
      slaPolicyId: policy.id,
      slaDueAt,
    },
  });
  return { policy, slaDueAt };
}

async function createIdempotentEscalation({ complaint, level, reason, notificationType }) {
  const dueTag = complaint.slaDueAt ? complaint.slaDueAt.toISOString().slice(0, 16) : 'none';
  const idempotencyKey = `sla-L${level}-${complaint.id}-${dueTag}`;

  const existing = await prisma.sLAEscalation.findUnique({ where: { idempotencyKey } });
  if (existing) return null;

  const recipients = await prisma.user.findMany({
    where: {
      isActive: true,
      OR: [
        { role: { in: ['ADMIN', 'SUPER_ADMIN'] } },
        ...(complaint.departmentId
          ? [{ role: 'DEPARTMENT_MANAGER', departmentId: complaint.departmentId }]
          : []),
      ],
    },
    select: { id: true },
  });

  const recipientIds = recipients.map((r) => r.id);
  const notifications = [];

  try {
    await prisma.$transaction(async (tx) => {
      await tx.sLAEscalation.create({
        data: {
          complaintId: complaint.id,
          slaPolicyId: complaint.slaPolicyId,
          level,
          reason,
          notifiedUserIds: recipientIds,
          idempotencyKey,
        },
      });

      if (level >= 2 && !complaint.slaBreachedAt) {
        await tx.complaint.update({
          where: { id: complaint.id },
          data: {
            slaBreachedAt: new Date(),
            escalationLevel: Math.max(complaint.escalationLevel || 0, level),
          },
        });
      } else {
        await tx.complaint.update({
          where: { id: complaint.id },
          data: {
            escalationLevel: Math.max(complaint.escalationLevel || 0, level),
          },
        });
      }

      if (recipientIds.length > 0) {
        const created = await createNotifications(
          tx,
          recipientIds.map((uid) => ({
            userId: uid,
            complaintId: complaint.id,
            type: notificationType,
            title:
              level >= 2
                ? `SLA BREACHED: ${complaint.trackingId}`
                : `SLA Deadline Warning: ${complaint.trackingId}`,
            message: reason,
          }))
        );
        notifications.push(...created);
      }
    });

    emitNotifications(notifications);
    emitSlaRealtimeAlert({
      complaintId: complaint.id,
      trackingId: complaint.trackingId,
      departmentId: complaint.departmentId,
      level,
      reason,
      escalatedAt: new Date().toISOString(),
    });
    return true;
  } catch (err) {
    // Unique idempotency constraint safely ignored across concurrent workers
    if (err?.code === 'P2002') return null;
    throw err;
  }
}

export async function evaluateSlaDeadlines() {
  const now = new Date();
  const openComplaints = await prisma.complaint.findMany({
    where: {
      status: { not: 'RESOLVED' },
      deletedAt: null,
      slaDueAt: { not: null },
    },
    include: {
      slaPolicy: true,
    },
    take: 500,
  });

  let escalationsCreated = 0;

  for (const complaint of openComplaints) {
    const dueMs = complaint.slaDueAt.getTime();
    const createdMs = complaint.createdAt.getTime();
    const totalWindow = Math.max(1, dueMs - createdMs);
    const elapsedPct = ((now.getTime() - createdMs) / totalWindow) * 100;
    const thresholdPct = complaint.slaPolicy?.escalationThresholdPct ?? 80;

    if (now.getTime() >= dueMs) {
      const created = await createIdempotentEscalation({
        complaint,
        level: 2,
        reason: `SLA deadline breached for ${complaint.trackingId} (${complaint.priority} priority). Immediate escalation required.`,
        notificationType: 'SLA_BREACHED',
      });
      if (created) escalationsCreated += 1;
    } else if (elapsedPct >= thresholdPct) {
      const minsLeft = Math.max(1, Math.round((dueMs - now.getTime()) / 60000));
      const created = await createIdempotentEscalation({
        complaint,
        level: 1,
        reason: `SLA deadline approaching for ${complaint.trackingId}: ~${minsLeft} minute(s) remaining.`,
        notificationType: 'SLA_WARNING',
      });
      if (created) escalationsCreated += 1;
    }
  }

  jobStats.lastRunAt = now.toISOString();
  jobStats.lastEscalationsCount = escalationsCreated;
  return { checkedCount: openComplaints.length, escalationsCreated };
}

export async function startBackgroundWorkers() {
  const enabled = await isFeatureEnabled('feature_background_jobs');
  if (!enabled || env.NODE_ENV === 'test') {
    jobStats.mode = 'disabled';
    return;
  }

  const redis = getRedisClient();
  if (redis && isRedisAvailable()) {
    try {
      slaQueue = new Queue('infrawatch-sla-monitor', {
        connection: redis,
        defaultJobOptions: {
          attempts: 3,
          backoff: { type: 'exponential', delay: 2000 },
          removeOnComplete: 50,
          removeOnFail: 100,
        },
      });

      slaWorker = new Worker(
        'infrawatch-sla-monitor',
        async (job) => {
          if (job.name === 'evaluate-sla') {
            return evaluateSlaDeadlines();
          }
          return null;
        },
        { connection: redis }
      );

      slaWorker.on('failed', (_job, err) => {
        jobStats.deadLetterCount += 1;
        logger.error('BullMQ SLA worker job failed', { error: err?.message });
      });

      await slaQueue.upsertJobScheduler(
        'sla-monitor-cron',
        { every: env.SLA_CHECK_INTERVAL_MS },
        { name: 'evaluate-sla', data: {} }
      );

      jobStats.mode = 'bullmq-redis';
      logger.info('BullMQ SLA monitor worker started');
      return;
    } catch (err) {
      logger.warn('Failed to initialize BullMQ; falling back to local interval SLA monitor', {
        error: err?.message,
      });
    }
  }

  // Documented local development fallback when Redis is unavailable
  jobStats.mode = 'local-fallback';
  fallbackInterval = setInterval(() => {
    evaluateSlaDeadlines().catch((err) => {
      jobStats.deadLetterCount += 1;
      logger.error('Local SLA monitor execution failed', { error: err?.message });
    });
  }, env.SLA_CHECK_INTERVAL_MS);
  fallbackInterval.unref();
  logger.info('SLA monitor running in local development fallback mode (Redis unavailable)');
}

export async function stopBackgroundWorkers() {
  if (fallbackInterval) {
    clearInterval(fallbackInterval);
    fallbackInterval = null;
  }
  if (slaWorker) {
    await slaWorker.close().catch(() => {});
    slaWorker = null;
  }
  if (slaQueue) {
    await slaQueue.close().catch(() => {});
    slaQueue = null;
  }
}

export function getBackgroundJobStatus() {
  return {
    ...jobStats,
    redisConnected: isRedisAvailable(),
  };
}

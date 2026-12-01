import Redis from 'ioredis';
import { env } from '../utils/env.js';
import { logger } from '../utils/logger.js';

let redisClient = null;
let redisAvailable = false;
let initAttempted = false;

export async function initRedis() {
  if (initAttempted) return redisClient;
  initAttempted = true;

  if (!env.REDIS_URL || env.NODE_ENV === 'test') {
    redisAvailable = false;
    return null;
  }

  try {
    const client = new Redis(env.REDIS_URL, {
      maxRetriesPerRequest: null,
      enableReadyCheck: true,
      lazyConnect: true,
      retryStrategy(times) {
        if (times > 3) return null;
        return Math.min(times * 250, 2000);
      },
    });

    client.on('error', (err) => {
      if (redisAvailable) {
        logger.warn('Redis connection degraded; falling back to local mode', { error: err.message });
      }
      redisAvailable = false;
    });

    client.on('ready', () => {
      redisAvailable = true;
    });

    await client.connect();
    await client.ping();
    redisAvailable = true;
    redisClient = client;
    logger.info('Connected to Redis for caching and BullMQ queues');
    return redisClient;
  } catch (err) {
    logger.warn('Redis unavailable; using local fallback for caching and SLA jobs', {
      reason: err.message,
    });
    redisAvailable = false;
    redisClient = null;
    return null;
  }
}

export function getRedisClient() {
  return redisAvailable ? redisClient : null;
}

export function isRedisAvailable() {
  return redisAvailable && Boolean(redisClient);
}

export async function getCachedJson(key) {
  if (!isRedisAvailable()) return null;
  try {
    const raw = await redisClient.get(`iw:${key}`);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export async function setCachedJson(key, value, ttlSeconds = 60) {
  if (!isRedisAvailable()) return false;
  try {
    await redisClient.set(`iw:${key}`, JSON.stringify(value), 'EX', ttlSeconds);
    return true;
  } catch {
    return false;
  }
}

export async function invalidateCachePrefix(prefix) {
  if (!isRedisAvailable()) return;
  try {
    let cursor = '0';
    do {
      const [nextCursor, keys] = await redisClient.scan(cursor, 'MATCH', `iw:${prefix}*`, 'COUNT', 100);
      cursor = nextCursor;
      if (keys.length > 0) {
        await redisClient.del(...keys);
      }
    } while (cursor !== '0');
  } catch {
    // Ignore cache invalidation errors
  }
}

export async function disconnectRedis() {
  if (redisClient) {
    try {
      await redisClient.quit();
    } catch {
      redisClient.disconnect();
    }
    redisClient = null;
    redisAvailable = false;
  }
}

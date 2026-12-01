import { prisma } from '../utils/prisma.js';
import { env } from '../utils/env.js';

export const DEFAULT_FEATURE_FLAGS = {
  feature_ai_damage_detection: true,
  feature_ai_copilot: true,
  feature_predictive_maintenance: true,
  feature_duplicate_detection: true,
  feature_redis_caching: Boolean(env.REDIS_URL),
  feature_background_jobs: env.ENABLE_BACKGROUND_JOBS,
  feature_email_notifications: Boolean(env.SMTP_HOST),
  feature_public_transparency: true,
  feature_field_workers: true,
  feature_asset_management: true,
};

export async function getFeatureFlags() {
  const keys = Object.keys(DEFAULT_FEATURE_FLAGS);
  const rows = await prisma.systemSetting
    .findMany({
      where: { key: { in: keys } },
      select: { key: true, value: true },
    })
    .catch(() => []);

  const flags = { ...DEFAULT_FEATURE_FLAGS };
  for (const row of rows) {
    flags[row.key] = row.value === 'true';
  }

  // Master environment kill-switch for AI features
  if (!env.AI_ENABLED) {
    flags.feature_ai_damage_detection = false;
    flags.feature_ai_copilot = false;
  }

  return flags;
}

export async function isFeatureEnabled(flagKey) {
  const flags = await getFeatureFlags();
  return Boolean(flags[flagKey]);
}

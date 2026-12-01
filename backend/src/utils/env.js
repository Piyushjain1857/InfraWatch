import dotenv from 'dotenv';
import { z } from 'zod';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config();
if (!process.env.DATABASE_URL) {
  dotenv.config({ path: path.resolve(__dirname, '../../.env') });
}

const booleanString = z
  .union([z.boolean(), z.string()])
  .optional()
  .transform((val) => {
    if (typeof val === 'boolean') return val;
    if (val === undefined || val === '') return undefined;
    return ['true', '1', 'yes', 'on'].includes(String(val).trim().toLowerCase());
  });

const envSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  REDIS_URL: z.string().optional().default(''),
  JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
  JWT_REFRESH_SECRET: z.string().min(32, 'JWT_REFRESH_SECRET must be at least 32 characters'),
  CSRF_SECRET: z.string().min(32).optional(),
  MFA_ENCRYPTION_KEY: z.string().optional().default(''),
  REQUIRE_PRIVILEGED_MFA: booleanString,
  FRONTEND_URL: z.string().min(1).default('http://localhost:5173'),
  UPLOAD_DIR: z.string().min(1).default('./uploads'),
  MAX_FILE_SIZE: z.coerce.number().int().positive().default(5242880),
  STORAGE_PROVIDER: z.enum(['local', 's3', 'r2']).default('local'),
  S3_ENDPOINT: z.string().optional().default(''),
  S3_BUCKET: z.string().optional().default(''),
  S3_REGION: z.string().optional().default('us-east-1'),
  S3_ACCESS_KEY_ID: z.string().optional().default(''),
  S3_SECRET_ACCESS_KEY: z.string().optional().default(''),
  R2_ACCOUNT_ID: z.string().optional().default(''),
  R2_ACCESS_KEY_ID: z.string().optional().default(''),
  R2_SECRET_ACCESS_KEY: z.string().optional().default(''),
  R2_BUCKET_NAME: z.string().optional().default(''),
  GEMINI_API_KEY: z.string().optional().default(''),
  GEMINI_MODEL: z.string().optional().default('gemini-2.5-flash'),
  AI_ENABLED: booleanString,
  AI_DAILY_USER_LIMIT: z.coerce.number().int().positive().optional().default(100),
  SLA_CHECK_INTERVAL_MS: z.coerce.number().int().positive().optional().default(60000),
  ENABLE_BACKGROUND_JOBS: booleanString,
  SUPER_ADMIN_EMAIL: z.string().email().optional().or(z.literal('')).default(''),
  SUPER_ADMIN_PASSWORD: z.string().optional().default(''),
  SUPER_ADMIN_NAME: z.string().optional().default('System Super Administrator'),
  SMTP_HOST: z.string().optional().default(''),
  SMTP_PORT: z.coerce.number().int().positive().optional().default(587),
  SMTP_USER: z.string().optional().default(''),
  SMTP_PASSWORD: z.string().optional().default(''),
  SMTP_FROM: z.string().optional().default('noreply@infrawatch.gov'),
  COOKIE_SAME_SITE: z.enum(['lax', 'strict', 'none']).optional(),
});

export function validateEnv(rawEnv = process.env) {
  const parsed = envSchema.safeParse(rawEnv);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid environment configuration: ${issues}`);
  }

  const data = parsed.data;
  const effectiveStorageProvider = data.STORAGE_PROVIDER;

  const resolvedBucket = data.R2_BUCKET_NAME || data.S3_BUCKET;
  const resolvedAccessKey = data.R2_ACCESS_KEY_ID || data.S3_ACCESS_KEY_ID;
  const resolvedSecretKey = data.R2_SECRET_ACCESS_KEY || data.S3_SECRET_ACCESS_KEY;
  const resolvedEndpoint =
    data.S3_ENDPOINT ||
    (data.R2_ACCOUNT_ID ? `https://${data.R2_ACCOUNT_ID}.r2.cloudflarestorage.com` : '');
  const resolvedRegion = data.R2_ACCOUNT_ID ? 'auto' : data.S3_REGION || 'us-east-1';

  if (effectiveStorageProvider === 's3' || effectiveStorageProvider === 'r2') {
    if (!resolvedBucket || !resolvedAccessKey || !resolvedSecretKey) {
      throw new Error(
        'Bucket name, access key ID, and secret access key (R2_* or S3_*) are required when STORAGE_PROVIDER is s3 or r2'
      );
    }
  }

  const backendRoot = path.resolve(__dirname, '../..');
  const resolvedUploadDir = path.isAbsolute(data.UPLOAD_DIR)
    ? data.UPLOAD_DIR
    : path.resolve(backendRoot, data.UPLOAD_DIR);

  return {
    ...data,
    GEMINI_MODEL: data.GEMINI_MODEL || 'gemini-2.5-flash',
    AI_ENABLED: data.AI_ENABLED ?? true,
    ENABLE_BACKGROUND_JOBS: data.ENABLE_BACKGROUND_JOBS ?? data.NODE_ENV !== 'test',
    REQUIRE_PRIVILEGED_MFA: data.REQUIRE_PRIVILEGED_MFA ?? data.NODE_ENV === 'production',
    MFA_ENCRYPTION_KEY: data.MFA_ENCRYPTION_KEY || data.JWT_ACCESS_SECRET,
    CSRF_SECRET: data.CSRF_SECRET || `${data.JWT_ACCESS_SECRET}_csrf_key_derived`,
    S3_ENDPOINT: resolvedEndpoint,
    S3_BUCKET: resolvedBucket,
    S3_REGION: resolvedRegion,
    S3_ACCESS_KEY_ID: resolvedAccessKey,
    S3_SECRET_ACCESS_KEY: resolvedSecretKey,
    RESOLVED_UPLOAD_DIR: resolvedUploadDir,
    ALLOWED_ORIGINS: data.FRONTEND_URL.split(',').map((o) => o.trim()).filter(Boolean),
  };
}

export const env = validateEnv();

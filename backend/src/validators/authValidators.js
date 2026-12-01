import { z } from 'zod';

export const strongPasswordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters long')
  .max(128, 'Password must not exceed 128 characters')
  .regex(/[A-Z]/, 'Password must include at least one uppercase letter')
  .regex(/[a-z]/, 'Password must include at least one lowercase letter')
  .regex(/\d/, 'Password must include at least one number')
  .regex(/[^\w\s]/, 'Password must include at least one special character');

export const registerSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required').max(120),
  email: z.string().trim().email('Enter a valid email address').max(255).transform((v) => v.toLowerCase()),
  phone: z
    .string()
    .trim()
    .max(30)
    .optional()
    .or(z.literal(''))
    .transform((v) => (v ? v : null)),
  password: strongPasswordSchema,
  preferredLocale: z.enum(['en', 'hi']).optional().default('en'),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address').max(255).transform((v) => v.toLowerCase()),
  password: z.string().min(1, 'Password is required').max(128),
  totpCode: z.string().trim().max(16).optional(),
});

export const mfaVerifyLoginSchema = z.object({
  mfaChallengeToken: z.string().min(10, 'MFA challenge token is required'),
  code: z.string().trim().min(6, 'Verification code must be at least 6 characters').max(24),
});

export const mfaVerifyCodeSchema = z.object({
  code: z.string().trim().min(6, 'Enter the 6-digit authenticator code').max(16),
});

export const mfaDisableSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required').max(128),
  code: z.string().trim().min(6, 'Enter the 6-digit authenticator code or backup code').max(24),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Enter a valid email address').max(255).transform((v) => v.toLowerCase()),
});

export const resetPasswordSchema = z.object({
  token: z.string().trim().min(32, 'Invalid reset token').max(256),
  newPassword: strongPasswordSchema,
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required').max(128),
  newPassword: strongPasswordSchema,
});

export const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name must be at least 2 characters').max(120),
  phone: z
    .string()
    .trim()
    .max(30)
    .nullable()
    .optional()
    .transform((v) => (v ? v : null)),
  preferredLocale: z.enum(['en', 'hi']).optional(),
});

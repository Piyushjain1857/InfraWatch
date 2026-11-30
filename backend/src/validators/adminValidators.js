import { z } from 'zod';
import { strongPasswordSchema } from './authValidators.js';

export const updateStatusSchema = z
  .object({
    status: z.enum(['PENDING', 'IN_PROGRESS', 'RESOLVED']),
    remark: z.string().trim().max(2000).optional().default(''),
  })
  .superRefine((data, ctx) => {
    if (data.status === 'RESOLVED' && data.remark.trim().length < 5) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['remark'],
        message: 'Resolution remark (at least 5 characters) is required before marking a complaint as Resolved.',
      });
    }
  });

export const bulkStatusSchema = z
  .object({
    complaintIds: z.array(z.string().uuid()).min(1, 'Select at least one complaint').max(100),
    status: z.enum(['PENDING', 'IN_PROGRESS', 'RESOLVED']),
    remark: z.string().trim().max(2000).optional().default(''),
  })
  .superRefine((data, ctx) => {
    if (data.status === 'RESOLVED' && data.remark.trim().length < 5) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['remark'],
        message: 'Resolution remark (at least 5 characters) is required for bulk resolution.',
      });
    }
  });

export const updatePrioritySchema = z.object({
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']),
  note: z.string().trim().max(500).optional().default(''),
});

export const assignDepartmentSchema = z.object({
  departmentId: z.string().uuid().nullable(),
  note: z.string().trim().max(500).optional().default(''),
});

export const addRemarkSchema = z.object({
  content: z.string().trim().min(3, 'Remark must be at least 3 characters').max(2000),
  isPublic: z.boolean().optional().default(true),
});

export const createAdminSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(255).transform((v) => v.toLowerCase()),
  phone: z
    .string()
    .trim()
    .max(30)
    .optional()
    .or(z.literal(''))
    .transform((v) => (v ? v : null)),
  password: strongPasswordSchema,
  role: z.enum(['ADMIN', 'SUPER_ADMIN']).default('ADMIN'),
  departmentId: z.string().uuid().nullable().optional().default(null),
});

export const updateUserSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  phone: z
    .string()
    .trim()
    .max(30)
    .nullable()
    .optional()
    .transform((v) => (v === '' ? null : v)),
  role: z.enum(['CITIZEN', 'ADMIN', 'SUPER_ADMIN']).optional(),
  isActive: z.boolean().optional(),
  departmentId: z.string().uuid().nullable().optional(),
});

export const categorySchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z
    .string()
    .trim()
    .max(500)
    .optional()
    .or(z.literal(''))
    .transform((v) => (v ? v : null)),
  iconName: z.string().trim().min(1).max(60).optional().default('AlertTriangle'),
  defaultPriority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).optional().default('MEDIUM'),
  isActive: z.boolean().optional().default(true),
  sortOrder: z.coerce.number().int().min(0).max(1000).optional().default(0),
});

export const departmentSchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z
    .string()
    .trim()
    .max(500)
    .optional()
    .or(z.literal(''))
    .transform((v) => (v ? v : null)),
  contactEmail: z
    .string()
    .trim()
    .email()
    .max(255)
    .optional()
    .or(z.literal(''))
    .transform((v) => (v ? v.toLowerCase() : null)),
  isActive: z.boolean().optional().default(true),
});

export const settingsUpdateSchema = z.object({
  settings: z
    .array(
      z.object({
        key: z.string().trim().min(1).max(100).regex(/^[a-z0-9_]+$/),
        value: z.string().trim().max(2000),
        description: z.string().trim().max(300).optional(),
        isPublic: z.boolean().optional(),
      })
    )
    .min(1)
    .max(50),
});

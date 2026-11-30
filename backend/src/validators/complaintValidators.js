import { z } from 'zod';

const optionalTrimmed = (max) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .or(z.literal(''))
    .transform((v) => (v ? v : null));

export const createComplaintSchema = z.object({
  title: z.string().trim().min(5, 'Title must be at least 5 characters').max(160),
  categoryId: z.string().uuid('Valid infrastructure category is required'),
  description: z.string().trim().min(15, 'Description must be at least 15 characters').max(4000),
  state: z.string().trim().min(2, 'State is required').max(100),
  city: z.string().trim().min(2, 'City is required').max(100),
  locality: z.string().trim().min(2, 'Locality is required').max(150),
  address: z.string().trim().min(5, 'Complete address is required').max(400),
  landmark: optionalTrimmed(200),
  postalCode: optionalTrimmed(20),
  latitude: z.coerce
    .number({ invalid_type_error: 'Latitude must be a number' })
    .refine((n) => Number.isFinite(n) && n >= -90 && n <= 90, 'Latitude must be between -90 and 90'),
  longitude: z.coerce
    .number({ invalid_type_error: 'Longitude must be a number' })
    .refine((n) => Number.isFinite(n) && n >= -180 && n <= 180, 'Longitude must be between -180 and 180'),
});

export const feedbackSchema = z.object({
  rating: z.coerce.number().int().min(1, 'Rating must be between 1 and 5').max(5),
  comment: optionalTrimmed(1000),
});

export const listComplaintsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
  search: z.string().trim().max(150).optional().default(''),
  status: z.enum(['PENDING', 'IN_PROGRESS', 'RESOLVED']).optional().or(z.literal('')).transform((v) => v || undefined),
  priority: z
    .enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'])
    .optional()
    .or(z.literal(''))
    .transform((v) => v || undefined),
  categoryId: z.string().uuid().optional().or(z.literal('')).transform((v) => v || undefined),
  departmentId: z.string().uuid().optional().or(z.literal('')).transform((v) => v || undefined),
  city: z.string().trim().max(100).optional().or(z.literal('')).transform((v) => v || undefined),
  dateFrom: z.string().trim().optional().or(z.literal('')).transform((v) => v || undefined),
  dateTo: z.string().trim().optional().or(z.literal('')).transform((v) => v || undefined),
  sortBy: z
    .enum(['createdAt', 'updatedAt', 'priority', 'status', 'trackingId'])
    .optional()
    .default('createdAt'),
  sortOrder: z.enum(['asc', 'desc']).optional().default('desc'),
});

export const uuidParamSchema = z.object({
  id: z.string().uuid('Invalid identifier format'),
});

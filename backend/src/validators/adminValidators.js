import { z } from "zod";
import { strongPasswordSchema } from "./authValidators.js";

export const ALL_USER_ROLES = [
  "CITIZEN",
  "FIELD_WORKER",
  "DEPARTMENT_MANAGER",
  "ADMIN",
  "SUPER_ADMIN",
  "AUDITOR",
];

export const ALL_LIFECYCLE_STATUSES = [
  "SUBMITTED",
  "UNDER_REVIEW",
  "VERIFIED",
  "ASSIGNED",
  "IN_PROGRESS",
  "REPAIR_COMPLETED",
  "QUALITY_VERIFICATION",
  "RESOLVED",
  "REOPENED",
  "DUPLICATE",
  "REJECTED",
  "CANCELLED",
];

export const updateStatusSchema = z
  .object({
    status: z.enum(["PENDING", "IN_PROGRESS", "RESOLVED"]),
    remark: z.string().trim().max(2000).optional().default(""),
  })
  .superRefine((data, ctx) => {
    if (data.status === "RESOLVED" && data.remark.trim().length < 5) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["remark"],
        message:
          "Resolution remark (at least 5 characters) is required before marking a complaint as Resolved.",
      });
    }
  });

export const updateLifecycleSchema = z.object({
  lifecycleStatus: z.enum(ALL_LIFECYCLE_STATUSES),
  remark: z.string().trim().max(2000).optional().default(""),
});

export const bulkStatusSchema = z
  .object({
    complaintIds: z
      .array(z.string().uuid())
      .min(1, "Select at least one complaint")
      .max(100),
    status: z.enum(["PENDING", "IN_PROGRESS", "RESOLVED"]),
    remark: z.string().trim().max(2000).optional().default(""),
  })
  .superRefine((data, ctx) => {
    if (data.status === "RESOLVED" && data.remark.trim().length < 5) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["remark"],
        message:
          "Resolution remark (at least 5 characters) is required for bulk resolution.",
      });
    }
  });

export const updatePrioritySchema = z.object({
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]),
  note: z.string().trim().max(500).optional().default(""),
  reason: z.string().trim().max(500).optional().default(""),
});

export const assignDepartmentSchema = z.object({
  departmentId: z.string().uuid().nullable(),
  note: z.string().trim().max(500).optional().default(""),
});

export const addRemarkSchema = z.object({
  content: z
    .string()
    .trim()
    .min(3, "Remark must be at least 3 characters")
    .max(2000),
  isPublic: z.boolean().optional().default(true),
});

export const reviewDuplicateSchema = z.object({
  status: z.enum(["CONFIRMED_DUPLICATE", "DISMISSED"]),
  reviewNote: z
    .string()
    .trim()
    .min(5, "Provide a brief review justification (min 5 chars)")
    .max(500),
});

export const reviewAiAnalysisSchema = z.object({
  reviewStatus: z.enum(["APPROVED", "MODIFIED", "REJECTED"]),
  reviewNote: z.string().trim().max(500).optional().default(""),
});

export const createAdminSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z
    .string()
    .trim()
    .email()
    .max(255)
    .transform((v) => v.toLowerCase()),
  phone: z
    .string()
    .trim()
    .max(30)
    .optional()
    .or(z.literal(""))
    .transform((v) => (v ? v : null)),
  password: strongPasswordSchema,
  role: z.enum(ALL_USER_ROLES).default("ADMIN"),
  departmentId: z.string().uuid().nullable().optional().default(null),
  wardId: z.string().uuid().nullable().optional().default(null),
  badgeNumber: z.string().trim().max(40).optional(),
  specialization: z.string().trim().max(120).optional(),
  vehicleCode: z.string().trim().max(40).optional(),
});

export const updateUserSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  phone: z
    .string()
    .trim()
    .max(30)
    .nullable()
    .optional()
    .transform((v) => (v === "" ? null : v)),
  role: z.enum(ALL_USER_ROLES).optional(),
  isActive: z.boolean().optional(),
  departmentId: z.string().uuid().nullable().optional(),
  wardId: z.string().uuid().nullable().optional(),
});

export const categorySchema = z.object({
  name: z.string().trim().min(2).max(120),
  code: z.string().trim().max(60).optional().nullable(),
  description: z
    .string()
    .trim()
    .max(500)
    .optional()
    .or(z.literal(""))
    .transform((v) => (v ? v : null)),
  iconName: z
    .string()
    .trim()
    .min(1)
    .max(60)
    .optional()
    .default("AlertTriangle"),
  defaultPriority: z
    .enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"])
    .optional()
    .default("MEDIUM"),
  defaultDepartmentId: z.string().uuid().nullable().optional(),
  isActive: z.boolean().optional().default(true),
  sortOrder: z.coerce.number().int().min(0).max(1000).optional().default(0),
});

export const departmentSchema = z.object({
  name: z.string().trim().min(2).max(120),
  code: z.string().trim().max(30).optional().nullable(),
  description: z
    .string()
    .trim()
    .max(500)
    .optional()
    .or(z.literal(""))
    .transform((v) => (v ? v : null)),
  contactEmail: z
    .string()
    .trim()
    .email()
    .max(255)
    .optional()
    .or(z.literal(""))
    .transform((v) => (v ? v.toLowerCase() : null)),
  isActive: z.boolean().optional().default(true),
});

export const slaPolicySchema = z.object({
  name: z.string().trim().min(3).max(120),
  categoryId: z.string().uuid().nullable().optional().default(null),
  departmentId: z.string().uuid().nullable().optional().default(null),
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]),
  responseTargetMinutes: z.coerce.number().int().min(5).max(43200),
  resolutionTargetMinutes: z.coerce.number().int().min(15).max(129600),
  escalationThresholdPct: z.coerce
    .number()
    .int()
    .min(10)
    .max(99)
    .optional()
    .default(80),
  isActive: z.boolean().optional().default(true),
});

export const zoneSchema = z.object({
  name: z.string().trim().min(2).max(120),
  code: z.string().trim().min(2).max(40).toUpperCase(),
  description: z.string().trim().max(500).optional().nullable(),
  city: z.string().trim().min(2).max(100),
  state: z.string().trim().min(2).max(100),
  centerLat: z.coerce.number().min(-90).max(90),
  centerLng: z.coerce.number().min(-180).max(180),
  departmentId: z.string().uuid().nullable().optional().default(null),
  boundaryGeoJson: z.any().optional().nullable(),
  isActive: z.boolean().optional().default(true),
});

export const wardSchema = z.object({
  zoneId: z.string().uuid().nullable().optional().default(null),
  name: z.string().trim().min(2).max(120),
  code: z.string().trim().min(2).max(40).toUpperCase(),
  wardNumber: z.coerce.number().int().min(1).max(9999).optional().nullable(),
  city: z.string().trim().min(2).max(100),
  state: z.string().trim().min(2).max(100),
  centerLat: z.coerce.number().min(-90).max(90),
  centerLng: z.coerce.number().min(-180).max(180),
  radiusMeters: z.coerce
    .number()
    .int()
    .min(100)
    .max(20000)
    .optional()
    .default(1500),
  population: z.coerce.number().int().min(0).optional().nullable(),
  boundaryGeoJson: z.any().optional().nullable(),
  isActive: z.boolean().optional().default(true),
});

export const settingsUpdateSchema = z.object({
  settings: z
    .array(
      z.object({
        key: z
          .string()
          .trim()
          .min(1)
          .max(100)
          .regex(/^[a-z0-9_]+$/),
        value: z.string().trim().max(2000),
        description: z.string().trim().max(300).optional(),
        isPublic: z.boolean().optional(),
      }),
    )
    .min(1)
    .max(50),
});

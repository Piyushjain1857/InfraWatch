import { z } from 'zod';

export const createWorkOrderSchema = z.object({
  complaintId: z.string().uuid('Valid complaint ID is required'),
  assignedWorkerId: z.string().uuid('Valid field worker ID is required'),
  instructions: z.string().trim().min(5, 'Work instructions are required (min 5 chars)').max(2000),
  estimatedHours: z.coerce.number().positive().max(240).optional().nullable(),
  dueAt: z.string().datetime().optional().nullable(),
});

export const workOrderActionSchema = z.object({
  remarks: z.string().trim().max(1500).optional().default(''),
  difficultyNotes: z.string().trim().max(1500).optional().default(''),
});

export const verifyWorkOrderSchema = z.object({
  decision: z.enum(['VERIFIED', 'REJECTED']),
  remarks: z.string().trim().min(5, 'Verification remarks (at least 5 chars) are required').max(1500),
});

export const workerLocationConsentSchema = z.object({
  locationConsentGranted: z.boolean(),
  latitude: z.coerce.number().min(-90).max(90).optional(),
  longitude: z.coerce.number().min(-180).max(180).optional(),
  isAvailable: z.boolean().optional(),
});

export const ASSET_CATEGORIES = [
  'ROAD',
  'STREETLIGHT',
  'DRAINAGE',
  'TRAFFIC_SIGNAL',
  'PUBLIC_PARK',
  'WATER_PIPELINE',
  'PUBLIC_BUILDING',
  'FOOTPATH',
  'SANITATION_FACILITY',
];

export const ASSET_CONDITIONS = ['GOOD', 'FAIR', 'POOR', 'CRITICAL', 'DECOMMISSIONED'];

export const createAssetSchema = z.object({
  assetCode: z.string().trim().min(3).max(40).toUpperCase().optional(),
  name: z.string().trim().min(3).max(160),
  category: z.enum(ASSET_CATEGORIES),
  departmentId: z.string().uuid().nullable().optional().default(null),
  wardId: z.string().uuid().nullable().optional().default(null),
  zoneId: z.string().uuid().nullable().optional().default(null),
  address: z.string().trim().min(3).max(300),
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180),
  installationDate: z.string().optional().nullable(),
  condition: z.enum(ASSET_CONDITIONS).optional().default('GOOD'),
  nextMaintenanceAt: z.string().optional().nullable(),
  specifications: z.record(z.any()).optional().nullable(),
});

export const assetInspectionSchema = z.object({
  condition: z.enum(ASSET_CONDITIONS),
  findings: z.string().trim().min(5).max(2000),
  recommendedAction: z.string().trim().max(500).optional().nullable(),
});

export const maintenanceRecordSchema = z.object({
  complaintId: z.string().uuid().nullable().optional().default(null),
  maintenanceType: z.enum(['ROUTINE', 'CORRECTIVE', 'PREVENTIVE', 'EMERGENCY']).default('CORRECTIVE'),
  summary: z.string().trim().min(5).max(2000),
  costEstimate: z.coerce.number().min(0).max(10000000).optional().nullable(),
  nextScheduledAt: z.string().optional().nullable(),
});

export const copilotQuerySchema = z.object({
  message: z.string().trim().min(2, 'Enter a question for InfraWatch AI Copilot').max(1500),
  conversationId: z.string().uuid().nullable().optional().default(null),
});

export const translateSchema = z.object({
  text: z.string().trim().min(1).max(2500),
  targetLocale: z.enum(['en', 'hi']).default('hi'),
  complaintId: z.string().uuid().optional(),
});

export const reportQuerySchema = z.object({
  reportType: z
    .enum(['daily', 'weekly', 'monthly', 'department', 'sla', 'critical', 'asset', 'geographic'])
    .optional()
    .default('weekly'),
  dateFrom: z.string().trim().optional(),
  dateTo: z.string().trim().optional(),
  departmentId: z.string().uuid().optional().or(z.literal('')).transform((v) => v || undefined),
  includeAiSummary: z
    .union([z.boolean(), z.string()])
    .optional()
    .transform((v) => v !== false && v !== 'false'),
});

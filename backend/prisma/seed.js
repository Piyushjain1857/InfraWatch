import dotenv from 'dotenv';
import { pathToFileURL } from 'node:url';
import { PrismaClient } from '@prisma/client';
import argon2 from 'argon2';
import { ROLE_PERMISSION_MATRIX } from '../src/services/rbacService.js';

dotenv.config();

export const DEFAULT_DEPARTMENTS = [
  {
    name: 'Road Maintenance Department',
    slug: 'road-maintenance-department',
    code: 'ROAD',
    description: 'Handles road resurfacing, pothole patching, footpath repairs, and carriageway safety.',
    contactEmail: 'roads@infrawatch.gov',
  },
  {
    name: 'Electricity Department',
    slug: 'electricity-department',
    code: 'ELEC',
    description: 'Manages streetlights, traffic signal power systems, and municipal electrical poles.',
    contactEmail: 'electricity@infrawatch.gov',
  },
  {
    name: 'Water Supply Department',
    slug: 'water-supply-department',
    code: 'WATR',
    description: 'Maintains municipal water pipelines, valves, hydrants, and leak remediation.',
    contactEmail: 'water@infrawatch.gov',
  },
  {
    name: 'Sanitation Department',
    slug: 'sanitation-department',
    code: 'SANI',
    description: 'Oversees municipal solid waste collection, street sweeping, and sewerage clearance.',
    contactEmail: 'sanitation@infrawatch.gov',
  },
  {
    name: 'Public Works Department',
    slug: 'public-works-department',
    code: 'PWKS',
    description: 'Responsible for stormwater drains, bridges, public buildings, and civic structures.',
    contactEmail: 'publicworks@infrawatch.gov',
  },
  {
    name: 'Municipal Infrastructure Department',
    slug: 'municipal-infrastructure-department',
    code: 'MUNI',
    description: 'Coordinates cross-departmental civic maintenance and general public facility repairs.',
    contactEmail: 'infrastructure@infrawatch.gov',
  },
];

export const DEFAULT_CATEGORIES = [
  {
    name: 'Damaged roads',
    slug: 'damaged-roads',
    code: 'ROAD_CRACK',
    defaultDeptSlug: 'road-maintenance-department',
    description: 'Cracked asphalt, surface erosion, sunken lanes, and structural road damage.',
    iconName: 'Route',
    defaultPriority: 'HIGH',
    sortOrder: 1,
  },
  {
    name: 'Potholes',
    slug: 'potholes',
    code: 'POTHOLE',
    defaultDeptSlug: 'road-maintenance-department',
    description: 'Deep cavities or road depressions creating hazards for vehicles and pedestrians.',
    iconName: 'AlertOctagon',
    defaultPriority: 'HIGH',
    sortOrder: 2,
  },
  {
    name: 'Broken streetlights',
    slug: 'broken-streetlights',
    code: 'STREETLIGHT',
    defaultDeptSlug: 'electricity-department',
    description: 'Non-functioning street lamps, flickering poles, or exposed lighting fixtures.',
    iconName: 'LightbulbOff',
    defaultPriority: 'MEDIUM',
    sortOrder: 3,
  },
  {
    name: 'Blocked drains',
    slug: 'blocked-drains',
    code: 'BLOCKED_DRAINAGE',
    defaultDeptSlug: 'public-works-department',
    description: 'Clogged stormwater grates, overflowing gutters, and drainage obstructions.',
    iconName: 'Droplets',
    defaultPriority: 'HIGH',
    sortOrder: 4,
  },
  {
    name: 'Water leakage',
    slug: 'water-leakage',
    code: 'WATER_LEAKAGE',
    defaultDeptSlug: 'water-supply-department',
    description: 'Burst supply mains, leaking street valves, and continuous potable water wastage.',
    iconName: 'Waves',
    defaultPriority: 'HIGH',
    sortOrder: 5,
  },
  {
    name: 'Garbage accumulation',
    slug: 'garbage-accumulation',
    code: 'GARBAGE',
    defaultDeptSlug: 'sanitation-department',
    description: 'Uncollected municipal waste, overflowing bins, and illegal public dumping.',
    iconName: 'Trash2',
    defaultPriority: 'MEDIUM',
    sortOrder: 6,
  },
  {
    name: 'Damaged footpaths',
    slug: 'damaged-footpaths',
    code: 'BROKEN_FOOTPATH',
    defaultDeptSlug: 'road-maintenance-department',
    description: 'Broken paving slabs, missing manhole covers, and unsafe pedestrian walkways.',
    iconName: 'Footprints',
    defaultPriority: 'MEDIUM',
    sortOrder: 7,
  },
  {
    name: 'Damaged public facilities',
    slug: 'damaged-public-facilities',
    code: 'PUBLIC_PROPERTY',
    defaultDeptSlug: 'municipal-infrastructure-department',
    description: 'Vandalized or deteriorated benches, public shelters, restrooms, and civic parks.',
    iconName: 'Building2',
    defaultPriority: 'LOW',
    sortOrder: 8,
  },
  {
    name: 'Traffic signal problems',
    slug: 'traffic-signal-problems',
    code: 'TRAFFIC_SIGNAL',
    defaultDeptSlug: 'electricity-department',
    description: 'Malfunctioning intersection signals, dead timers, or damaged signage.',
    iconName: 'TrafficCone',
    defaultPriority: 'CRITICAL',
    sortOrder: 9,
  },
  {
    name: 'Sewerage problems',
    slug: 'sewerage-problems',
    code: 'STRUCTURAL_DETERIORATION',
    defaultDeptSlug: 'sanitation-department',
    description: 'Sewer backups, damaged inspection chambers, and sanitation pipe overflows.',
    iconName: 'Wrench',
    defaultPriority: 'CRITICAL',
    sortOrder: 10,
  },
  {
    name: 'Other infrastructure issues',
    slug: 'other-infrastructure-issues',
    code: 'OTHER',
    defaultDeptSlug: 'municipal-infrastructure-department',
    description: 'Civic and municipal infrastructure defects not covered by specialized categories.',
    iconName: 'HelpCircle',
    defaultPriority: 'MEDIUM',
    sortOrder: 11,
  },
];

export const DEFAULT_SLA_POLICIES = [
  {
    name: 'Critical Priority Default SLA (4h)',
    priority: 'CRITICAL',
    responseTargetMinutes: 30,
    resolutionTargetMinutes: 240,
    escalationThresholdPct: 75,
  },
  {
    name: 'High Priority Default SLA (24h)',
    priority: 'HIGH',
    responseTargetMinutes: 120,
    resolutionTargetMinutes: 1440,
    escalationThresholdPct: 80,
  },
  {
    name: 'Medium Priority Default SLA (72h)',
    priority: 'MEDIUM',
    responseTargetMinutes: 360,
    resolutionTargetMinutes: 4320,
    escalationThresholdPct: 80,
  },
  {
    name: 'Low Priority Default SLA (7d)',
    priority: 'LOW',
    responseTargetMinutes: 1440,
    resolutionTargetMinutes: 10080,
    escalationThresholdPct: 85,
  },
];

export const DEFAULT_SETTINGS = [
  {
    key: 'platform_name',
    value: 'InfraWatch AI',
    description: 'Public display name of the smart city infrastructure intelligence platform.',
    isPublic: true,
  },
  {
    key: 'platform_tagline',
    value: 'Smarter Infrastructure. Safer Cities.',
    description: 'Primary tagline displayed across public pages.',
    isPublic: true,
  },
  {
    key: 'support_email',
    value: 'support@infrawatch.gov',
    description: 'Civic support contact email shown on the public contact section.',
    isPublic: true,
  },
  {
    key: 'support_phone',
    value: '+1 (800) 555-0194',
    description: 'Civic helpline number displayed on the public contact section.',
    isPublic: true,
  },
  {
    key: 'max_photos_per_complaint',
    value: '5',
    description: 'Maximum number of photographs allowed per complaint submission.',
    isPublic: true,
  },
  {
    key: 'allow_public_registration',
    value: 'true',
    description: 'Whether new citizens can self-register on the public registration page.',
    isPublic: true,
  },
  {
    key: 'duplicate_distance_meters',
    value: '150',
    description: 'Configurable radius (in meters) used by PostGIS duplicate detection.',
    isPublic: false,
  },
  {
    key: 'duplicate_time_window_days',
    value: '30',
    description: 'Lookback window (in days) for intelligent duplicate detection.',
    isPublic: false,
  },
  {
    key: 'mfa_required_for_privileged',
    value: 'false',
    description: 'Require MFA verification prompt for privileged operations accounts.',
    isPublic: false,
  },
  // Feature flags
  {
    key: 'feature_ai_damage_detection',
    value: 'true',
    description: 'Enable Gemini multimodal damage analysis on uploaded complaint images.',
    isPublic: true,
  },
  {
    key: 'feature_ai_copilot',
    value: 'true',
    description: 'Enable role-aware InfraWatch AI Copilot assistant.',
    isPublic: true,
  },
  {
    key: 'feature_predictive_maintenance',
    value: 'true',
    description: 'Enable predictive maintenance risk scoring and recurring hotspot intelligence.',
    isPublic: true,
  },
  {
    key: 'feature_duplicate_detection',
    value: 'true',
    description: 'Enable PostGIS-assisted duplicate complaint checks before submission.',
    isPublic: true,
  },
  {
    key: 'feature_redis_caching',
    value: 'true',
    description: 'Enable Redis response caching when REDIS_URL is configured.',
    isPublic: false,
  },
  {
    key: 'feature_background_jobs',
    value: 'true',
    description: 'Enable BullMQ/fallback SLA monitoring and background worker queues.',
    isPublic: false,
  },
  {
    key: 'feature_email_notifications',
    value: 'true',
    description: 'Enable SMTP email dispatch for password reset and escalation alerts.',
    isPublic: false,
  },
  {
    key: 'feature_public_transparency',
    value: 'true',
    description: 'Enable public transparency portal and anonymized metrics.',
    isPublic: true,
  },
  {
    key: 'feature_field_workers',
    value: 'true',
    description: 'Enable field worker mobile-first work order management.',
    isPublic: true,
  },
  {
    key: 'feature_asset_management',
    value: 'true',
    description: 'Enable infrastructure asset registry, inspections, and QR reporting.',
    isPublic: true,
  },
];

const ROLE_LABELS = {
  CITIZEN: { name: 'Citizen', description: 'Submit, track, support, verify, and rate civic complaints.' },
  FIELD_WORKER: { name: 'Field Worker', description: 'Accept and execute assigned field repair work orders.' },
  DEPARTMENT_MANAGER: {
    name: 'Department Manager',
    description: 'Manage department complaints, field workers, SLAs, and work verification.',
  },
  ADMIN: { name: 'Administrator', description: 'City-wide operations triage, AI review, and command analytics.' },
  SUPER_ADMIN: { name: 'Super Administrator', description: 'Full platform governance, RBAC, SLA, AI, and security.' },
  AUDITOR: { name: 'Auditor', description: 'Read-only compliance, timeline, SLA, and audit review access.' },
};

async function seedRbac(prismaClient) {
  const allPermCodes = new Set();
  for (const list of Object.values(ROLE_PERMISSION_MATRIX)) {
    for (const code of list) {
      if (code !== '*') allPermCodes.add(code);
    }
  }

  const permMap = new Map();
  for (const code of allPermCodes) {
    const mod = code.split(':')[0] || 'general';
    const perm = await prismaClient.permission.upsert({
      where: { code },
      update: { module: mod },
      create: {
        code,
        name: code.replace(/[:_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
        module: mod,
      },
    });
    permMap.set(code, perm);
  }

  const roleMap = new Map();
  for (const [roleCode, meta] of Object.entries(ROLE_LABELS)) {
    const role = await prismaClient.role.upsert({
      where: { code: roleCode },
      update: { name: meta.name, description: meta.description },
      create: {
        code: roleCode,
        name: meta.name,
        description: meta.description,
        isSystem: true,
      },
    });
    roleMap.set(roleCode, role);

    const assignedCodes = ROLE_PERMISSION_MATRIX[roleCode] || [];
    const targetPerms = assignedCodes.includes('*')
      ? Array.from(permMap.values())
      : assignedCodes.map((c) => permMap.get(c)).filter(Boolean);

    for (const perm of targetPerms) {
      await prismaClient.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: role.id, permissionId: perm.id } },
        update: {},
        create: { roleId: role.id, permissionId: perm.id },
      });
    }
  }

  return roleMap;
}

export async function seedDatabase(prismaClient) {
  const roleMap = await seedRbac(prismaClient);

  const deptBySlug = new Map();
  for (const dept of DEFAULT_DEPARTMENTS) {
    const saved = await prismaClient.department.upsert({
      where: { slug: dept.slug },
      update: {
        name: dept.name,
        code: dept.code,
        description: dept.description,
        contactEmail: dept.contactEmail,
      },
      create: dept,
    });
    deptBySlug.set(dept.slug, saved);
  }

  for (const cat of DEFAULT_CATEGORIES) {
    const { defaultDeptSlug, ...catData } = cat;
    const defaultDept = deptBySlug.get(defaultDeptSlug);
    await prismaClient.complaintCategory.upsert({
      where: { slug: cat.slug },
      update: {
        name: catData.name,
        code: catData.code,
        description: catData.description,
        iconName: catData.iconName,
        defaultPriority: catData.defaultPriority,
        defaultDepartmentId: defaultDept?.id || null,
        sortOrder: catData.sortOrder,
      },
      create: {
        ...catData,
        defaultDepartmentId: defaultDept?.id || null,
      },
    });
  }

  for (const policy of DEFAULT_SLA_POLICIES) {
    const existingPolicy = await prismaClient.sLAPolicy.findFirst({
      where: { categoryId: null, priority: policy.priority },
    });
    if (!existingPolicy) {
      await prismaClient.sLAPolicy.create({
        data: {
          ...policy,
          categoryId: null,
          isActive: true,
        },
      });
    }
  }

  for (const setting of DEFAULT_SETTINGS) {
    await prismaClient.systemSetting.upsert({
      where: { key: setting.key },
      update: {},
      create: setting,
    });
  }

  const superAdminEmail = process.env.SUPER_ADMIN_EMAIL?.trim().toLowerCase();
  const superAdminPassword = process.env.SUPER_ADMIN_PASSWORD;
  const superAdminName = process.env.SUPER_ADMIN_NAME?.trim() || 'System Super Administrator';

  if (superAdminEmail && superAdminPassword) {
    const existing = await prismaClient.user.findUnique({
      where: { email: superAdminEmail },
    });

    if (!existing) {
      const passwordHash = await argon2.hash(superAdminPassword, {
        type: argon2.argon2id,
        memoryCost: 65536,
        timeCost: 3,
        parallelism: 1,
      });

      const created = await prismaClient.user.create({
        data: {
          fullName: superAdminName,
          email: superAdminEmail,
          passwordHash,
          role: 'SUPER_ADMIN',
          roleId: roleMap.get('SUPER_ADMIN')?.id || null,
          isActive: true,
        },
      });

      await prismaClient.auditLog.create({
        data: {
          actorId: created.id,
          action: 'SUPER_ADMIN_SEEDED',
          entityType: 'User',
          entityId: created.id,
          details: { email: superAdminEmail },
        },
      });
    }
  }
}

const isDirectRun =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectRun) {
  const prisma = new PrismaClient();
  seedDatabase(prisma)
    .then(() => {
      console.log('Database seeded successfully (RBAC, categories, departments, SLA policies, feature flags, super admin).');
    })
    .catch((err) => {
      console.error('Database seed failed:', err);
      process.exitCode = 1;
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}

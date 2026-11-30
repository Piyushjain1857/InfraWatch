import dotenv from 'dotenv';
import { pathToFileURL } from 'node:url';
import { PrismaClient } from '@prisma/client';
import argon2 from 'argon2';

dotenv.config();

export const DEFAULT_CATEGORIES = [
  {
    name: 'Damaged roads',
    slug: 'damaged-roads',
    description: 'Cracked asphalt, surface erosion, sunken lanes, and structural road damage.',
    iconName: 'Route',
    defaultPriority: 'HIGH',
    sortOrder: 1,
  },
  {
    name: 'Potholes',
    slug: 'potholes',
    description: 'Deep cavities or road depressions creating hazards for vehicles and pedestrians.',
    iconName: 'AlertOctagon',
    defaultPriority: 'HIGH',
    sortOrder: 2,
  },
  {
    name: 'Broken streetlights',
    slug: 'broken-streetlights',
    description: 'Non-functioning street lamps, flickering poles, or exposed lighting fixtures.',
    iconName: 'LightbulbOff',
    defaultPriority: 'MEDIUM',
    sortOrder: 3,
  },
  {
    name: 'Blocked drains',
    slug: 'blocked-drains',
    description: 'Clogged stormwater grates, overflowing gutters, and drainage obstructions.',
    iconName: 'Droplets',
    defaultPriority: 'HIGH',
    sortOrder: 4,
  },
  {
    name: 'Water leakage',
    slug: 'water-leakage',
    description: 'Burst supply mains, leaking street valves, and continuous potable water wastage.',
    iconName: 'Waves',
    defaultPriority: 'HIGH',
    sortOrder: 5,
  },
  {
    name: 'Garbage accumulation',
    slug: 'garbage-accumulation',
    description: 'Uncollected municipal waste, overflowing bins, and illegal public dumping.',
    iconName: 'Trash2',
    defaultPriority: 'MEDIUM',
    sortOrder: 6,
  },
  {
    name: 'Damaged footpaths',
    slug: 'damaged-footpaths',
    description: 'Broken paving slabs, missing manhole covers, and unsafe pedestrian walkways.',
    iconName: 'Footprints',
    defaultPriority: 'MEDIUM',
    sortOrder: 7,
  },
  {
    name: 'Damaged public facilities',
    slug: 'damaged-public-facilities',
    description: 'Vandalized or deteriorated benches, public shelters, restrooms, and civic parks.',
    iconName: 'Building2',
    defaultPriority: 'LOW',
    sortOrder: 8,
  },
  {
    name: 'Traffic signal problems',
    slug: 'traffic-signal-problems',
    description: 'Malfunctioning intersection signals, dead timers, or damaged signage.',
    iconName: 'TrafficCone',
    defaultPriority: 'CRITICAL',
    sortOrder: 9,
  },
  {
    name: 'Sewerage problems',
    slug: 'sewerage-problems',
    description: 'Sewer backups, damaged inspection chambers, and sanitation pipe overflows.',
    iconName: 'Wrench',
    defaultPriority: 'CRITICAL',
    sortOrder: 10,
  },
  {
    name: 'Other infrastructure issues',
    slug: 'other-infrastructure-issues',
    description: 'Civic and municipal infrastructure defects not covered by specialized categories.',
    iconName: 'HelpCircle',
    defaultPriority: 'MEDIUM',
    sortOrder: 11,
  },
];

export const DEFAULT_DEPARTMENTS = [
  {
    name: 'Road Maintenance Department',
    slug: 'road-maintenance-department',
    description: 'Handles road resurfacing, pothole patching, footpath repairs, and carriageway safety.',
    contactEmail: 'roads@infrawatch.gov',
  },
  {
    name: 'Electricity Department',
    slug: 'electricity-department',
    description: 'Manages streetlights, traffic signal power systems, and municipal electrical poles.',
    contactEmail: 'electricity@infrawatch.gov',
  },
  {
    name: 'Water Supply Department',
    slug: 'water-supply-department',
    description: 'Maintains municipal water pipelines, valves, hydrants, and leak remediation.',
    contactEmail: 'water@infrawatch.gov',
  },
  {
    name: 'Sanitation Department',
    slug: 'sanitation-department',
    description: 'Oversees municipal solid waste collection, street sweeping, and sewerage clearance.',
    contactEmail: 'sanitation@infrawatch.gov',
  },
  {
    name: 'Public Works Department',
    slug: 'public-works-department',
    description: 'Responsible for stormwater drains, bridges, public buildings, and civic structures.',
    contactEmail: 'publicworks@infrawatch.gov',
  },
  {
    name: 'Municipal Infrastructure Department',
    slug: 'municipal-infrastructure-department',
    description: 'Coordinates cross-departmental civic maintenance and general public facility repairs.',
    contactEmail: 'infrastructure@infrawatch.gov',
  },
];

export const DEFAULT_SETTINGS = [
  {
    key: 'platform_name',
    value: 'InfraWatch',
    description: 'Public display name of the civic infrastructure platform.',
    isPublic: true,
  },
  {
    key: 'platform_tagline',
    value: 'Report. Monitor. Resolve.',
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
];

export async function seedDatabase(prismaClient) {
  for (const cat of DEFAULT_CATEGORIES) {
    await prismaClient.complaintCategory.upsert({
      where: { slug: cat.slug },
      update: {
        name: cat.name,
        description: cat.description,
        iconName: cat.iconName,
        defaultPriority: cat.defaultPriority,
        sortOrder: cat.sortOrder,
      },
      create: cat,
    });
  }

  for (const dept of DEFAULT_DEPARTMENTS) {
    await prismaClient.department.upsert({
      where: { slug: dept.slug },
      update: {
        name: dept.name,
        description: dept.description,
        contactEmail: dept.contactEmail,
      },
      create: dept,
    });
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
      console.log('Database seeded successfully (categories, departments, settings, super admin if configured).');
    })
    .catch((err) => {
      console.error('Database seed failed:', err);
      process.exitCode = 1;
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}

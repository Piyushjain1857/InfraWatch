import dotenv from 'dotenv';
import { pathToFileURL } from 'node:url';
import { PrismaClient } from '@prisma/client';
import argon2 from 'argon2';
import { seedDatabase } from './seed.js';

dotenv.config();

const DEMO_PASSWORD = process.env.DEMO_ACCOUNT_PASSWORD || 'DemoPass#2026!';

async function hashDemoPassword(password) {
  return argon2.hash(password, {
    type: argon2.argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 1,
  });
}

export async function runDemoSeed(prismaClient) {
  if (process.env.NODE_ENV === 'production' && process.env.ALLOW_DEMO_SEED !== 'true') {
    throw new Error('Demo seed is strictly prohibited in production unless ALLOW_DEMO_SEED=true is set.');
  }

  await seedDatabase(prismaClient);

  const departments = await prismaClient.department.findMany();
  const categories = await prismaClient.complaintCategory.findMany();
  const roles = await prismaClient.role.findMany();
  const deptByCode = new Map(departments.map((d) => [d.code, d]));
  const catByCode = new Map(categories.map((c) => [c.code, c]));
  const roleByCode = new Map(roles.map((r) => [r.code, r]));

  // 1. Seed Geographic Zones & Wards
  const centralZone = await prismaClient.geographicZone.upsert({
    where: { code: 'ZONE-CENTRAL' },
    update: {},
    create: {
      name: 'Central Civic Zone (Demo)',
      code: 'ZONE-CENTRAL',
      description: 'Downtown transit corridors, civic plazas, and commercial arteries.',
      city: 'New Delhi',
      state: 'Delhi',
      centerLat: 28.6139,
      centerLng: 77.209,
      departmentId: deptByCode.get('ROAD')?.id || null,
      boundaryGeoJson: {
        type: 'Polygon',
        coordinates: [[[77.19, 28.60], [77.23, 28.60], [77.23, 28.63], [77.19, 28.63], [77.19, 28.60]]],
      },
    },
  });

  const northZone = await prismaClient.geographicZone.upsert({
    where: { code: 'ZONE-NORTH' },
    update: {},
    create: {
      name: 'North University & Market Zone (Demo)',
      code: 'ZONE-NORTH',
      description: 'Residential sectors, campuses, and stormwater drainage basins.',
      city: 'New Delhi',
      state: 'Delhi',
      centerLat: 28.655,
      centerLng: 77.215,
      departmentId: deptByCode.get('PWKS')?.id || null,
      boundaryGeoJson: {
        type: 'Polygon',
        coordinates: [[[77.19, 28.635], [77.24, 28.635], [77.24, 28.675], [77.19, 28.675], [77.19, 28.635]]],
      },
    },
  });

  const wardConfigs = [
    { code: 'WARD-01', name: 'Ward 01 - Connaught Civic Center', wardNumber: 1, zoneId: centralZone.id, centerLat: 28.6315, centerLng: 77.2167, population: 42000 },
    { code: 'WARD-02', name: 'Ward 02 - Secretariat Avenue', wardNumber: 2, zoneId: centralZone.id, centerLat: 28.6145, centerLng: 77.2025, population: 38500 },
    { code: 'WARD-03', name: 'Ward 03 - Civil Lines Sector', wardNumber: 3, zoneId: northZone.id, centerLat: 28.6762, centerLng: 77.2248, population: 51200 },
    { code: 'WARD-04', name: 'Ward 04 - Karol Bagh Market', wardNumber: 4, zoneId: northZone.id, centerLat: 28.6519, centerLng: 77.1905, population: 63800 },
  ];

  const wards = [];
  for (const w of wardConfigs) {
    const saved = await prismaClient.ward.upsert({
      where: { code: w.code },
      update: {},
      create: {
        ...w,
        city: 'New Delhi',
        state: 'Delhi',
        radiusMeters: 1800,
      },
    });
    wards.push(saved);
  }

  // 2. Seed Demonstration Users across all 6 roles
  const passwordHash = await hashDemoPassword(DEMO_PASSWORD);
  const demoUsersSpec = [
    { email: 'citizen.demo@infrawatch.local', fullName: 'Aarav Sharma (Demo Citizen)', role: 'CITIZEN', wardId: wards[0].id },
    { email: 'citizen2.demo@infrawatch.local', fullName: 'Priya Verma (Demo Citizen)', role: 'CITIZEN', wardId: wards[1].id },
    {
      email: 'worker.roads@infrawatch.local',
      fullName: 'Vikram Singh (Demo Field Tech)',
      role: 'FIELD_WORKER',
      departmentId: deptByCode.get('ROAD')?.id,
      wardId: wards[0].id,
      worker: { badgeNumber: 'FW-ROAD-101', specialization: 'Asphalt & Carriageway Repair', vehicleCode: 'VAN-RD-04', zoneId: centralZone.id },
    },
    {
      email: 'worker.elec@infrawatch.local',
      fullName: 'Neha Patel (Demo Electrical Tech)',
      role: 'FIELD_WORKER',
      departmentId: deptByCode.get('ELEC')?.id,
      wardId: wards[2].id,
      worker: { badgeNumber: 'FW-ELEC-204', specialization: 'Streetlights & Traffic Signals', vehicleCode: 'LIFT-EL-02', zoneId: northZone.id },
    },
    {
      email: 'manager.roads@infrawatch.local',
      fullName: 'Rajesh Nair (Demo Dept Manager)',
      role: 'DEPARTMENT_MANAGER',
      departmentId: deptByCode.get('ROAD')?.id,
      wardId: wards[0].id,
    },
    {
      email: 'admin.demo@infrawatch.local',
      fullName: 'Meera Iyer (Demo City Admin)',
      role: 'ADMIN',
      wardId: wards[0].id,
    },
    {
      email: 'auditor.demo@infrawatch.local',
      fullName: 'Karan Mehta (Demo Compliance Auditor)',
      role: 'AUDITOR',
    },
  ];

  const usersByEmail = new Map();
  for (const spec of demoUsersSpec) {
    let user = await prismaClient.user.findUnique({ where: { email: spec.email } });
    if (!user) {
      user = await prismaClient.user.create({
        data: {
          fullName: spec.fullName,
          email: spec.email,
          passwordHash,
          role: spec.role,
          roleId: roleByCode.get(spec.role)?.id || null,
          departmentId: spec.departmentId || null,
          wardId: spec.wardId || null,
          isActive: true,
        },
      });
    }
    if (spec.worker) {
      await prismaClient.fieldWorkerProfile.upsert({
        where: { userId: user.id },
        update: {},
        create: {
          userId: user.id,
          badgeNumber: spec.worker.badgeNumber,
          specialization: spec.worker.specialization,
          vehicleCode: spec.worker.vehicleCode,
          zoneId: spec.worker.zoneId,
          isAvailable: true,
          completedTasksCount: 14,
          avgCompletionHours: 9.4,
        },
      });
    }
    usersByEmail.set(spec.email, user);
  }

  // 3. Seed Infrastructure Assets
  const assetSpecs = [
    {
      assetCode: 'AST-RD-001',
      name: 'Janpath Arterial Road Segment A (Demo)',
      category: 'ROAD',
      departmentId: deptByCode.get('ROAD')?.id,
      wardId: wards[0].id,
      zoneId: centralZone.id,
      address: 'Janpath Road near Outer Circle, Connaught Place',
      latitude: 28.6289,
      longitude: 77.2188,
      condition: 'POOR',
      qrToken: 'demo-qr-ast-rd-001',
    },
    {
      assetCode: 'AST-SL-014',
      name: 'LED Streetlight Pole #SL-014 (Demo)',
      category: 'STREETLIGHT',
      departmentId: deptByCode.get('ELEC')?.id,
      wardId: wards[1].id,
      zoneId: centralZone.id,
      address: 'Sansad Marg Pedestrian Corridor',
      latitude: 28.6188,
      longitude: 77.2091,
      condition: 'FAIR',
      qrToken: 'demo-qr-ast-sl-014',
    },
    {
      assetCode: 'AST-DR-009',
      name: 'Stormwater Trunk Drain Junction #9 (Demo)',
      category: 'DRAINAGE',
      departmentId: deptByCode.get('PWKS')?.id,
      wardId: wards[3].id,
      zoneId: northZone.id,
      address: 'Ajmal Khan Road Junction, Karol Bagh',
      latitude: 28.6512,
      longitude: 77.1912,
      condition: 'CRITICAL',
      qrToken: 'demo-qr-ast-dr-009',
    },
    {
      assetCode: 'AST-TS-004',
      name: 'Smart Intersection Signal #TS-004 (Demo)',
      category: 'TRAFFIC_SIGNAL',
      departmentId: deptByCode.get('ELEC')?.id,
      wardId: wards[0].id,
      zoneId: centralZone.id,
      address: 'Minto Road & Barakhamba Crossing',
      latitude: 28.6327,
      longitude: 77.2241,
      condition: 'GOOD',
      qrToken: 'demo-qr-ast-ts-004',
    },
    {
      assetCode: 'AST-WP-021',
      name: 'Potable Main Distribution Valve #21 (Demo)',
      category: 'WATER_PIPELINE',
      departmentId: deptByCode.get('WATR')?.id,
      wardId: wards[2].id,
      zoneId: northZone.id,
      address: 'Alipur Road near Civil Lines Metro',
      latitude: 28.677,
      longitude: 77.225,
      condition: 'POOR',
      qrToken: 'demo-qr-ast-wp-021',
    },
    {
      assetCode: 'AST-FP-018',
      name: 'Granite Tactile Footpath Stretch B (Demo)',
      category: 'FOOTPATH',
      departmentId: deptByCode.get('ROAD')?.id,
      wardId: wards[1].id,
      zoneId: centralZone.id,
      address: 'Raisina Road East Walk',
      latitude: 28.6149,
      longitude: 77.2066,
      condition: 'FAIR',
      qrToken: 'demo-qr-ast-fp-018',
    },
  ];

  const assets = [];
  for (const spec of assetSpecs) {
    const asset = await prismaClient.infrastructureAsset.upsert({
      where: { assetCode: spec.assetCode },
      update: {},
      create: {
        ...spec,
        installationDate: new Date('2021-06-15T00:00:00Z'),
        lastInspectedAt: new Date(Date.now() - 45 * 86400000),
        nextMaintenanceAt: new Date(Date.now() + 14 * 86400000),
        isDemoData: true,
      },
    });
    assets.push(asset);
  }

  // Only create demo complaints if no demo complaints exist yet
  const existingDemoCount = await prismaClient.complaint.count({ where: { isDemoData: true } });
  if (existingDemoCount > 0) {
    return { created: 0, message: 'Demo complaints already exist.' };
  }

  const citizen1 = usersByEmail.get('citizen.demo@infrawatch.local');
  const citizen2 = usersByEmail.get('citizen2.demo@infrawatch.local');
  const workerRoads = usersByEmail.get('worker.roads@infrawatch.local');
  const workerElec = usersByEmail.get('worker.elec@infrawatch.local');
  const adminUser = usersByEmail.get('admin.demo@infrawatch.local');
  const managerRoads = usersByEmail.get('manager.roads@infrawatch.local');

  const now = Date.now();
  const demoComplaints = [
    {
      trackingId: 'INF-DEMO-000101',
      citizenId: citizen1.id,
      categoryId: catByCode.get('POTHOLE').id,
      departmentId: deptByCode.get('ROAD').id,
      wardId: wards[0].id,
      zoneId: centralZone.id,
      assetId: assets[0].id,
      title: '[DEMO] Deep carriageway pothole near Janpath Circle',
      description: 'Asphalt cavity roughly 1.2m wide and 15cm deep causing sudden braking near pedestrian crossing.',
      state: 'Delhi',
      city: 'New Delhi',
      locality: 'Connaught Place',
      address: 'Janpath Outer Circle Lane 2',
      landmark: 'Near Metro Gate 3',
      postalCode: '110001',
      latitude: 28.6291,
      longitude: 77.2189,
      status: 'IN_PROGRESS',
      lifecycleStatus: 'IN_PROGRESS',
      priority: 'HIGH',
      priorityScore: 74,
      supportCount: 6,
      slaDueAt: new Date(now + 8 * 3600000),
      createdAt: new Date(now - 16 * 3600000),
    },
    {
      trackingId: 'INF-DEMO-000102',
      citizenId: citizen2.id,
      categoryId: catByCode.get('POTHOLE').id,
      departmentId: deptByCode.get('ROAD').id,
      wardId: wards[0].id,
      zoneId: centralZone.id,
      assetId: assets[0].id,
      title: '[DEMO] Road depression outside Janpath Metro exit',
      description: 'Large road crater beside Janpath Outer Circle creating risk for two-wheelers.',
      state: 'Delhi',
      city: 'New Delhi',
      locality: 'Connaught Place',
      address: 'Janpath Outer Circle, opposite block B',
      latitude: 28.62925,
      longitude: 77.21905,
      status: 'PENDING',
      lifecycleStatus: 'UNDER_REVIEW',
      priority: 'HIGH',
      priorityScore: 66,
      supportCount: 2,
      slaDueAt: new Date(now + 18 * 3600000),
      createdAt: new Date(now - 4 * 3600000),
    },
    {
      trackingId: 'INF-DEMO-000103',
      citizenId: citizen1.id,
      categoryId: catByCode.get('TRAFFIC_SIGNAL').id,
      departmentId: deptByCode.get('ELEC').id,
      wardId: wards[0].id,
      zoneId: centralZone.id,
      assetId: assets[3].id,
      title: '[DEMO] Malfunctioning intersection signal at Barakhamba crossing',
      description: 'Eastbound red/green signal controller offline during peak evening commute.',
      state: 'Delhi',
      city: 'New Delhi',
      locality: 'Barakhamba',
      address: 'Minto Road & Barakhamba Crossing',
      latitude: 28.6327,
      longitude: 77.2241,
      status: 'IN_PROGRESS',
      lifecycleStatus: 'ASSIGNED',
      priority: 'CRITICAL',
      priorityScore: 91,
      supportCount: 11,
      slaDueAt: new Date(now - 2 * 3600000), // intentionally overdue for SLA showcase
      slaBreachedAt: new Date(now - 2 * 3600000),
      escalationLevel: 1,
      createdAt: new Date(now - 7 * 3600000),
    },
    {
      trackingId: 'INF-DEMO-000104',
      citizenId: citizen2.id,
      categoryId: catByCode.get('BLOCKED_DRAINAGE').id,
      departmentId: deptByCode.get('PWKS').id,
      wardId: wards[3].id,
      zoneId: northZone.id,
      assetId: assets[2].id,
      title: '[DEMO] Blocked stormwater drain overflowing onto market lane',
      description: 'Silt and plastic debris blocking trunk drain grate #9 causing ankle-deep waterlogging.',
      state: 'Delhi',
      city: 'New Delhi',
      locality: 'Karol Bagh',
      address: 'Ajmal Khan Road Junction',
      latitude: 28.6512,
      longitude: 77.1913,
      status: 'PENDING',
      lifecycleStatus: 'VERIFIED',
      priority: 'CRITICAL',
      priorityScore: 84,
      supportCount: 8,
      slaDueAt: new Date(now + 2 * 3600000),
      createdAt: new Date(now - 2 * 3600000),
    },
    {
      trackingId: 'INF-DEMO-000105',
      citizenId: citizen1.id,
      categoryId: catByCode.get('STREETLIGHT').id,
      departmentId: deptByCode.get('ELEC').id,
      wardId: wards[1].id,
      zoneId: centralZone.id,
      assetId: assets[1].id,
      title: '[DEMO] Three consecutive streetlights dark on Sansad Marg walk',
      description: 'Lights off after 7 PM along pedestrian corridor near government bus shelter.',
      state: 'Delhi',
      city: 'New Delhi',
      locality: 'Sansad Marg',
      address: 'Sansad Marg Pedestrian Corridor',
      latitude: 28.6189,
      longitude: 77.2092,
      status: 'RESOLVED',
      lifecycleStatus: 'RESOLVED',
      priority: 'MEDIUM',
      priorityScore: 46,
      supportCount: 4,
      verifiedAt: new Date(now - 48 * 3600000),
      verifiedById: adminUser.id,
      resolvedAt: new Date(now - 12 * 3600000),
      createdAt: new Date(now - 60 * 3600000),
    },
    {
      trackingId: 'INF-DEMO-000106',
      citizenId: citizen2.id,
      categoryId: catByCode.get('WATER_LEAKAGE').id,
      departmentId: deptByCode.get('WATR').id,
      wardId: wards[2].id,
      zoneId: northZone.id,
      assetId: assets[4].id,
      title: '[DEMO] Continuous potable pipeline leak near Civil Lines valve',
      description: 'Pressurized water escaping valve chamber #21 and flooding adjacent footpath.',
      state: 'Delhi',
      city: 'New Delhi',
      locality: 'Civil Lines',
      address: 'Alipur Road near Civil Lines Metro',
      latitude: 28.6771,
      longitude: 77.2252,
      status: 'IN_PROGRESS',
      lifecycleStatus: 'QUALITY_VERIFICATION',
      priority: 'HIGH',
      priorityScore: 71,
      supportCount: 5,
      createdAt: new Date(now - 36 * 3600000),
    },
    {
      trackingId: 'INF-DEMO-000107',
      citizenId: citizen1.id,
      categoryId: catByCode.get('ROAD_CRACK').id,
      departmentId: deptByCode.get('ROAD').id,
      wardId: wards[0].id,
      zoneId: centralZone.id,
      assetId: assets[0].id,
      title: '[DEMO] Longitudinal asphalt cracking along Janpath bus bay',
      description: 'Surface alligator cracking and aggregate raveling across 15m bus stop lane.',
      state: 'Delhi',
      city: 'New Delhi',
      locality: 'Connaught Place',
      address: 'Janpath Bus Bay Southbound',
      latitude: 28.6285,
      longitude: 77.2185,
      status: 'RESOLVED',
      lifecycleStatus: 'RESOLVED',
      priority: 'MEDIUM',
      priorityScore: 48,
      resolvedAt: new Date(now - 72 * 3600000),
      createdAt: new Date(now - 120 * 3600000),
    },
  ];

  const createdComplaints = [];
  for (const c of demoComplaints) {
    const created = await prismaClient.complaint.create({
      data: {
        ...c,
        isDemoData: true,
        priorityFactors: {
          baseCategoryWeight: 20,
          severityScore: c.priority === 'CRITICAL' ? 30 : c.priority === 'HIGH' ? 22 : 14,
          citizenSupportBoost: Math.min(15, (c.supportCount || 0) * 2),
          recurringAssetPenalty: c.assetId === assets[0].id ? 10 : 0,
        },
      },
    });
    createdComplaints.push(created);

    await prismaClient.complaintStatusHistory.create({
      data: {
        complaintId: created.id,
        changedById: created.citizenId,
        fromStatus: null,
        toStatus: 'PENDING',
        fromLifecycleStatus: null,
        toLifecycleStatus: 'SUBMITTED',
        note: 'Demonstration complaint registered.',
        createdAt: created.createdAt,
      },
    });

    if (created.lifecycleStatus !== 'SUBMITTED') {
      await prismaClient.complaintStatusHistory.create({
        data: {
          complaintId: created.id,
          changedById: adminUser.id,
          fromStatus: 'PENDING',
          toStatus: created.status,
          fromLifecycleStatus: 'SUBMITTED',
          toLifecycleStatus: created.lifecycleStatus,
          note: `Demonstration transition to ${created.lifecycleStatus}.`,
        },
      });
    }
  }

  // Link duplicate pair between 101 and 102
  await prismaClient.complaintDuplicate.create({
    data: {
      sourceComplaintId: createdComplaints[1].id,
      targetComplaintId: createdComplaints[0].id,
      similarityScore: 0.86,
      distanceMeters: 22.4,
      reasons: ['Within 25m PostGIS radius', 'Matching category: Potholes', 'Similar road crater description'],
      status: 'PENDING_REVIEW',
    },
  });

  // Create work orders for field workers
  const wo1 = await prismaClient.workOrder.create({
    data: {
      workOrderNumber: 'WO-DEMO-2026-01',
      complaintId: createdComplaints[0].id,
      departmentId: deptByCode.get('ROAD').id,
      assignedWorkerId: workerRoads.id,
      assignedById: managerRoads.id,
      status: 'IN_PROGRESS',
      instructions: 'Inspect cavity depth, clear loose debris, apply hot-mix asphalt patch and compact.',
      estimatedHours: 3.5,
      dueAt: new Date(now + 6 * 3600000),
      acceptedAt: new Date(now - 6 * 3600000),
      startedAt: new Date(now - 3 * 3600000),
    },
  });

  await prismaClient.workOrderActivity.create({
    data: {
      workOrderId: wo1.id,
      actorId: workerRoads.id,
      action: 'WORK_STARTED',
      previousStatus: 'ACCEPTED',
      newStatus: 'IN_PROGRESS',
      remarks: 'Traffic cones placed and base layer milled.',
    },
  });

  await prismaClient.workOrder.create({
    data: {
      workOrderNumber: 'WO-DEMO-2026-02',
      complaintId: createdComplaints[2].id,
      departmentId: deptByCode.get('ELEC').id,
      assignedWorkerId: workerElec.id,
      assignedById: adminUser.id,
      status: 'ASSIGNED',
      instructions: 'Check controller relay fuse and traffic signal phase synchronization at Barakhamba.',
      estimatedHours: 2,
      dueAt: new Date(now - 1 * 3600000),
    },
  });

  // SLA Escalation for overdue critical signal
  await prismaClient.sLAEscalation.create({
    data: {
      complaintId: createdComplaints[2].id,
      level: 1,
      reason: 'Critical SLA target (4 hours) exceeded without resolution.',
      notifiedUserIds: [adminUser.id],
      idempotencyKey: `demo-sla-esc-${createdComplaints[2].id}-L1`,
    },
  });

  // Feedback on resolved complaint
  await prismaClient.feedback.create({
    data: {
      complaintId: createdComplaints[4].id,
      citizenId: citizen1.id,
      rating: 5,
      comment: 'Streetlights restored promptly within 48 hours. Walkway is well-lit now.',
      satisfactionConfirmed: true,
    },
  });

  // Asset inspection & maintenance records for predictive risk module
  await prismaClient.assetInspection.create({
    data: {
      assetId: assets[0].id,
      inspectorId: workerRoads.id,
      condition: 'POOR',
      findings: 'Repeated monsoon water ingress along asphalt edge.',
      recommendedAction: 'Schedule full sub-base resurfacing.',
    },
  });

  await prismaClient.maintenanceRecord.create({
    data: {
      assetId: assets[0].id,
      complaintId: createdComplaints[6].id,
      performedById: workerRoads.id,
      maintenanceType: 'CORRECTIVE',
      summary: 'Crack sealing and cold patch applied along southbound bay.',
      costEstimate: 420,
      performedAt: new Date(now - 72 * 3600000),
      nextScheduledAt: new Date(now + 30 * 86400000),
    },
  });

  return { created: createdComplaints.length, message: 'Demonstration data seeded successfully.' };
}

const isDirectRun =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectRun) {
  const prisma = new PrismaClient();
  runDemoSeed(prisma)
    .then((res) => {
      console.log(res.message, res);
    })
    .catch((err) => {
      console.error('Demo seed failed:', err);
      process.exitCode = 1;
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}

import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs/promises';
import { execSync } from 'node:child_process';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import sharp from 'sharp';

const TEST_DB_URL =
  process.env.TEST_DATABASE_URL ||
  'postgresql://piyush@localhost:5432/infrawatch_test?schema=public';
const TEMP_UPLOAD_DIR = path.join(os.tmpdir(), `infrawatch-test-uploads-${Date.now()}`);

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = TEST_DB_URL;
process.env.JWT_ACCESS_SECRET = 'test_access_secret_at_least_32_characters_long_12345';
process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_at_least_32_characters_long_67890';
process.env.CSRF_SECRET = 'test_csrf_secret_at_least_32_characters_long_abcdef';
process.env.FRONTEND_URL = 'http://localhost:5173';
process.env.UPLOAD_DIR = TEMP_UPLOAD_DIR;
process.env.STORAGE_PROVIDER = 'local';
process.env.SUPER_ADMIN_EMAIL = 'superadmin.test@infrawatch.gov';
process.env.SUPER_ADMIN_PASSWORD = 'SuperAdmin#Test2026!';
process.env.RATE_LIMIT_AUTH_MAX = '200';
process.env.RATE_LIMIT_API_MAX = '1000';

const { createApp } = await import('../src/app.js');
const { prisma, disconnectPrisma } = await import('../src/utils/prisma.js');
const { seedDatabase } = await import('../prisma/seed.js');

const app = createApp();

function extractCookies(setCookieHeaders = []) {
  const map = {};
  for (const raw of setCookieHeaders) {
    const [pair] = raw.split(';');
    const idx = pair.indexOf('=');
    if (idx > 0) {
      map[pair.slice(0, idx).trim()] = decodeURIComponent(pair.slice(idx + 1).trim());
    }
  }
  return map;
}

describe('InfraWatch REST API Integration & Security Suite', () => {
  let citizenAAgent;
  let citizenACsrf;
  let citizenBAgent;
  let citizenBCsrf;
  let superAdminAgent;
  let superAdminCsrf;
  let adminAgent;
  let adminCsrf;

  let firstCategoryId;
  let firstDepartmentId;
  let createdComplaintId;
  let createdComplaintImageId;
  let createdTrackingId;

  beforeAll(async () => {
    const backendDir = path.resolve(process.cwd());
    execSync('npx prisma migrate deploy', {
      cwd: backendDir,
      env: { ...process.env, DATABASE_URL: TEST_DB_URL },
      stdio: 'pipe',
    });

    await prisma.$executeRawUnsafe(`
      TRUNCATE TABLE
        "Feedback",
        "Notification",
        "ComplaintRemark",
        "ComplaintStatusHistory",
        "ComplaintImage",
        "Complaint",
        "TrackingSequence",
        "PasswordResetToken",
        "RefreshToken",
        "AuditLog",
        "SystemSetting",
        "User",
        "ComplaintCategory",
        "Department"
      RESTART IDENTITY CASCADE;
    `);

    await seedDatabase(prisma);

    const categories = await prisma.complaintCategory.findMany({ orderBy: { sortOrder: 'asc' } });
    const departments = await prisma.department.findMany({ orderBy: { name: 'asc' } });
    firstCategoryId = categories[0].id;
    firstDepartmentId = departments[0].id;
  });

  afterAll(async () => {
    await disconnectPrisma();
    await fs.rm(TEMP_UPLOAD_DIR, { recursive: true, force: true }).catch(() => {});
  });

  it('GET /api/v1/health confirms DB connectivity and public stats/categories work', async () => {
    const health = await request(app).get('/api/v1/health');
    expect(health.status).toBe(200);
    expect(health.body.data.database).toBe('connected');

    const stats = await request(app).get('/api/v1/public/stats');
    expect(stats.status).toBe(200);
    expect(stats.body.data.categories.length).toBe(11);
    expect(stats.body.data.stats.activeDepartmentsCount).toBe(6);
  });

  it('registers citizen accounts, enforces strong password validation, and prevents role escalation', async () => {
    // Weak password rejected
    const weakRes = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Weak User',
      email: 'weak@example.com',
      password: 'password',
    });
    expect(weakRes.status).toBe(400);

    // Attempted privilege escalation with role: SUPER_ADMIN must still force CITIZEN
    citizenAAgent = request.agent(app);
    const regA = await citizenAAgent.post('/api/v1/auth/register').send({
      fullName: 'Citizen Alice',
      email: 'alice@example.com',
      phone: '555-0101',
      password: 'Citizen#Pass2026!',
      role: 'SUPER_ADMIN',
    });
    expect(regA.status).toBe(201);
    expect(regA.body.data.user.role).toBe('CITIZEN');
    expect(regA.body.data.user.passwordHash).toBeUndefined();
    citizenACsrf = regA.body.data.csrfToken;
    expect(citizenACsrf).toBeTruthy();

    // Register second citizen for IDOR testing
    citizenBAgent = request.agent(app);
    const regB = await citizenBAgent.post('/api/v1/auth/register').send({
      fullName: 'Citizen Bob',
      email: 'bob@example.com',
      password: 'Citizen#Pass2026!',
    });
    expect(regB.status).toBe(201);
    citizenBCsrf = regB.body.data.csrfToken;
  });

  it('rejects invalid login with generic message and enforces account brute-force lockout', async () => {
    // Register a disposable user for lockout testing
    await request(app).post('/api/v1/auth/register').send({
      fullName: 'Lockout Target',
      email: 'lockout@example.com',
      password: 'Target#Pass2026!',
    });

    for (let i = 0; i < 4; i++) {
      const bad = await request(app).post('/api/v1/auth/login').send({
        email: 'lockout@example.com',
        password: 'WrongPassword!1',
      });
      expect(bad.status).toBe(401);
      expect(bad.body.message).toBe('Invalid email or password');
    }

    // 5th attempt triggers lockout
    const locked = await request(app).post('/api/v1/auth/login').send({
      email: 'lockout@example.com',
      password: 'WrongPassword!1',
    });
    expect(locked.status).toBe(429);

    // Even valid password is blocked while locked
    const blockedValid = await request(app).post('/api/v1/auth/login').send({
      email: 'lockout@example.com',
      password: 'Target#Pass2026!',
    });
    expect(blockedValid.status).toBe(429);
  });

  it('rotates refresh tokens and detects refresh-token reuse', async () => {
    const loginRes = await request(app).post('/api/v1/auth/login').send({
      email: 'alice@example.com',
      password: 'Citizen#Pass2026!',
    });
    expect(loginRes.status).toBe(200);
    const initialCookies = extractCookies(loginRes.headers['set-cookie']);
    const initialCsrf = loginRes.body.data.csrfToken;

    // First refresh succeeds and rotates token
    const refresh1 = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', `iw_refresh=${initialCookies.iw_refresh}; iw_csrf=${initialCsrf}`)
      .set('X-CSRF-Token', initialCsrf);
    expect(refresh1.status).toBe(200);
    const rotatedCookies = extractCookies(refresh1.headers['set-cookie']);
    expect(rotatedCookies.iw_refresh).toBeTruthy();
    expect(rotatedCookies.iw_refresh).not.toBe(initialCookies.iw_refresh);

    // Replaying the OLD refresh token triggers reuse detection and revokes the family
    const replay = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', `iw_refresh=${initialCookies.iw_refresh}; iw_csrf=${initialCsrf}`)
      .set('X-CSRF-Token', initialCsrf);
    expect(replay.status).toBe(401);
    expect(replay.body.code).toBe('REFRESH_TOKEN_REUSE');

    // Rotated descendant token is now also revoked by family revocation
    const descendantAttempt = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', `iw_refresh=${rotatedCookies.iw_refresh}; iw_csrf=${refresh1.body.data.csrfToken}`)
      .set('X-CSRF-Token', refresh1.body.data.csrfToken);
    expect(descendantAttempt.status).toBe(401);
  });

  it('blocks state-changing cookie requests without valid CSRF token and blocks citizen access to admin APIs', async () => {
    // Missing CSRF token rejected
    const noCsrf = await citizenAAgent.post('/api/v1/complaints').send({
      title: 'Missing CSRF Test',
    });
    expect(noCsrf.status).toBe(403);
    expect(noCsrf.body.code).toBe('CSRF_INVALID');

    // Citizen denied admin endpoints
    const adminCheck = await citizenAAgent.get('/api/v1/admin/complaints');
    expect(adminCheck.status).toBe(403);

    const superAdminCheck = await citizenAAgent.get('/api/v1/super-admin/users');
    expect(superAdminCheck.status).toBe(403);
  });

  it('rejects disguised executable/invalid uploads and invalid coordinates on complaint submission', async () => {
    const fakeScript = Buffer.from('#!/bin/sh\necho pwned\n', 'utf8');
    const fakeUpload = await citizenAAgent
      .post('/api/v1/complaints')
      .set('X-CSRF-Token', citizenACsrf)
      .field('title', 'Disguised Malware Image')
      .field('categoryId', firstCategoryId)
      .field('description', 'Testing that non-image payloads with jpg extension are rejected.')
      .field('state', 'Illinois')
      .field('city', 'Springfield')
      .field('locality', 'Downtown')
      .field('address', '100 Main St, Springfield')
      .field('latitude', '39.7817')
      .field('longitude', '-89.6501')
      .attach('images', fakeScript, { filename: 'payload.jpg', contentType: 'image/jpeg' });

    expect(fakeUpload.status).toBe(400);
    expect(fakeUpload.body.code).toBe('INVALID_SIGNATURE');

    // Invalid coordinates rejected
    const badCoords = await citizenAAgent
      .post('/api/v1/complaints')
      .set('X-CSRF-Token', citizenACsrf)
      .field('title', 'Out of range coordinates')
      .field('categoryId', firstCategoryId)
      .field('description', 'Coordinate bounds validation test complaint description.')
      .field('state', 'Illinois')
      .field('city', 'Springfield')
      .field('locality', 'Downtown')
      .field('address', '100 Main St, Springfield')
      .field('latitude', '125.0')
      .field('longitude', '-89.6501');

    expect(badCoords.status).toBe(400);
  });

  it('submits valid complaint with PNG image, generates unique concurrent tracking IDs, and prevents IDOR', async () => {
    const pngBuffer = await sharp({
      create: { width: 24, height: 24, channels: 3, background: { r: 30, g: 58, b: 95 } },
    })
      .png()
      .toBuffer();

    const submit1 = await citizenAAgent
      .post('/api/v1/complaints')
      .set('X-CSRF-Token', citizenACsrf)
      .field('title', 'Severe Road Surface Collapse')
      .field('categoryId', firstCategoryId)
      .field('description', 'Large asphalt collapse spanning the eastbound lane creating traffic hazard.')
      .field('state', 'Illinois')
      .field('city', 'Springfield')
      .field('locality', 'North Ward')
      .field('address', '420 Oak Avenue, North Ward')
      .field('landmark', 'Near Public Library')
      .field('postalCode', '62701')
      .field('latitude', '39.79123')
      .field('longitude', '-89.64412')
      .attach('images', pngBuffer, { filename: 'pothole.png', contentType: 'image/png' });

    expect(submit1.status).toBe(201);
    const complaint = submit1.body.data.complaint;
    expect(complaint.trackingId).toMatch(/^INF-\d{4}-000001$/);
    expect(complaint.status).toBe('PENDING');
    expect(complaint.priority).toBe('MEDIUM');
    expect(complaint.images).toHaveLength(1);
    createdComplaintId = complaint.id;
    createdComplaintImageId = complaint.images[0].id;
    createdTrackingId = complaint.trackingId;

    // Concurrent submissions produce unique sequential IDs
    const concurrentReqs = [1, 2, 3].map((n) =>
      citizenBAgent
        .post('/api/v1/complaints')
        .set('X-CSRF-Token', citizenBCsrf)
        .field('title', `Concurrent Complaint Number ${n}`)
        .field('categoryId', firstCategoryId)
        .field('description', 'Concurrent submission test checking unique tracking ID generation.')
        .field('state', 'Illinois')
        .field('city', 'Chicago')
        .field('locality', 'Loop')
        .field('address', `${n}00 Adams St, Chicago`)
        .field('latitude', '41.8781')
        .field('longitude', '-87.6298')
    );
    const concurrentRes = await Promise.all(concurrentReqs);
    const ids = concurrentRes.map((r) => {
      expect(r.status).toBe(201);
      return r.body.data.complaint.trackingId;
    });
    expect(new Set(ids).size).toBe(3);

    // Owner can retrieve uploaded image
    const ownerImg = await citizenAAgent.get(
      `/api/v1/complaints/${createdComplaintId}/images/${createdComplaintImageId}`
    );
    expect(ownerImg.status).toBe(200);
    expect(ownerImg.headers['content-type']).toBe('image/png');

    // IDOR check: Citizen B cannot read Citizen A's complaint, history, or image
    const idorDetail = await citizenBAgent.get(`/api/v1/complaints/${createdComplaintId}`);
    expect(idorDetail.status).toBe(403);

    const idorHistory = await citizenBAgent.get(`/api/v1/complaints/${createdComplaintId}/history`);
    expect(idorHistory.status).toBe(403);

    const idorImg = await citizenBAgent.get(
      `/api/v1/complaints/${createdComplaintId}/images/${createdComplaintImageId}`
    );
    expect(idorImg.status).toBe(403);

    // Public tracking returns sanitized status without citizen PII
    const pubTrack = await request(app).get(`/api/v1/public/track/${createdTrackingId}`);
    expect(pubTrack.status).toBe(200);
    expect(pubTrack.body.data.complaint.trackingId).toBe(createdTrackingId);
    expect(pubTrack.body.data.complaint.citizen).toBeUndefined();
    expect(pubTrack.body.data.complaint.address).toBeUndefined();
  });

  it('allows super admin to create admin, protects last super admin, and manages workflow lifecycle', async () => {
    superAdminAgent = request.agent(app);
    const saLogin = await superAdminAgent.post('/api/v1/auth/login').send({
      email: process.env.SUPER_ADMIN_EMAIL,
      password: process.env.SUPER_ADMIN_PASSWORD,
    });
    expect(saLogin.status).toBe(200);
    expect(saLogin.body.data.user.role).toBe('SUPER_ADMIN');
    superAdminCsrf = saLogin.body.data.csrfToken;

    // Prevent deactivating or demoting last active SUPER_ADMIN
    const selfId = saLogin.body.data.user.id;
    const selfDeactivate = await superAdminAgent
      .patch(`/api/v1/super-admin/users/${selfId}`)
      .set('X-CSRF-Token', superAdminCsrf)
      .send({ isActive: false });
    expect(selfDeactivate.status).toBe(403);

    // Create ADMIN user
    const createAdm = await superAdminAgent
      .post('/api/v1/super-admin/admins')
      .set('X-CSRF-Token', superAdminCsrf)
      .send({
        fullName: 'Operations Admin',
        email: 'ops.admin@infrawatch.gov',
        password: 'Admin#Pass2026!',
        role: 'ADMIN',
        departmentId: firstDepartmentId,
      });
    expect(createAdm.status).toBe(201);
    expect(createAdm.body.data.user.role).toBe('ADMIN');

    adminAgent = request.agent(app);
    const admLogin = await adminAgent.post('/api/v1/auth/login').send({
      email: 'ops.admin@infrawatch.gov',
      password: 'Admin#Pass2026!',
    });
    expect(admLogin.status).toBe(200);
    adminCsrf = admLogin.body.data.csrfToken;

    // Admin cannot access super-admin endpoints
    const forbiddenSA = await adminAgent.get('/api/v1/super-admin/audit-logs');
    expect(forbiddenSA.status).toBe(403);

    // Admin assigns department & escalates priority to CRITICAL
    const assignRes = await adminAgent
      .patch(`/api/v1/admin/complaints/${createdComplaintId}/assign`)
      .set('X-CSRF-Token', adminCsrf)
      .send({ departmentId: firstDepartmentId });
    expect(assignRes.status).toBe(200);
    expect(assignRes.body.data.complaint.departmentId).toBe(firstDepartmentId);

    const priorityRes = await adminAgent
      .patch(`/api/v1/admin/complaints/${createdComplaintId}/priority`)
      .set('X-CSRF-Token', adminCsrf)
      .send({ priority: 'CRITICAL' });
    expect(priorityRes.status).toBe(200);
    expect(priorityRes.body.data.complaint.priority).toBe('CRITICAL');

    // Resolving without remark must fail
    const missingRemark = await adminAgent
      .patch(`/api/v1/admin/complaints/${createdComplaintId}/status`)
      .set('X-CSRF-Token', adminCsrf)
      .send({ status: 'RESOLVED', remark: '' });
    expect(missingRemark.status).toBe(400);

    // Resolving with remark succeeds and creates immutable history
    const resolveRes = await adminAgent
      .patch(`/api/v1/admin/complaints/${createdComplaintId}/status`)
      .set('X-CSRF-Token', adminCsrf)
      .send({
        status: 'RESOLVED',
        remark: 'Asphalt resurfaced and lane markings restored by Road Maintenance crew.',
      });
    expect(resolveRes.status).toBe(200);
    expect(resolveRes.body.data.complaint.status).toBe('RESOLVED');
    expect(resolveRes.body.data.complaint.resolvedAt).toBeTruthy();

    // Citizen can submit feedback only after resolution
    const feedbackRes = await citizenAAgent
      .post(`/api/v1/complaints/${createdComplaintId}/feedback`)
      .set('X-CSRF-Token', citizenACsrf)
      .send({ rating: 5, comment: 'Prompt repair!' });
    expect(feedbackRes.status).toBe(201);

    // Search, filtering, pagination & CSV export
    const filtered = await adminAgent.get('/api/v1/admin/complaints').query({
      search: 'Springfield',
      status: 'RESOLVED',
      priority: 'CRITICAL',
      page: 1,
      limit: 5,
    });
    expect(filtered.status).toBe(200);
    expect(filtered.body.data.complaints).toHaveLength(1);
    expect(filtered.body.meta.pagination.total).toBe(1);

    const csv = await adminAgent.get('/api/v1/admin/reports/export');
    expect(csv.status).toBe(200);
    expect(csv.headers['content-type']).toContain('text/csv');
    expect(csv.text).toContain(createdTrackingId);

    // Analytics & dashboard reflect real DB records
    const dash = await adminAgent.get('/api/v1/admin/dashboard');
    expect(dash.status).toBe(200);
    expect(dash.body.data.stats.totalComplaints).toBe(4);
    expect(dash.body.data.stats.resolvedComplaints).toBe(1);

    const analytics = await adminAgent.get('/api/v1/admin/analytics');
    expect(analytics.status).toBe(200);
    expect(analytics.body.data.monthlyTrends.length).toBe(6);

    // Citizen received notifications for submission, department assignment, and resolution
    const notes = await citizenAAgent.get('/api/v1/notifications');
    expect(notes.status).toBe(200);
    expect(notes.body.data.notifications.length).toBeGreaterThanOrEqual(3);

    // Audit logs visible to super admin
    const logs = await superAdminAgent.get('/api/v1/super-admin/audit-logs');
    expect(logs.status).toBe(200);
    expect(logs.body.data.logs.length).toBeGreaterThan(0);

    // Super Admin can dynamically create & update categories and departments
    const newCat = await superAdminAgent
      .post('/api/v1/super-admin/categories')
      .set('X-CSRF-Token', superAdminCsrf)
      .send({
        name: 'Bridge Structural Cracks',
        description: 'Visible cracking on municipal overpasses',
        defaultPriority: 'HIGH',
        sortOrder: 12,
      });
    expect(newCat.status).toBe(201);

    const newDept = await superAdminAgent
      .post('/api/v1/super-admin/departments')
      .set('X-CSRF-Token', superAdminCsrf)
      .send({
        name: 'Structural Engineering Unit',
        contactEmail: 'structures@infrawatch.gov',
      });
    expect(newDept.status).toBe(201);

    // Bulk status update works and creates audit log
    const remainingPending = await prisma.complaint.findMany({
      where: { status: 'PENDING' },
      select: { id: true },
    });
    const bulkRes = await adminAgent
      .patch('/api/v1/admin/complaints/bulk-status')
      .set('X-CSRF-Token', adminCsrf)
      .send({
        complaintIds: remainingPending.map((c) => c.id),
        status: 'IN_PROGRESS',
        remark: 'Batch dispatched to regional engineering teams.',
      });
    expect(bulkRes.status).toBe(200);
    expect(bulkRes.body.data.updatedCount).toBe(remainingPending.length);
  });

  it('rejects expired JWT tokens and supports forgot/reset password flow', async () => {
    const jwt = (await import('jsonwebtoken')).default;
    const expiredToken = jwt.sign(
      { sub: '00000000-0000-0000-0000-000000000000', role: 'CITIZEN', type: 'access' },
      process.env.JWT_ACCESS_SECRET,
      { expiresIn: -10, issuer: 'infrawatch', audience: 'infrawatch-api' }
    );

    const expiredRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${expiredToken}`);
    expect(expiredRes.status).toBe(401);

    // Forgot password always returns generic success
    const fpRes = await request(app).post('/api/v1/auth/forgot-password').send({
      email: 'alice@example.com',
    });
    expect(fpRes.status).toBe(200);

    // Nonexistent reset token rejected
    const badReset = await request(app).post('/api/v1/auth/reset-password').send({
      token: '0'.repeat(64),
      newPassword: 'NewStrong#Password2026!',
    });
    expect(badReset.status).toBe(400);

    // Real reset flow using generated token hash verified in DB
    const { generateRandomToken, sha256 } = await import('../src/utils/crypto.js');
    const alice = await prisma.user.findUnique({ where: { email: 'alice@example.com' } });
    const rawResetToken = generateRandomToken(32);
    await prisma.passwordResetToken.create({
      data: {
        userId: alice.id,
        tokenHash: sha256(rawResetToken),
        expiresAt: new Date(Date.now() + 600000),
      },
    });

    const resetOk = await request(app).post('/api/v1/auth/reset-password').send({
      token: rawResetToken,
      newPassword: 'AliceNew#Password2026!',
    });
    expect(resetOk.status).toBe(200);

    // Reusing same reset token fails
    const resetReuse = await request(app).post('/api/v1/auth/reset-password').send({
      token: rawResetToken,
      newPassword: 'Another#Password2026!',
    });
    expect(resetReuse.status).toBe(400);

    // Logging in with new password succeeds
    const loginNew = await request(app).post('/api/v1/auth/login').send({
      email: 'alice@example.com',
      password: 'AliceNew#Password2026!',
    });
    expect(loginNew.status).toBe(200);
  });

  it('enforces auth rate limiting when threshold is exceeded', async () => {
    const prevMax = process.env.RATE_LIMIT_AUTH_MAX;
    process.env.RATE_LIMIT_AUTH_MAX = '2';
    const limitedApp = createApp();
    process.env.RATE_LIMIT_AUTH_MAX = prevMax;

    const r1 = await request(limitedApp).post('/api/v1/auth/login').send({
      email: 'nobody@example.com',
      password: 'WrongPassword!1',
    });
    const r2 = await request(limitedApp).post('/api/v1/auth/login').send({
      email: 'nobody@example.com',
      password: 'WrongPassword!1',
    });
    const r3 = await request(limitedApp).post('/api/v1/auth/login').send({
      email: 'nobody@example.com',
      password: 'WrongPassword!1',
    });

    expect(r1.status).toBe(401);
    expect(r2.status).toBe(401);
    expect(r3.status).toBe(429);
    expect(r3.body.code).toBe('RATE_LIMITED');
  });
});

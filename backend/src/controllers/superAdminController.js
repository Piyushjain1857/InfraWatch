import { prisma } from '../utils/prisma.js';
import { hashPassword } from '../utils/crypto.js';
import { badRequest, conflict, forbidden, notFound } from '../utils/errors.js';
import { sanitizeUser, sendSuccess } from '../utils/response.js';
import { recordAuditLog } from '../services/auditService.js';
import { recordSecurityEvent } from '../services/securityEventService.js';
import { ALL_USER_ROLES } from '../validators/adminValidators.js';
import { ROLE_PERMISSION_MATRIX } from '../services/rbacService.js';

function toSlug(name) {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 110);
}

export async function listUsers(req, res, next) {
  try {
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 15)));
    const search = String(req.query.search || '').trim();
    const role = req.query.role && ALL_USER_ROLES.includes(req.query.role) ? req.query.role : undefined;
    const isActive =
      req.query.isActive === 'true' ? true : req.query.isActive === 'false' ? false : undefined;

    const where = {
      ...(role ? { role } : {}),
      ...(isActive !== undefined ? { isActive } : {}),
      ...(search
        ? {
            OR: [
              { fullName: { contains: search, mode: 'insensitive' } },
              { email: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [users, total] = await Promise.all([
      prisma.user.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          department: { select: { id: true, name: true, slug: true, code: true } },
          ward: { select: { id: true, name: true, code: true } },
          fieldWorkerProfile: true,
          _count: { select: { complaints: true, assignedWorkOrders: true } },
        },
      }),
      prisma.user.count({ where }),
    ]);

    return sendSuccess(
      res,
      200,
      'Users retrieved',
      {
        users: users.map((u) => ({
          ...sanitizeUser(u),
          complaintCount: u._count.complaints,
          workOrderCount: u._count.assignedWorkOrders,
        })),
      },
      {
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.max(1, Math.ceil(total / limit)),
        },
      }
    );
  } catch (err) {
    return next(err);
  }
}

export async function createAdminAccount(req, res, next) {
  try {
    const {
      fullName,
      email,
      phone,
      password,
      role,
      departmentId,
      wardId,
      badgeNumber,
      specialization,
      vehicleCode,
    } = req.body;

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw conflict('An account with this email already exists', 'EMAIL_EXISTS');
    }

    if (departmentId) {
      const dept = await prisma.department.findUnique({ where: { id: departmentId } });
      if (!dept || !dept.isActive) {
        throw badRequest('Selected department is invalid or inactive');
      }
    }

    const passwordHash = await hashPassword(password);
    const roleRecord = await prisma.role.findUnique({ where: { code: role } }).catch(() => null);

    const created = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          fullName,
          email,
          phone,
          passwordHash,
          role,
          roleId: roleRecord?.id || null,
          departmentId: departmentId || null,
          wardId: wardId || null,
          isActive: true,
        },
        include: {
          department: { select: { id: true, name: true, slug: true, code: true } },
          ward: { select: { id: true, name: true, code: true } },
          fieldWorkerProfile: true,
        },
      });

      if (role === 'FIELD_WORKER') {
        await tx.fieldWorkerProfile.create({
          data: {
            userId: user.id,
            badgeNumber: badgeNumber || `FW-${Date.now().toString().slice(-6)}`,
            specialization: specialization || 'General Field Maintenance',
            vehicleCode: vehicleCode || null,
          },
        });
      }

      await recordAuditLog(tx, {
        actorId: req.user.id,
        action: 'STAFF_ACCOUNT_CREATED',
        entityType: 'User',
        entityId: user.id,
        details: { email: user.email, role: user.role, departmentId: user.departmentId },
        req,
      });

      return tx.user.findUnique({
        where: { id: user.id },
        include: {
          department: { select: { id: true, name: true, slug: true, code: true } },
          ward: { select: { id: true, name: true, code: true } },
          fieldWorkerProfile: true,
        },
      });
    });

    return sendSuccess(res, 201, 'Account created successfully', {
      user: sanitizeUser(created),
    });
  } catch (err) {
    return next(err);
  }
}

export async function updateUserAccount(req, res, next) {
  try {
    const { id } = req.params;
    const { fullName, phone, role, isActive, departmentId, wardId } = req.body;

    const target = await prisma.user.findUnique({
      where: { id },
      include: { fieldWorkerProfile: true },
    });
    if (!target) {
      throw notFound('User account not found');
    }

    if (target.id === req.user.id) {
      if (isActive === false) {
        throw forbidden('You cannot deactivate your own active Super Administrator account');
      }
      if (role && role !== 'SUPER_ADMIN') {
        throw forbidden('You cannot demote your own Super Administrator role');
      }
    }

    const isLosingSuperAdmin =
      target.role === 'SUPER_ADMIN' &&
      target.isActive &&
      (isActive === false || (role && role !== 'SUPER_ADMIN'));

    if (isLosingSuperAdmin) {
      const activeSuperAdminCount = await prisma.user.count({
        where: { role: 'SUPER_ADMIN', isActive: true },
      });
      if (activeSuperAdminCount <= 1) {
        throw badRequest(
          'Cannot deactivate or demote the last active Super Administrator',
          null,
          'LAST_SUPER_ADMIN'
        );
      }
    }

    if (departmentId) {
      const dept = await prisma.department.findUnique({ where: { id: departmentId } });
      if (!dept) {
        throw badRequest('Department not found');
      }
    }

    const roleRecord = role ? await prisma.role.findUnique({ where: { code: role } }).catch(() => null) : null;

    const updated = await prisma.$transaction(async (tx) => {
      const user = await tx.user.update({
        where: { id },
        data: {
          ...(fullName !== undefined ? { fullName } : {}),
          ...(phone !== undefined ? { phone } : {}),
          ...(role !== undefined ? { role, ...(roleRecord ? { roleId: roleRecord.id } : {}) } : {}),
          ...(isActive !== undefined ? { isActive } : {}),
          ...(departmentId !== undefined ? { departmentId } : {}),
          ...(wardId !== undefined ? { wardId } : {}),
        },
        include: {
          department: { select: { id: true, name: true, slug: true, code: true } },
          ward: { select: { id: true, name: true, code: true } },
          fieldWorkerProfile: true,
        },
      });

      if (role === 'FIELD_WORKER' && !target.fieldWorkerProfile) {
        await tx.fieldWorkerProfile.create({
          data: {
            userId: id,
            badgeNumber: `FW-${Date.now().toString().slice(-6)}`,
            specialization: 'Municipal Field Operations',
          },
        });
      }

      if (isActive === false) {
        await tx.refreshToken.updateMany({
          where: { userId: id, revokedAt: null },
          data: { revokedAt: new Date() },
        });
        await tx.session.updateMany({
          where: { userId: id, revokedAt: null },
          data: { revokedAt: new Date() },
        });
        await recordSecurityEvent(tx, {
          userId: id,
          eventType: 'ACCOUNT_DEACTIVATED_BY_ADMIN',
          severity: 'HIGH',
          details: { actorId: req.user.id, email: user.email },
          req,
        });
      }

      await recordAuditLog(tx, {
        actorId: req.user.id,
        action: 'USER_ACCOUNT_UPDATED',
        entityType: 'User',
        entityId: id,
        details: {
          email: user.email,
          previousRole: target.role,
          newRole: user.role,
          previousActive: target.isActive,
          newActive: user.isActive,
        },
        req,
      });

      return user;
    });

    return sendSuccess(res, 200, 'User account updated', { user: sanitizeUser(updated) });
  } catch (err) {
    return next(err);
  }
}

export async function listRbacMatrix(_req, res, next) {
  try {
    const roles = await prisma.role.findMany({
      include: {
        permissions: { include: { permission: true } },
        _count: { select: { users: true } },
      },
      orderBy: { code: 'asc' },
    });

    return sendSuccess(res, 200, 'RBAC roles and permissions retrieved', {
      roles,
      matrix: ROLE_PERMISSION_MATRIX,
    });
  } catch (err) {
    return next(err);
  }
}

export async function listAllCategories(_req, res, next) {
  try {
    const categories = await prisma.complaintCategory.findMany({
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      include: {
        defaultDepartment: { select: { id: true, name: true } },
        _count: { select: { complaints: true } },
      },
    });
    return sendSuccess(res, 200, 'All categories retrieved', {
      categories: categories.map((c) => ({
        ...c,
        complaintCount: c._count.complaints,
      })),
    });
  } catch (err) {
    return next(err);
  }
}

export async function createCategory(req, res, next) {
  try {
    const { name, code, description, iconName, defaultPriority, defaultDepartmentId, isActive, sortOrder } = req.body;
    const slug = toSlug(name);

    const existing = await prisma.complaintCategory.findFirst({
      where: { OR: [{ name: { equals: name, mode: 'insensitive' } }, { slug }] },
    });
    if (existing) {
      throw conflict('An infrastructure category with this name already exists');
    }

    const category = await prisma.$transaction(async (tx) => {
      const created = await tx.complaintCategory.create({
        data: {
          name,
          slug,
          code: code || null,
          description,
          iconName,
          defaultPriority,
          defaultDepartmentId: defaultDepartmentId || null,
          isActive,
          sortOrder,
        },
      });

      await recordAuditLog(tx, {
        actorId: req.user.id,
        action: 'CATEGORY_CREATED',
        entityType: 'ComplaintCategory',
        entityId: created.id,
        details: { name: created.name },
        req,
      });

      return created;
    });

    return sendSuccess(res, 201, 'Category created successfully', { category });
  } catch (err) {
    return next(err);
  }
}

export async function updateCategory(req, res, next) {
  try {
    const { id } = req.params;
    const { name, code, description, iconName, defaultPriority, defaultDepartmentId, isActive, sortOrder } = req.body;

    const existing = await prisma.complaintCategory.findUnique({ where: { id } });
    if (!existing) {
      throw notFound('Category not found');
    }

    const slug = name ? toSlug(name) : existing.slug;
    const category = await prisma.$transaction(async (tx) => {
      const updated = await tx.complaintCategory.update({
        where: { id },
        data: { name, slug, code, description, iconName, defaultPriority, defaultDepartmentId, isActive, sortOrder },
      });

      await recordAuditLog(tx, {
        actorId: req.user.id,
        action: 'CATEGORY_UPDATED',
        entityType: 'ComplaintCategory',
        entityId: id,
        details: { name: updated.name, isActive: updated.isActive },
        req,
      });

      return updated;
    });

    return sendSuccess(res, 200, 'Category updated successfully', { category });
  } catch (err) {
    return next(err);
  }
}

export async function createDepartment(req, res, next) {
  try {
    const { name, code, description, contactEmail, isActive } = req.body;
    const slug = toSlug(name);

    const existing = await prisma.department.findFirst({
      where: { OR: [{ name: { equals: name, mode: 'insensitive' } }, { slug }] },
    });
    if (existing) {
      throw conflict('A department with this name already exists');
    }

    const department = await prisma.$transaction(async (tx) => {
      const created = await tx.department.create({
        data: { name, slug, code: code || null, description, contactEmail, isActive },
      });

      await recordAuditLog(tx, {
        actorId: req.user.id,
        action: 'DEPARTMENT_CREATED',
        entityType: 'Department',
        entityId: created.id,
        details: { name: created.name },
        req,
      });

      return created;
    });

    return sendSuccess(res, 201, 'Department created successfully', { department });
  } catch (err) {
    return next(err);
  }
}

export async function updateDepartment(req, res, next) {
  try {
    const { id } = req.params;
    const { name, code, description, contactEmail, isActive } = req.body;

    const existing = await prisma.department.findUnique({ where: { id } });
    if (!existing) {
      throw notFound('Department not found');
    }

    const slug = name ? toSlug(name) : existing.slug;
    const department = await prisma.$transaction(async (tx) => {
      const updated = await tx.department.update({
        where: { id },
        data: { name, slug, code, description, contactEmail, isActive },
      });

      await recordAuditLog(tx, {
        actorId: req.user.id,
        action: 'DEPARTMENT_UPDATED',
        entityType: 'Department',
        entityId: id,
        details: { name: updated.name, isActive: updated.isActive },
        req,
      });

      return updated;
    });

    return sendSuccess(res, 200, 'Department updated successfully', { department });
  } catch (err) {
    return next(err);
  }
}

export async function createGeographicZone(req, res, next) {
  try {
    const data = req.body;
    const existing = await prisma.geographicZone.findUnique({ where: { code: data.code } });
    if (existing) throw conflict('Zone code already exists');

    const zone = await prisma.$transaction(async (tx) => {
      const created = await tx.geographicZone.create({ data });
      await recordAuditLog(tx, {
        actorId: req.user.id,
        action: 'GEOGRAPHIC_ZONE_CREATED',
        entityType: 'GeographicZone',
        entityId: created.id,
        details: { code: created.code, name: created.name },
        req,
      });
      return created;
    });
    return sendSuccess(res, 201, 'Geographic zone created', { zone });
  } catch (err) {
    return next(err);
  }
}

export async function createWard(req, res, next) {
  try {
    const data = req.body;
    const existing = await prisma.ward.findUnique({ where: { code: data.code } });
    if (existing) throw conflict('Ward code already exists');

    const ward = await prisma.$transaction(async (tx) => {
      const created = await tx.ward.create({ data });
      await recordAuditLog(tx, {
        actorId: req.user.id,
        action: 'WARD_CREATED',
        entityType: 'Ward',
        entityId: created.id,
        details: { code: created.code, name: created.name },
        req,
      });
      return created;
    });
    return sendSuccess(res, 201, 'Municipal ward created', { ward });
  } catch (err) {
    return next(err);
  }
}

export async function listSlaPolicies(_req, res, next) {
  try {
    const policies = await prisma.sLAPolicy.findMany({
      orderBy: [{ priority: 'asc' }, { name: 'asc' }],
      include: {
        category: { select: { id: true, name: true } },
        department: { select: { id: true, name: true } },
      },
    });
    return sendSuccess(res, 200, 'SLA policies retrieved', { policies });
  } catch (err) {
    return next(err);
  }
}

export async function upsertSlaPolicy(req, res, next) {
  try {
    const data = req.body;
    const existing = await prisma.sLAPolicy.findFirst({
      where: { categoryId: data.categoryId || null, priority: data.priority },
    });

    const policy = await prisma.$transaction(async (tx) => {
      const saved = existing
        ? await tx.sLAPolicy.update({ where: { id: existing.id }, data })
        : await tx.sLAPolicy.create({ data });

      await recordAuditLog(tx, {
        actorId: req.user.id,
        action: 'SLA_POLICY_SAVED',
        entityType: 'SLAPolicy',
        entityId: saved.id,
        details: { name: saved.name, priority: saved.priority, resolutionTargetMinutes: saved.resolutionTargetMinutes },
        req,
      });
      return saved;
    });

    return sendSuccess(res, 200, 'SLA policy saved', { policy });
  } catch (err) {
    return next(err);
  }
}

export async function getAuditLogs(req, res, next) {
  try {
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 25)));
    const action = req.query.action ? String(req.query.action).trim() : undefined;
    const entityType = req.query.entityType ? String(req.query.entityType).trim() : undefined;
    const search = req.query.search ? String(req.query.search).trim() : undefined;

    const where = {
      ...(action ? { action: { contains: action, mode: 'insensitive' } } : {}),
      ...(entityType ? { entityType: { equals: entityType } } : {}),
      ...(search
        ? {
            OR: [
              { action: { contains: search, mode: 'insensitive' } },
              { entityType: { contains: search, mode: 'insensitive' } },
              { entityId: { contains: search, mode: 'insensitive' } },
              { actor: { email: { contains: search, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };

    const [logs, total] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          actor: { select: { id: true, fullName: true, email: true, role: true } },
        },
      }),
      prisma.auditLog.count({ where }),
    ]);

    return sendSuccess(
      res,
      200,
      'Audit logs retrieved',
      { logs },
      {
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.max(1, Math.ceil(total / limit)),
        },
      }
    );
  } catch (err) {
    return next(err);
  }
}

export async function getSecurityOverview(_req, res, next) {
  try {
    const now = new Date();
    const last24h = new Date(Date.now() - 86400000);

    const [
      activeSessions,
      failedLogins24h,
      lockoutEvents24h,
      rateLimitViolations24h,
      aiUsage24h,
      recentEvents,
      recentAuditActions,
    ] = await Promise.all([
      prisma.session.findMany({
        where: { revokedAt: null, expiresAt: { gt: now } },
        orderBy: { lastActiveAt: 'desc' },
        take: 50,
        select: {
          id: true,
          deviceInfo: true,
          ipAddress: true,
          mfaVerified: true,
          lastActiveAt: true,
          createdAt: true,
          user: { select: { id: true, fullName: true, email: true, role: true, mfaEnabled: true } },
        },
      }),
      prisma.securityEvent.count({
        where: { eventType: { in: ['LOGIN_FAILED', 'LOGIN_FAILED_UNKNOWN_ACCOUNT'] }, createdAt: { gte: last24h } },
      }),
      prisma.securityEvent.count({
        where: { eventType: 'ACCOUNT_LOCKED', createdAt: { gte: last24h } },
      }),
      prisma.securityEvent.count({
        where: { eventType: 'RATE_LIMIT_VIOLATION', createdAt: { gte: last24h } },
      }),
      prisma.aIUsageLog.groupBy({
        by: ['status'],
        where: { createdAt: { gte: last24h } },
        _count: { _all: true },
      }),
      prisma.securityEvent.findMany({
        orderBy: { createdAt: 'desc' },
        take: 40,
        include: {
          user: { select: { id: true, fullName: true, email: true, role: true } },
        },
      }),
      prisma.auditLog.findMany({
        where: {
          action: {
            in: [
              'STAFF_ACCOUNT_CREATED',
              'USER_ACCOUNT_UPDATED',
              'SYSTEM_SETTINGS_UPDATED',
              'SESSION_REVOKED_BY_ADMIN',
              'COMPLAINT_PRIORITY_UPDATED',
            ],
          },
        },
        orderBy: { createdAt: 'desc' },
        take: 15,
        include: {
          actor: { select: { id: true, fullName: true, email: true, role: true } },
        },
      }),
    ]);

    return sendSuccess(res, 200, 'Security operations overview retrieved', {
      metrics: {
        activeSessionsCount: activeSessions.length,
        failedLogins24h,
        lockoutEvents24h,
        rateLimitViolations24h,
        aiUsage24h: aiUsage24h.map((row) => ({ status: row.status, count: row._count._all })),
      },
      activeSessions,
      recentEvents,
      privilegedActions: recentAuditActions,
    });
  } catch (err) {
    return next(err);
  }
}

export async function revokeAnySession(req, res, next) {
  try {
    const { id } = req.params;
    const session = await prisma.session.findUnique({ where: { id } });
    if (!session || session.revokedAt !== null) {
      throw notFound('Active session not found');
    }

    await prisma.$transaction(async (tx) => {
      await tx.session.update({ where: { id }, data: { revokedAt: new Date() } });
      await tx.refreshToken.updateMany({
        where: { familyId: session.familyId, revokedAt: null },
        data: { revokedAt: new Date() },
      });

      await recordSecurityEvent(tx, {
        userId: session.userId,
        eventType: 'SESSION_REVOKED_BY_ADMIN',
        severity: 'HIGH',
        details: { revokedSessionId: id, revokedBy: req.user.id },
        req,
      });

      await recordAuditLog(tx, {
        actorId: req.user.id,
        action: 'SESSION_REVOKED_BY_ADMIN',
        entityType: 'Session',
        entityId: id,
        details: { targetUserId: session.userId },
        req,
      });
    });

    return sendSuccess(res, 200, 'Session terminated by Super Administrator');
  } catch (err) {
    return next(err);
  }
}

export async function resolveSecurityEvent(req, res, next) {
  try {
    const { id } = req.params;
    const existing = await prisma.securityEvent.findUnique({ where: { id } });
    if (!existing) throw notFound('Security event not found');

    const updated = await prisma.securityEvent.update({
      where: { id },
      data: {
        resolved: true,
        resolvedById: req.user.id,
        resolvedAt: new Date(),
      },
    });
    return sendSuccess(res, 200, 'Security event marked resolved', { event: updated });
  } catch (err) {
    return next(err);
  }
}

export async function getSystemSettings(_req, res, next) {
  try {
    const settings = await prisma.systemSetting.findMany({
      orderBy: { key: 'asc' },
      include: {
        updatedBy: { select: { id: true, fullName: true, email: true } },
      },
    });
    return sendSuccess(res, 200, 'System settings retrieved', { settings });
  } catch (err) {
    return next(err);
  }
}

export async function updateSystemSettings(req, res, next) {
  try {
    const { settings } = req.body;

    const updated = await prisma.$transaction(async (tx) => {
      const results = [];
      for (const item of settings) {
        const saved = await tx.systemSetting.upsert({
          where: { key: item.key },
          update: {
            value: item.value,
            ...(item.description !== undefined ? { description: item.description } : {}),
            ...(item.isPublic !== undefined ? { isPublic: item.isPublic } : {}),
            updatedById: req.user.id,
          },
          create: {
            key: item.key,
            value: item.value,
            description: item.description || null,
            isPublic: item.isPublic ?? false,
            updatedById: req.user.id,
          },
        });
        results.push(saved);
      }

      await recordAuditLog(tx, {
        actorId: req.user.id,
        action: 'SYSTEM_SETTINGS_UPDATED',
        entityType: 'SystemSetting',
        details: { keys: settings.map((s) => s.key) },
        req,
      });

      return results;
    });

    return sendSuccess(res, 200, 'Platform settings saved', { settings: updated });
  } catch (err) {
    return next(err);
  }
}

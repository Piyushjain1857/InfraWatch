import { prisma } from '../utils/prisma.js';
import { hashPassword } from '../utils/crypto.js';
import { badRequest, conflict, forbidden, notFound } from '../utils/errors.js';
import { sanitizeUser, sendSuccess } from '../utils/response.js';
import { recordAuditLog } from '../services/auditService.js';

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
    const role = req.query.role && ['CITIZEN', 'ADMIN', 'SUPER_ADMIN'].includes(req.query.role)
      ? req.query.role
      : undefined;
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
          department: { select: { id: true, name: true, slug: true } },
          _count: { select: { complaints: true } },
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
    const { fullName, email, phone, password, role, departmentId } = req.body;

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

    const created = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          fullName,
          email,
          phone,
          passwordHash,
          role,
          departmentId: departmentId || null,
          isActive: true,
        },
        include: {
          department: { select: { id: true, name: true, slug: true } },
        },
      });

      await recordAuditLog(tx, {
        actorId: req.user.id,
        action: 'ADMIN_ACCOUNT_CREATED',
        entityType: 'User',
        entityId: user.id,
        details: { email: user.email, role: user.role, departmentId: user.departmentId },
        req,
      });

      return user;
    });

    return sendSuccess(res, 201, 'Administrator account created', {
      user: sanitizeUser(created),
    });
  } catch (err) {
    return next(err);
  }
}

export async function updateUserAccount(req, res, next) {
  try {
    const { id } = req.params;
    const { fullName, phone, role, isActive, departmentId } = req.body;

    const target = await prisma.user.findUnique({ where: { id } });
    if (!target) {
      throw notFound('User account not found');
    }

    // Prevent self-deactivation or self-demotion
    if (target.id === req.user.id) {
      if (isActive === false) {
        throw forbidden('You cannot deactivate your own active Super Administrator account');
      }
      if (role && role !== 'SUPER_ADMIN') {
        throw forbidden('You cannot demote your own Super Administrator role');
      }
    }

    // Protect the last active SUPER_ADMIN from deactivation or demotion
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

    const updated = await prisma.$transaction(async (tx) => {
      const user = await tx.user.update({
        where: { id },
        data: {
          ...(fullName !== undefined ? { fullName } : {}),
          ...(phone !== undefined ? { phone } : {}),
          ...(role !== undefined ? { role } : {}),
          ...(isActive !== undefined ? { isActive } : {}),
          ...(departmentId !== undefined ? { departmentId } : {}),
        },
        include: {
          department: { select: { id: true, name: true, slug: true } },
        },
      });

      if (isActive === false) {
        await tx.refreshToken.updateMany({
          where: { userId: id, revokedAt: null },
          data: { revokedAt: new Date() },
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

export async function listAllCategories(_req, res, next) {
  try {
    const categories = await prisma.complaintCategory.findMany({
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      include: { _count: { select: { complaints: true } } },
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
    const { name, description, iconName, defaultPriority, isActive, sortOrder } = req.body;
    const slug = toSlug(name);

    const existing = await prisma.complaintCategory.findFirst({
      where: { OR: [{ name: { equals: name, mode: 'insensitive' } }, { slug }] },
    });
    if (existing) {
      throw conflict('An infrastructure category with this name already exists');
    }

    const category = await prisma.$transaction(async (tx) => {
      const created = await tx.complaintCategory.create({
        data: { name, slug, description, iconName, defaultPriority, isActive, sortOrder },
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
    const { name, description, iconName, defaultPriority, isActive, sortOrder } = req.body;

    const existing = await prisma.complaintCategory.findUnique({ where: { id } });
    if (!existing) {
      throw notFound('Category not found');
    }

    const slug = name ? toSlug(name) : existing.slug;
    const category = await prisma.$transaction(async (tx) => {
      const updated = await tx.complaintCategory.update({
        where: { id },
        data: { name, slug, description, iconName, defaultPriority, isActive, sortOrder },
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
    const { name, description, contactEmail, isActive } = req.body;
    const slug = toSlug(name);

    const existing = await prisma.department.findFirst({
      where: { OR: [{ name: { equals: name, mode: 'insensitive' } }, { slug }] },
    });
    if (existing) {
      throw conflict('A department with this name already exists');
    }

    const department = await prisma.$transaction(async (tx) => {
      const created = await tx.department.create({
        data: { name, slug, description, contactEmail, isActive },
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
    const { name, description, contactEmail, isActive } = req.body;

    const existing = await prisma.department.findUnique({ where: { id } });
    if (!existing) {
      throw notFound('Department not found');
    }

    const slug = name ? toSlug(name) : existing.slug;
    const department = await prisma.$transaction(async (tx) => {
      const updated = await tx.department.update({
        where: { id },
        data: { name, slug, description, contactEmail, isActive },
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

export async function getAuditLogs(req, res, next) {
  try {
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 25)));
    const action = req.query.action ? String(req.query.action).trim() : undefined;
    const entityType = req.query.entityType ? String(req.query.entityType).trim() : undefined;

    const where = {
      ...(action ? { action: { contains: action, mode: 'insensitive' } } : {}),
      ...(entityType ? { entityType: { equals: entityType } } : {}),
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

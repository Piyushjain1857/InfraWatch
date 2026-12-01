import { prisma } from '../utils/prisma.js';
import { sendSuccess, sanitizeUser } from '../utils/response.js';
import { recordAuditLog } from '../services/auditService.js';
import { getPermissionsForRole } from '../services/rbacService.js';

export async function getProfile(req, res) {
  return sendSuccess(res, 200, 'Profile retrieved', {
    user: sanitizeUser(req.user, getPermissionsForRole(req.user.role)),
  });
}

export async function updateProfile(req, res, next) {
  try {
    const { fullName, phone, preferredLocale } = req.body;

    const updated = await prisma.$transaction(async (tx) => {
      const user = await tx.user.update({
        where: { id: req.user.id },
        data: {
          fullName,
          phone,
          ...(preferredLocale ? { preferredLocale } : {}),
        },
        include: {
          department: { select: { id: true, name: true, slug: true, code: true } },
          ward: { select: { id: true, name: true, code: true } },
          fieldWorkerProfile: true,
        },
      });

      await recordAuditLog(tx, {
        actorId: req.user.id,
        action: 'PROFILE_UPDATED',
        entityType: 'User',
        entityId: req.user.id,
        details: { fullName, hasPhone: Boolean(phone), preferredLocale: user.preferredLocale },
        req,
      });

      return user;
    });

    return sendSuccess(res, 200, 'Profile updated successfully', {
      user: sanitizeUser(updated, getPermissionsForRole(updated.role)),
    });
  } catch (err) {
    return next(err);
  }
}

export async function getActiveCategories(_req, res, next) {
  try {
    const categories = await prisma.complaintCategory.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      include: {
        defaultDepartment: { select: { id: true, name: true } },
      },
    });
    return sendSuccess(res, 200, 'Categories retrieved', { categories });
  } catch (err) {
    return next(err);
  }
}

export async function getActiveDepartments(_req, res, next) {
  try {
    const departments = await prisma.department.findMany({
      where: { isActive: true },
      orderBy: { name: 'asc' },
    });
    return sendSuccess(res, 200, 'Departments retrieved', { departments });
  } catch (err) {
    return next(err);
  }
}

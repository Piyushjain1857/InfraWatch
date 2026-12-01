export function sendSuccess(res, statusCode = 200, message = 'Success', data = null, meta = null) {
  const payload = {
    success: true,
    message,
  };
  if (data !== null && data !== undefined) {
    payload.data = data;
  }
  if (meta !== null && meta !== undefined) {
    payload.meta = meta;
  }
  return res.status(statusCode).json(payload);
}

export function sanitizeUser(user, permissions = null) {
  if (!user) return null;
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    phone: user.phone ?? null,
    role: user.role,
    isActive: user.isActive,
    departmentId: user.departmentId ?? null,
    department: user.department
      ? {
          id: user.department.id,
          name: user.department.name,
          slug: user.department.slug,
          code: user.department.code ?? null,
        }
      : null,
    wardId: user.wardId ?? null,
    ward: user.ward
      ? {
          id: user.ward.id,
          name: user.ward.name,
          code: user.ward.code,
        }
      : null,
    preferredLocale: user.preferredLocale || 'en',
    mfaEnabled: Boolean(user.mfaEnabled),
    fieldWorkerProfile: user.fieldWorkerProfile
      ? {
          id: user.fieldWorkerProfile.id,
          badgeNumber: user.fieldWorkerProfile.badgeNumber,
          specialization: user.fieldWorkerProfile.specialization,
          isAvailable: user.fieldWorkerProfile.isAvailable,
          locationConsentGranted: user.fieldWorkerProfile.locationConsentGranted,
          maxActiveTasks: user.fieldWorkerProfile.maxActiveTasks,
          completedTasksCount: user.fieldWorkerProfile.completedTasksCount,
          avgCompletionHours: user.fieldWorkerProfile.avgCompletionHours,
        }
      : null,
    ...(permissions ? { permissions } : {}),
    lastLoginAt: user.lastLoginAt ?? null,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

export function escapeCsvCell(value) {
  if (value === null || value === undefined) return '';
  let str = String(value);
  // Prevent CSV formula injection in spreadsheet tools
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export const ROLE_PERMISSION_MATRIX = {
  CITIZEN: [
    'complaints:create',
    'complaints:read:own',
    'complaints:support',
    'complaints:feedback',
    'complaints:reopen:own',
    'ai:analyze:image',
    'ai:copilot:citizen',
    'assets:read:public',
    'notifications:read',
  ],
  FIELD_WORKER: [
    'complaints:read:assigned',
    'work_orders:read:own',
    'work_orders:execute',
    'work_orders:upload_evidence',
    'assets:read',
    'assets:inspect',
    'ai:copilot:worker',
    'notifications:read',
  ],
  DEPARTMENT_MANAGER: [
    'complaints:read:department',
    'complaints:transition:department',
    'complaints:assign_worker',
    'complaints:remark',
    'work_orders:read:department',
    'work_orders:manage:department',
    'work_orders:verify:department',
    'assets:read',
    'assets:manage:department',
    'sla:read:department',
    'analytics:read:department',
    'reports:export:department',
    'ai:copilot:admin',
    'ai:verify_repair',
    'notifications:read',
  ],
  ADMIN: [
    'complaints:create',
    'complaints:read:all',
    'complaints:transition',
    'complaints:assign_department',
    'complaints:assign_worker',
    'complaints:override_priority',
    'complaints:review_duplicates',
    'complaints:remark',
    'work_orders:read:all',
    'work_orders:manage',
    'work_orders:verify',
    'assets:read',
    'assets:manage',
    'sla:read',
    'analytics:read',
    'predictive:read',
    'reports:export',
    'ai:analyze:image',
    'ai:verify_repair',
    'ai:review',
    'ai:copilot:admin',
    'notifications:read',
  ],
  SUPER_ADMIN: ['*'],
  AUDITOR: [
    'complaints:read:all',
    'audit:read',
    'sla:read',
    'analytics:read',
    'predictive:read',
    'assets:read',
    'work_orders:read:all',
    'reports:export',
    'security:read',
    'notifications:read',
  ],
};

export function getPermissionsForRole(role) {
  return ROLE_PERMISSION_MATRIX[role] || [];
}

export function hasPermission(userOrRole, permission) {
  const role = typeof userOrRole === 'string' ? userOrRole : userOrRole?.role;
  const perms = getPermissionsForRole(role);
  return perms.includes('*') || perms.includes(permission);
}

export function isStaffRole(role) {
  return ['ADMIN', 'SUPER_ADMIN', 'DEPARTMENT_MANAGER', 'AUDITOR'].includes(role);
}

export function isDepartmentScopedRole(role) {
  return role === 'DEPARTMENT_MANAGER';
}

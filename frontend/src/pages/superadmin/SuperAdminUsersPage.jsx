import { useCallback, useEffect, useState } from 'react';
import { UserPlus, Edit2 } from 'lucide-react';
import { api, getApiErrorMessage } from '../../services/api.js';
import { useDebounce } from '../../hooks/useDebounce.js';
import { useToast } from '../../context/ToastContext.jsx';
import { DataTable } from '../../components/DataTable.jsx';
import { ConfirmDialog, ModalDialog } from '../../components/ModalDialog.jsx';
import { ErrorBanner } from '../../components/FeedbackStates.jsx';
import { formatDate } from '../../components/StatusBadge.jsx';

const ROLE_OPTIONS = [
  { value: 'CITIZEN', label: 'Citizen' },
  { value: 'FIELD_WORKER', label: 'Field Worker' },
  { value: 'DEPARTMENT_MANAGER', label: 'Department Manager' },
  { value: 'ADMIN', label: 'Admin' },
  { value: 'SUPER_ADMIN', label: 'Super Admin' },
  { value: 'AUDITOR', label: 'Auditor' },
];

export function SuperAdminUsersPage() {
  const { addToast } = useToast();
  const [users, setUsers] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 350);
  const [roleFilter, setRoleFilter] = useState('');
  const [page, setPage] = useState(1);

  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    password: '',
    role: 'ADMIN',
    departmentId: '',
    badgeNumber: '',
    specialization: '',
    vehicleCode: '',
  });
  const [saving, setSaving] = useState(false);

  const [editUser, setEditUser] = useState(null);
  const [editForm, setEditForm] = useState({ role: 'CITIZEN', departmentId: '', isActive: true });
  const [toggleTarget, setToggleTarget] = useState(null);

  useEffect(() => {
    api.get('/departments').then((r) => setDepartments(r.data?.data?.departments || [])).catch(() => {});
  }, []);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/super-admin/users', {
        params: {
          page,
          limit: 15,
          ...(debouncedSearch ? { search: debouncedSearch } : {}),
          ...(roleFilter ? { role: roleFilter } : {}),
        },
      });
      setUsers(res.data?.data?.users || []);
      setPagination(res.data?.meta?.pagination || null);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load user accounts.'));
    } finally {
      setLoading(false);
    }
  }, [page, debouncedSearch, roleFilter]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const handleCreateAdmin = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/super-admin/admins', {
        ...createForm,
        phone: createForm.phone.trim() || undefined,
        departmentId: createForm.departmentId || null,
        ...(createForm.role === 'FIELD_WORKER'
          ? {
              badgeNumber: createForm.badgeNumber.trim() || undefined,
              specialization: createForm.specialization.trim() || undefined,
              vehicleCode: createForm.vehicleCode.trim() || undefined,
            }
          : {}),
      });
      addToast('Staff account created.', { variant: 'success' });
      setCreateOpen(false);
      setCreateForm({
        fullName: '',
        email: '',
        phone: '',
        password: '',
        role: 'ADMIN',
        departmentId: '',
        badgeNumber: '',
        specialization: '',
        vehicleCode: '',
      });
      await loadUsers();
    } catch (err) {
      addToast(getApiErrorMessage(err, 'Failed to create account.'), { variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleEditSave = async (e) => {
    e.preventDefault();
    if (!editUser) return;
    setSaving(true);
    try {
      await api.patch(`/super-admin/users/${editUser.id}`, {
        role: editForm.role,
        departmentId: editForm.departmentId || null,
        isActive: editForm.isActive,
      });
      addToast('User permissions updated.', { variant: 'success' });
      setEditUser(null);
      await loadUsers();
    } catch (err) {
      addToast(getApiErrorMessage(err, 'Unable to update user account.'), { variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmToggleActive = async () => {
    if (!toggleTarget) return;
    setSaving(true);
    try {
      await api.patch(`/super-admin/users/${toggleTarget.id}`, {
        isActive: !toggleTarget.isActive,
      });
      addToast(
        `Account ${toggleTarget.isActive ? 'deactivated' : 'activated'}.`,
        { variant: 'success' }
      );
      setToggleTarget(null);
      await loadUsers();
    } catch (err) {
      addToast(getApiErrorMessage(err, 'Unable to update account status.'), { variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const columns = [
    {
      key: 'user',
      header: 'User',
      render: (row) => (
        <div>
          <strong>{row.fullName}</strong>
          <div className="iw-muted" style={{ fontSize: '0.78rem' }}>{row.email}</div>
        </div>
      ),
    },
    {
      key: 'role',
      header: 'Role',
      render: (row) => (
        <span
          className={`iw-badge ${
            row.role === 'SUPER_ADMIN'
              ? 'iw-badge--critical'
              : row.role === 'ADMIN' || row.role === 'DEPARTMENT_MANAGER'
                ? 'iw-badge--in-progress'
                : row.role === 'FIELD_WORKER'
                  ? 'iw-badge--high'
                  : 'iw-badge--medium'
          }`}
        >
          {row.role.replace(/_/g, ' ')}
        </span>
      ),
    },
    {
      key: 'department',
      header: 'Department',
      render: (row) => row.department?.name || '—',
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <span className={`iw-badge ${row.isActive ? 'iw-badge--resolved' : 'iw-badge--pending'}`}>
          {row.isActive ? 'Active' : 'Inactive'}
        </span>
      ),
    },
    {
      key: 'createdAt',
      header: 'Joined',
      render: (row) => formatDate(row.createdAt),
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (row) => (
        <div style={{ display: 'flex', gap: '0.375rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="iw-btn iw-btn--secondary iw-btn--sm"
            onClick={() => {
              setEditUser(row);
              setEditForm({
                role: row.role,
                departmentId: row.departmentId || '',
                isActive: row.isActive,
              });
            }}
          >
            <Edit2 size={14} aria-hidden="true" />
            <span>Edit</span>
          </button>
          <button
            type="button"
            className="iw-btn iw-btn--ghost iw-btn--sm"
            onClick={() => setToggleTarget(row)}
          >
            {row.isActive ? 'Deactivate' : 'Activate'}
          </button>
        </div>
      ),
    },
  ];

  return (
    <div>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', marginBottom: '1.25rem' }}>
        <div>
          <h1>User, Staff &amp; RBAC Directory</h1>
          <p className="iw-muted">
            Provision administrators, department managers, field workers, and auditors with department scoping.
          </p>
        </div>
        <button type="button" className="iw-btn iw-btn--primary" onClick={() => setCreateOpen(true)}>
          <UserPlus size={17} aria-hidden="true" />
          <span>Create Staff Account</span>
        </button>
      </div>

      <search>
        <div className="iw-filter-bar">
          <div className="iw-field">
            <label htmlFor="sa-user-search" className="iw-label">Search Users</label>
            <input
              id="sa-user-search"
              type="search"
              className="iw-input"
              placeholder="Name or email..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <div className="iw-field">
            <label htmlFor="sa-user-role" className="iw-label">Role</label>
            <select
              id="sa-user-role"
              className="iw-select"
              value={roleFilter}
              onChange={(e) => {
                setRoleFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Roles</option>
              {ROLE_OPTIONS.map((r) => (
                <option key={r.value} value={r.value}>{r.label}</option>
              ))}
            </select>
          </div>
        </div>
      </search>

      {error && (
        <div style={{ marginBottom: '1rem' }}>
          <ErrorBanner message={error} onRetry={loadUsers} />
        </div>
      )}

      <DataTable
        caption="Platform user and administrator directory"
        columns={columns}
        rows={users}
        loading={loading}
        pagination={pagination}
        onPageChange={setPage}
      />

      {/* Create Staff / User Modal */}
      <ModalDialog
        open={createOpen}
        onClose={() => !saving && setCreateOpen(false)}
        title="Create Staff or User Account"
        footer={
          <>
            <button type="button" className="iw-btn iw-btn--secondary" onClick={() => setCreateOpen(false)} disabled={saving}>
              Cancel
            </button>
            <button type="submit" form="create-admin-form" className="iw-btn iw-btn--primary" disabled={saving}>
              {saving ? 'Creating...' : 'Create Account'}
            </button>
          </>
        }
      >
        <form id="create-admin-form" className="iw-form" onSubmit={handleCreateAdmin}>
          <div className="iw-field">
            <label htmlFor="ca-name" className="iw-label">Full Name</label>
            <input
              id="ca-name"
              type="text"
              className="iw-input"
              value={createForm.fullName}
              onChange={(e) => setCreateForm((f) => ({ ...f, fullName: e.target.value }))}
              required
            />
          </div>
          <div className="iw-field">
            <label htmlFor="ca-email" className="iw-label">Email Address</label>
            <input
              id="ca-email"
              type="email"
              className="iw-input"
              value={createForm.email}
              onChange={(e) => setCreateForm((f) => ({ ...f, email: e.target.value }))}
              required
            />
          </div>
          <div className="iw-field">
            <label htmlFor="ca-password" className="iw-label">Temporary Password</label>
            <span className="iw-hint">Min 8 chars, upper, lower, number, special char.</span>
            <input
              id="ca-password"
              type="password"
              className="iw-input"
              minLength={8}
              pattern="(?=.*\d)(?=.*[a-z])(?=.*[A-Z])(?=.*[^\w\s]).{8,}"
              value={createForm.password}
              onChange={(e) => setCreateForm((f) => ({ ...f, password: e.target.value }))}
              required
            />
          </div>
          <div className="iw-field-grid">
            <div className="iw-field">
              <label htmlFor="ca-role" className="iw-label">Role</label>
              <select
                id="ca-role"
                className="iw-select"
                value={createForm.role}
                onChange={(e) => setCreateForm((f) => ({ ...f, role: e.target.value }))}
              >
                {ROLE_OPTIONS.map((r) => (
                  <option key={r.value} value={r.value}>{r.label}</option>
                ))}
              </select>
            </div>
            <div className="iw-field">
              <label htmlFor="ca-dept" className="iw-label">Department</label>
              <select
                id="ca-dept"
                className="iw-select"
                value={createForm.departmentId}
                onChange={(e) => setCreateForm((f) => ({ ...f, departmentId: e.target.value }))}
              >
                <option value="">None (Cross-Department)</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            </div>
          </div>
          {createForm.role === 'FIELD_WORKER' && (
            <div className="iw-field-grid">
              <div className="iw-field">
                <label htmlFor="ca-badge" className="iw-label">Badge Number</label>
                <input
                  id="ca-badge"
                  type="text"
                  className="iw-input"
                  placeholder="FW-204"
                  value={createForm.badgeNumber}
                  onChange={(e) => setCreateForm((f) => ({ ...f, badgeNumber: e.target.value }))}
                />
              </div>
              <div className="iw-field">
                <label htmlFor="ca-spec" className="iw-label">Specialization</label>
                <input
                  id="ca-spec"
                  type="text"
                  className="iw-input"
                  placeholder="Road & Asphalt Repair"
                  value={createForm.specialization}
                  onChange={(e) => setCreateForm((f) => ({ ...f, specialization: e.target.value }))}
                />
              </div>
              <div className="iw-field">
                <label htmlFor="ca-vehicle" className="iw-label">Vehicle Code</label>
                <input
                  id="ca-vehicle"
                  type="text"
                  className="iw-input"
                  placeholder="VAN-11"
                  value={createForm.vehicleCode}
                  onChange={(e) => setCreateForm((f) => ({ ...f, vehicleCode: e.target.value }))}
                />
              </div>
            </div>
          )}
        </form>
      </ModalDialog>

      {/* Edit User Modal */}
      <ModalDialog
        open={Boolean(editUser)}
        onClose={() => !saving && setEditUser(null)}
        title={editUser ? `Manage ${editUser.fullName}` : 'Manage User'}
        footer={
          <>
            <button type="button" className="iw-btn iw-btn--secondary" onClick={() => setEditUser(null)} disabled={saving}>
              Cancel
            </button>
            <button type="submit" form="edit-user-form" className="iw-btn iw-btn--primary" disabled={saving}>
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </>
        }
      >
        <form id="edit-user-form" className="iw-form" onSubmit={handleEditSave}>
          <div className="iw-field">
            <label htmlFor="eu-role" className="iw-label">Role</label>
            <select
              id="eu-role"
              className="iw-select"
              value={editForm.role}
              onChange={(e) => setEditForm((f) => ({ ...f, role: e.target.value }))}
            >
              {ROLE_OPTIONS.map((r) => (
                <option key={r.value} value={r.value}>{r.label}</option>
              ))}
            </select>
          </div>
          <div className="iw-field">
            <label htmlFor="eu-dept" className="iw-label">Assigned Department</label>
            <select
              id="eu-dept"
              className="iw-select"
              value={editForm.departmentId}
              onChange={(e) => setEditForm((f) => ({ ...f, departmentId: e.target.value }))}
            >
              <option value="">None</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <input
              type="checkbox"
              checked={editForm.isActive}
              onChange={(e) => setEditForm((f) => ({ ...f, isActive: e.target.checked }))}
            />
            <span>Account is active</span>
          </label>
        </form>
      </ModalDialog>

      <ConfirmDialog
        open={Boolean(toggleTarget)}
        onClose={() => !saving && setToggleTarget(null)}
        onConfirm={handleConfirmToggleActive}
        title={toggleTarget?.isActive ? 'Deactivate Account?' : 'Activate Account?'}
        message={
          toggleTarget?.isActive
            ? `Deactivating ${toggleTarget.fullName} will immediately revoke their active sessions.`
            : `Activate ${toggleTarget?.fullName} so they can sign in again?`
        }
        confirmLabel={toggleTarget?.isActive ? 'Deactivate' : 'Activate'}
        destructive={Boolean(toggleTarget?.isActive)}
        busy={saving}
      />
    </div>
  );
}

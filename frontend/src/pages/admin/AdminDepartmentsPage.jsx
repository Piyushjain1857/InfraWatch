import { useCallback, useEffect, useState } from 'react';
import { Plus, Edit2 } from 'lucide-react';
import { api, getApiErrorMessage } from '../../services/api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { DataTable } from '../../components/DataTable.jsx';
import { ModalDialog } from '../../components/ModalDialog.jsx';
import { ErrorBanner } from '../../components/FeedbackStates.jsx';

export function AdminDepartmentsPage() {
  const { isSuperAdmin } = useAuth();
  const { addToast } = useToast();
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingDept, setEditingDept] = useState(null);
  const [form, setForm] = useState({ name: '', description: '', contactEmail: '', isActive: true });
  const [saving, setSaving] = useState(false);

  const loadDepartments = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/admin/departments');
      setDepartments(res.data?.data?.departments || []);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load department metrics.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDepartments();
  }, [loadDepartments]);

  const openCreateModal = () => {
    setEditingDept(null);
    setForm({ name: '', description: '', contactEmail: '', isActive: true });
    setModalOpen(true);
  };

  const openEditModal = (dept) => {
    setEditingDept(dept);
    setForm({
      name: dept.name,
      description: dept.description || '',
      contactEmail: dept.contactEmail || '',
      isActive: dept.isActive,
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingDept) {
        await api.patch(`/super-admin/departments/${editingDept.id}`, form);
        addToast('Department updated.', { variant: 'success' });
      } else {
        await api.post('/super-admin/departments', form);
        addToast('Department created.', { variant: 'success' });
      }
      setModalOpen(false);
      await loadDepartments();
    } catch (err) {
      addToast(getApiErrorMessage(err, 'Failed to save department.'), { variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const columns = [
    {
      key: 'name',
      header: 'Department',
      render: (row) => (
        <div>
          <strong>{row.name}</strong>
          {row.contactEmail && <div className="iw-muted" style={{ fontSize: '0.78rem' }}>{row.contactEmail}</div>}
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <span className={`iw-badge ${row.isActive ? 'iw-badge--resolved' : 'iw-badge--medium'}`}>
          {row.isActive ? 'Active' : 'Inactive'}
        </span>
      ),
    },
    { key: 'total', header: 'Assigned', render: (row) => row.totalComplaints },
    { key: 'pending', header: 'Pending', render: (row) => row.pendingComplaints },
    { key: 'inProgress', header: 'In Progress', render: (row) => row.inProgressComplaints },
    { key: 'resolved', header: 'Resolved', render: (row) => row.resolvedComplaints },
    { key: 'rate', header: 'Resolution Rate', render: (row) => `${row.resolutionRate}%` },
    { key: 'avg', header: 'Avg Resolution', render: (row) => `${row.avgResolutionHours}h` },
    ...(isSuperAdmin
      ? [
          {
            key: 'actions',
            header: 'Actions',
            render: (row) => (
              <button
                type="button"
                className="iw-btn iw-btn--secondary iw-btn--sm"
                onClick={() => openEditModal(row)}
              >
                <Edit2 size={14} aria-hidden="true" />
                <span>Edit</span>
              </button>
            ),
          },
        ]
      : []),
  ];

  return (
    <div>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', marginBottom: '1.25rem' }}>
        <div>
          <h1>Departments & Workload</h1>
          <p className="iw-muted">Track assigned backlog, pending counts, and resolution performance across departments.</p>
        </div>
        {isSuperAdmin && (
          <button type="button" className="iw-btn iw-btn--primary" onClick={openCreateModal}>
            <Plus size={17} aria-hidden="true" />
            <span>Create Department</span>
          </button>
        )}
      </div>

      {error && (
        <div style={{ marginBottom: '1rem' }}>
          <ErrorBanner message={error} onRetry={loadDepartments} />
        </div>
      )}

      <DataTable
        caption="Municipal departments workload and resolution performance"
        columns={columns}
        rows={departments}
        loading={loading}
      />

      <ModalDialog
        open={modalOpen}
        onClose={() => !saving && setModalOpen(false)}
        title={editingDept ? 'Edit Department' : 'Create Department'}
        footer={
          <>
            <button type="button" className="iw-btn iw-btn--secondary" onClick={() => setModalOpen(false)} disabled={saving}>
              Cancel
            </button>
            <button type="submit" form="dept-form" className="iw-btn iw-btn--primary" disabled={saving}>
              {saving ? 'Saving...' : 'Save Department'}
            </button>
          </>
        }
      >
        <form id="dept-form" className="iw-form" onSubmit={handleSave}>
          <div className="iw-field">
            <label htmlFor="dept-name" className="iw-label">Department Name</label>
            <input
              id="dept-name"
              type="text"
              className="iw-input"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              required
            />
          </div>
          <div className="iw-field">
            <label htmlFor="dept-email" className="iw-label">Contact Email</label>
            <input
              id="dept-email"
              type="email"
              className="iw-input"
              value={form.contactEmail}
              onChange={(e) => setForm((f) => ({ ...f, contactEmail: e.target.value }))}
            />
          </div>
          <div className="iw-field">
            <label htmlFor="dept-desc" className="iw-label">Description</label>
            <textarea
              id="dept-desc"
              className="iw-textarea"
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
            />
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={(e) => setForm((f) => ({ ...f, isActive: e.target.checked }))}
            />
            <span>Department is active</span>
          </label>
        </form>
      </ModalDialog>
    </div>
  );
}

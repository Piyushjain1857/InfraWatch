import { useCallback, useEffect, useState } from 'react';
import { Edit2, Plus } from 'lucide-react';
import { api, getApiErrorMessage } from '../../services/api.js';
import { useToast } from '../../context/ToastContext.jsx';
import { DataTable } from '../../components/DataTable.jsx';
import { ModalDialog } from '../../components/ModalDialog.jsx';
import { ErrorBanner } from '../../components/FeedbackStates.jsx';
import { PriorityBadge } from '../../components/StatusBadge.jsx';

export function SuperAdminCategoriesPage() {
  const { addToast } = useToast();
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: '',
    description: '',
    iconName: 'AlertTriangle',
    defaultPriority: 'MEDIUM',
    sortOrder: 0,
    isActive: true,
  });

  const loadCategories = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/super-admin/categories');
      setCategories(res.data?.data?.categories || []);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load infrastructure categories.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCategories();
  }, [loadCategories]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      name: '',
      description: '',
      iconName: 'AlertTriangle',
      defaultPriority: 'MEDIUM',
      sortOrder: categories.length + 1,
      isActive: true,
    });
    setModalOpen(true);
  };

  const openEdit = (cat) => {
    setEditing(cat);
    setForm({
      name: cat.name,
      description: cat.description || '',
      iconName: cat.iconName || 'AlertTriangle',
      defaultPriority: cat.defaultPriority || 'MEDIUM',
      sortOrder: cat.sortOrder ?? 0,
      isActive: cat.isActive,
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await api.patch(`/super-admin/categories/${editing.id}`, form);
        addToast('Category updated.', { variant: 'success' });
      } else {
        await api.post('/super-admin/categories', form);
        addToast('Category created.', { variant: 'success' });
      }
      setModalOpen(false);
      await loadCategories();
    } catch (err) {
      addToast(getApiErrorMessage(err, 'Failed to save category.'), { variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const columns = [
    { key: 'sortOrder', header: 'Order', render: (row) => row.sortOrder },
    {
      key: 'name',
      header: 'Category Name',
      render: (row) => (
        <div>
          <strong>{row.name}</strong>
          {row.description && <div className="iw-muted" style={{ fontSize: '0.78rem' }}>{row.description}</div>}
        </div>
      ),
    },
    { key: 'defaultPriority', header: 'Default Priority', render: (row) => <PriorityBadge priority={row.defaultPriority} /> },
    { key: 'complaints', header: 'Complaints', render: (row) => row.complaintCount ?? 0 },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <span className={`iw-badge ${row.isActive ? 'iw-badge--resolved' : 'iw-badge--medium'}`}>
          {row.isActive ? 'Active' : 'Inactive'}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (row) => (
        <button type="button" className="iw-btn iw-btn--secondary iw-btn--sm" onClick={() => openEdit(row)}>
          <Edit2 size={14} aria-hidden="true" />
          <span>Edit</span>
        </button>
      ),
    },
  ];

  return (
    <div>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', marginBottom: '1.25rem' }}>
        <div>
          <h1>Infrastructure Categories</h1>
          <p className="iw-muted">Dynamically manage civic reporting categories and display order.</p>
        </div>
        <button type="button" className="iw-btn iw-btn--primary" onClick={openCreate}>
          <Plus size={17} aria-hidden="true" />
          <span>Add Category</span>
        </button>
      </div>

      {error && (
        <div style={{ marginBottom: '1rem' }}>
          <ErrorBanner message={error} onRetry={loadCategories} />
        </div>
      )}

      <DataTable
        caption="Infrastructure complaint categories"
        columns={columns}
        rows={categories}
        loading={loading}
      />

      <ModalDialog
        open={modalOpen}
        onClose={() => !saving && setModalOpen(false)}
        title={editing ? 'Edit Category' : 'Add Infrastructure Category'}
        footer={
          <>
            <button type="button" className="iw-btn iw-btn--secondary" onClick={() => setModalOpen(false)} disabled={saving}>
              Cancel
            </button>
            <button type="submit" form="cat-form" className="iw-btn iw-btn--primary" disabled={saving}>
              {saving ? 'Saving...' : 'Save Category'}
            </button>
          </>
        }
      >
        <form id="cat-form" className="iw-form" onSubmit={handleSave}>
          <div className="iw-field">
            <label htmlFor="cat-name" className="iw-label">Category Name</label>
            <input
              id="cat-name"
              type="text"
              className="iw-input"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              required
            />
          </div>
          <div className="iw-field">
            <label htmlFor="cat-desc" className="iw-label">Description</label>
            <textarea
              id="cat-desc"
              className="iw-textarea"
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
            />
          </div>
          <div className="iw-field-grid">
            <div className="iw-field">
              <label htmlFor="cat-pri" className="iw-label">Default Priority</label>
              <select
                id="cat-pri"
                className="iw-select"
                value={form.defaultPriority}
                onChange={(e) => setForm((f) => ({ ...f, defaultPriority: e.target.value }))}
              >
                <option value="LOW">Low</option>
                <option value="MEDIUM">Medium</option>
                <option value="HIGH">High</option>
                <option value="CRITICAL">Critical</option>
              </select>
            </div>
            <div className="iw-field">
              <label htmlFor="cat-order" className="iw-label">Sort Order</label>
              <input
                id="cat-order"
                type="number"
                className="iw-input"
                min={0}
                value={form.sortOrder}
                onChange={(e) => setForm((f) => ({ ...f, sortOrder: Number(e.target.value) }))}
              />
            </div>
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={(e) => setForm((f) => ({ ...f, isActive: e.target.checked }))}
            />
            <span>Category is active for new submissions</span>
          </label>
        </form>
      </ModalDialog>
    </div>
  );
}

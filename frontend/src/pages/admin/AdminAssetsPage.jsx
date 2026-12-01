import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Plus, QrCode, Wrench } from 'lucide-react';
import { api, getApiErrorMessage } from '../../services/api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { ModalDialog } from '../../components/ModalDialog.jsx';
import { ErrorBanner, LoadingSkeleton } from '../../components/FeedbackStates.jsx';
import { formatDate } from '../../components/StatusBadge.jsx';

const ASSET_CATEGORIES = [
  'ROAD',
  'STREETLIGHT',
  'DRAINAGE',
  'TRAFFIC_SIGNAL',
  'PUBLIC_PARK',
  'WATER_PIPELINE',
  'PUBLIC_BUILDING',
  'FOOTPATH',
  'SANITATION_FACILITY',
];

export function AdminAssetsPage() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const canCreate = ['ADMIN', 'SUPER_ADMIN', 'DEPARTMENT_MANAGER'].includes(user?.role);

  const [categoryFilter, setCategoryFilter] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [qrModal, setQrModal] = useState(null);
  const [inspectTarget, setInspectTarget] = useState(null);
  const [inspectForm, setInspectForm] = useState({ condition: 'FAIR', findings: '', recommendedAction: '' });
  const [form, setForm] = useState({
    name: '',
    category: 'ROAD',
    address: '',
    latitude: '28.6139',
    longitude: '77.2090',
    condition: 'GOOD',
    departmentId: '',
  });
  const [saving, setSaving] = useState(false);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['assets', categoryFilter],
    queryFn: async () => {
      const [assetsRes, deptRes] = await Promise.all([
        api.get('/assets', { params: categoryFilter ? { category: categoryFilter } : {} }),
        api.get('/departments'),
      ]);
      return {
        assets: assetsRes.data?.data?.assets || [],
        departments: deptRes.data?.data?.departments || [],
      };
    },
  });

  const handleCreateAsset = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/assets', {
        ...form,
        latitude: Number(form.latitude),
        longitude: Number(form.longitude),
        departmentId: form.departmentId || null,
      });
      addToast('Infrastructure asset registered.', { variant: 'success' });
      setCreateOpen(false);
      setForm({ name: '', category: 'ROAD', address: '', latitude: '28.6139', longitude: '77.2090', condition: 'GOOD', departmentId: '' });
      refetch();
    } catch (err) {
      addToast(getApiErrorMessage(err), { variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleShowQr = async (assetId) => {
    try {
      const res = await api.get(`/assets/${assetId}/qr`);
      setQrModal(res.data?.data || null);
    } catch (err) {
      addToast(getApiErrorMessage(err), { variant: 'error' });
    }
  };

  const handleInspectSubmit = async (e) => {
    e.preventDefault();
    if (!inspectTarget) return;
    setSaving(true);
    try {
      await api.post(`/assets/${inspectTarget.id}/inspections`, inspectForm);
      addToast('Asset inspection logged and condition updated.', { variant: 'success' });
      setInspectTarget(null);
      setInspectForm({ condition: 'FAIR', findings: '', recommendedAction: '' });
      refetch();
    } catch (err) {
      addToast(getApiErrorMessage(err), { variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', marginBottom: '1.25rem' }}>
        <div>
          <h1>Infrastructure Asset Registry</h1>
          <p className="iw-muted">Manage civic assets, inspection logs, maintenance schedules, and scannable QR tags.</p>
        </div>
        <div style={{ display: 'flex', gap: '0.625rem', flexWrap: 'wrap' }}>
          <select className="iw-select" style={{ maxWidth: '210px' }} value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} aria-label="Filter assets by category">
            <option value="">All Asset Categories</option>
            {ASSET_CATEGORIES.map((c) => <option key={c} value={c}>{c.replace(/_/g, ' ')}</option>)}
          </select>
          {canCreate && (
            <button type="button" className="iw-btn iw-btn--primary iw-btn--sm" onClick={() => setCreateOpen(true)}>
              <Plus size={15} aria-hidden="true" />
              <span>Register Asset</span>
            </button>
          )}
        </div>
      </div>

      {error && <ErrorBanner message={getApiErrorMessage(error)} onRetry={refetch} />}
      {isLoading ? (
        <LoadingSkeleton rows={4} height={64} />
      ) : (
        <div className="iw-table-region">
          <table className="iw-table iw-table--responsive">
            <thead>
              <tr>
                <th scope="col">Code</th>
                <th scope="col">Asset Name</th>
                <th scope="col">Category</th>
                <th scope="col">Condition</th>
                <th scope="col">Department</th>
                <th scope="col">Complaints</th>
                <th scope="col">Next Maint.</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {(data?.assets || []).map((a) => (
                <tr key={a.id}>
                  <td data-label="Code" className="iw-mono">{a.assetCode}</td>
                  <td data-label="Name"><strong>{a.name}</strong><div className="iw-muted" style={{ fontSize: '0.76rem' }}>{a.address}</div></td>
                  <td data-label="Category">{a.category.replace(/_/g, ' ')}</td>
                  <td data-label="Condition">
                    <span className={a.condition === 'CRITICAL' ? 'iw-badge iw-badge--critical' : a.condition === 'POOR' ? 'iw-badge iw-badge--high' : 'iw-badge iw-badge--resolved'}>
                      {a.condition}
                    </span>
                  </td>
                  <td data-label="Department">{a.department?.name || 'Unassigned'}</td>
                  <td data-label="Complaints" className="iw-mono">{a._count?.complaints ?? 0}</td>
                  <td data-label="Next Maint.">{formatDate(a.nextMaintenanceAt)}</td>
                  <td data-label="Actions">
                    <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                      <button type="button" className="iw-btn iw-btn--secondary iw-btn--sm" onClick={() => handleShowQr(a.id)}>
                        <QrCode size={14} aria-hidden="true" />
                        <span>QR</span>
                      </button>
                      <button type="button" className="iw-btn iw-btn--secondary iw-btn--sm" onClick={() => setInspectTarget(a)}>
                        <Wrench size={14} aria-hidden="true" />
                        <span>Inspect</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ModalDialog open={createOpen} onClose={() => setCreateOpen(false)} title="Register Municipal Asset">
        <form className="iw-form" onSubmit={handleCreateAsset}>
          <div className="iw-field">
            <label htmlFor="ast-name" className="iw-label">Asset Name</label>
            <input id="ast-name" type="text" className="iw-input" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} required />
          </div>
          <div className="iw-field-grid">
            <div className="iw-field">
              <label htmlFor="ast-cat" className="iw-label">Category</label>
              <select id="ast-cat" className="iw-select" value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}>
                {ASSET_CATEGORIES.map((c) => <option key={c} value={c}>{c.replace(/_/g, ' ')}</option>)}
              </select>
            </div>
            <div className="iw-field">
              <label htmlFor="ast-cond" className="iw-label">Condition</label>
              <select id="ast-cond" className="iw-select" value={form.condition} onChange={(e) => setForm((f) => ({ ...f, condition: e.target.value }))}>
                <option value="GOOD">Good</option>
                <option value="FAIR">Fair</option>
                <option value="POOR">Poor</option>
                <option value="CRITICAL">Critical</option>
              </select>
            </div>
          </div>
          <div className="iw-field">
            <label htmlFor="ast-dept" className="iw-label">Department</label>
            <select id="ast-dept" className="iw-select" value={form.departmentId} onChange={(e) => setForm((f) => ({ ...f, departmentId: e.target.value }))}>
              <option value="">Unassigned</option>
              {(data?.departments || []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </div>
          <div className="iw-field">
            <label htmlFor="ast-addr" className="iw-label">Address / Corridor</label>
            <input id="ast-addr" type="text" className="iw-input" value={form.address} onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))} required />
          </div>
          <div className="iw-field-grid">
            <div className="iw-field">
              <label htmlFor="ast-lat" className="iw-label">Latitude</label>
              <input id="ast-lat" type="number" step="any" className="iw-input iw-mono" value={form.latitude} onChange={(e) => setForm((f) => ({ ...f, latitude: e.target.value }))} required />
            </div>
            <div className="iw-field">
              <label htmlFor="ast-lng" className="iw-label">Longitude</label>
              <input id="ast-lng" type="number" step="any" className="iw-input iw-mono" value={form.longitude} onChange={(e) => setForm((f) => ({ ...f, longitude: e.target.value }))} required />
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
            <button type="button" className="iw-btn iw-btn--secondary" onClick={() => setCreateOpen(false)}>Cancel</button>
            <button type="submit" className="iw-btn iw-btn--primary" disabled={saving}>{saving ? 'Saving...' : 'Create Asset'}</button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog open={Boolean(qrModal)} onClose={() => setQrModal(null)} title={`Asset QR Tag: ${qrModal?.assetCode || ''}`}>
        {qrModal && (
          <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.875rem' }}>
            <img src={qrModal.qrDataUrl} alt={`QR Code for ${qrModal.assetCode}`} style={{ width: '220px', height: '220px', border: '1px solid var(--color-border)' }} />
            <p className="iw-muted" style={{ fontSize: '0.84rem' }}>
              Citizens scanning this QR code open the public reporting page pre-linked to <strong>{qrModal.assetCode}</strong>.
            </p>
            <a href={qrModal.publicUrl} target="_blank" rel="noreferrer" className="iw-mono" style={{ fontSize: '0.78rem', wordBreak: 'break-all' }}>
              {qrModal.publicUrl}
            </a>
          </div>
        )}
      </ModalDialog>

      <ModalDialog open={Boolean(inspectTarget)} onClose={() => setInspectTarget(null)} title={`Log Inspection: ${inspectTarget?.assetCode || ''}`}>
        <form className="iw-form" onSubmit={handleInspectSubmit}>
          <div className="iw-field">
            <label htmlFor="ins-cond" className="iw-label">Observed Condition</label>
            <select id="ins-cond" className="iw-select" value={inspectForm.condition} onChange={(e) => setInspectForm((f) => ({ ...f, condition: e.target.value }))}>
              <option value="GOOD">Good</option>
              <option value="FAIR">Fair</option>
              <option value="POOR">Poor</option>
              <option value="CRITICAL">Critical</option>
            </select>
          </div>
          <div className="iw-field">
            <label htmlFor="ins-find" className="iw-label">Inspection Findings</label>
            <textarea id="ins-find" className="iw-textarea" minLength={5} value={inspectForm.findings} onChange={(e) => setInspectForm((f) => ({ ...f, findings: e.target.value }))} required />
          </div>
          <div className="iw-field">
            <label htmlFor="ins-rec" className="iw-label">Recommended Action</label>
            <input id="ins-rec" type="text" className="iw-input" value={inspectForm.recommendedAction} onChange={(e) => setInspectForm((f) => ({ ...f, recommendedAction: e.target.value }))} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
            <button type="button" className="iw-btn iw-btn--secondary" onClick={() => setInspectTarget(null)}>Cancel</button>
            <button type="submit" className="iw-btn iw-btn--primary" disabled={saving}>{saving ? 'Saving...' : 'Record Inspection'}</button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}

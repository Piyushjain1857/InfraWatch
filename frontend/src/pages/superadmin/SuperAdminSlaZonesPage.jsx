import { useCallback, useEffect, useState } from 'react';
import { Play, Plus, ShieldAlert, MapPinned } from 'lucide-react';
import { api, getApiErrorMessage } from '../../services/api.js';
import { useToast } from '../../context/ToastContext.jsx';
import { DataTable } from '../../components/DataTable.jsx';
import { ErrorBanner, LoadingSkeleton } from '../../components/FeedbackStates.jsx';

export function SuperAdminSlaZonesPage() {
  const { addToast } = useToast();
  const [policies, setPolicies] = useState([]);
  const [zones, setZones] = useState([]);
  const [wards, setWards] = useState([]);
  const [categories, setCategories] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const [slaForm, setSlaForm] = useState({
    name: '',
    priority: 'HIGH',
    categoryId: '',
    departmentId: '',
    responseTargetMinutes: 120,
    resolutionTargetMinutes: 1440,
    escalationThresholdPct: 80,
    isActive: true,
  });

  const [zoneForm, setZoneForm] = useState({
    name: '',
    code: '',
    city: '',
    state: '',
    centerLat: 19.076,
    centerLng: 72.8777,
    departmentId: '',
    description: '',
  });

  const [wardForm, setWardForm] = useState({
    name: '',
    code: '',
    wardNumber: '',
    zoneId: '',
    city: '',
    state: '',
    centerLat: 19.076,
    centerLng: 72.8777,
    radiusMeters: 1500,
    population: '',
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [slaRes, zoneRes, catRes, deptRes] = await Promise.all([
        api.get('/super-admin/sla-policies'),
        api.get('/zones'),
        api.get('/categories'),
        api.get('/departments'),
      ]);
      setPolicies(slaRes.data?.data?.policies || []);
      setZones(zoneRes.data?.data?.zones || []);
      setWards(zoneRes.data?.data?.wards || []);
      setCategories(catRes.data?.data?.categories || []);
      setDepartments(deptRes.data?.data?.departments || []);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load SLA and geographic zone data.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleSaveSla = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/super-admin/sla-policies', {
        ...slaForm,
        categoryId: slaForm.categoryId || null,
        departmentId: slaForm.departmentId || null,
      });
      addToast('SLA policy saved and active for new complaints.', { variant: 'success' });
      setSlaForm((f) => ({ ...f, name: '' }));
      await loadAll();
    } catch (err) {
      addToast(getApiErrorMessage(err, 'Failed to save SLA policy.'), { variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleRunSlaCheck = async () => {
    setSaving(true);
    try {
      const res = await api.post('/admin/sla/evaluate');
      const d = res.data?.data || {};
      addToast(
        `SLA check executed: ${d.checkedCount ?? 0} evaluated, ${d.escalationsCreated ?? 0} escalations triggered.`,
        { variant: 'success' }
      );
    } catch (err) {
      addToast(getApiErrorMessage(err, 'Failed to trigger SLA evaluation.'), { variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleCreateZone = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/super-admin/zones', {
        ...zoneForm,
        departmentId: zoneForm.departmentId || null,
        description: zoneForm.description || null,
      });
      addToast('Geographic zone created.', { variant: 'success' });
      setZoneForm((f) => ({ ...f, name: '', code: '', description: '' }));
      await loadAll();
    } catch (err) {
      addToast(getApiErrorMessage(err, 'Failed to create geographic zone.'), { variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleCreateWard = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/super-admin/wards', {
        ...wardForm,
        zoneId: wardForm.zoneId || null,
        wardNumber: wardForm.wardNumber ? Number(wardForm.wardNumber) : null,
        population: wardForm.population ? Number(wardForm.population) : null,
      });
      addToast('Municipal ward registered.', { variant: 'success' });
      setWardForm((f) => ({ ...f, name: '', code: '', wardNumber: '', population: '' }));
      await loadAll();
    } catch (err) {
      addToast(getApiErrorMessage(err, 'Failed to create ward.'), { variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingSkeleton rows={5} height={80} />;
  if (error) return <ErrorBanner message={error} onRetry={loadAll} />;

  const policyCols = [
    { key: 'name', header: 'Policy Name', render: (row) => <strong>{row.name}</strong> },
    {
      key: 'priority',
      header: 'Priority',
      render: (row) => <span className={`iw-badge iw-badge--${row.priority.toLowerCase()}`}>{row.priority}</span>,
    },
    { key: 'scope', header: 'Category / Dept', render: (row) => row.category?.name || row.department?.name || 'City-Wide Default' },
    { key: 'response', header: 'Response SLA', render: (row) => `${row.responseTargetMinutes} min` },
    {
      key: 'resolution',
      header: 'Resolution SLA',
      render: (row) => `${Math.round((row.resolutionTargetMinutes / 60) * 10) / 10} hrs`,
    },
    { key: 'escalation', header: 'Alert Threshold', render: (row) => `${row.escalationThresholdPct}%` },
  ];

  const zoneCols = [
    { key: 'code', header: 'Code', render: (row) => <span className="iw-mono">{row.code}</span> },
    { key: 'name', header: 'Zone Name', render: (row) => <strong>{row.name}</strong> },
    { key: 'city', header: 'City / State', render: (row) => `${row.city}, ${row.state}` },
    { key: 'dept', header: 'Lead Department', render: (row) => row.department?.name || '—' },
    {
      key: 'counts',
      header: 'Usage',
      render: (row) => `${row._count?.wards ?? 0} wards · ${row._count?.complaints ?? 0} complaints`,
    },
  ];

  const wardCols = [
    { key: 'code', header: 'Code', render: (row) => <span className="iw-mono">{row.code}</span> },
    { key: 'name', header: 'Ward', render: (row) => <strong>{row.wardNumber ? `Ward ${row.wardNumber} — ${row.name}` : row.name}</strong> },
    { key: 'zone', header: 'Zone', render: (row) => row.zone?.name || '—' },
    { key: 'coords', header: 'Center & Radius', render: (row) => `${row.centerLat.toFixed(4)}, ${row.centerLng.toFixed(4)} (${row.radiusMeters}m)` },
    {
      key: 'counts',
      header: 'Activity',
      render: (row) => `${row._count?.complaints ?? 0} complaints · ${row._count?.assets ?? 0} assets`,
    },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}>
        <div>
          <h1>SLA Policies, Geographic Zones &amp; Wards</h1>
          <p className="iw-muted">
            Configure demo resolution SLA targets and spatial administrative boundaries used for PostGIS matching.
          </p>
        </div>
        <button type="button" className="iw-btn iw-btn--secondary" onClick={handleRunSlaCheck} disabled={saving}>
          <Play size={16} aria-hidden="true" />
          <span>Run SLA Check Now</span>
        </button>
      </div>

      <section className="iw-grid-2">
        <div className="iw-card">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem' }}>
            <ShieldAlert size={18} aria-hidden="true" />
            <h2 style={{ fontSize: '1.05rem', margin: 0 }}>Upsert SLA Policy</h2>
          </div>
          <p className="iw-hint" style={{ marginBottom: '0.75rem' }}>
            Policies targeting the same Priority + Category overwrite cleanly. These are configurable operational targets.
          </p>
          <form className="iw-form" onSubmit={handleSaveSla}>
            <div className="iw-field">
              <label htmlFor="sla-name" className="iw-label">Policy Name</label>
              <input
                id="sla-name"
                type="text"
                className="iw-input"
                placeholder="e.g. Critical Electrical Emergency"
                value={slaForm.name}
                onChange={(e) => setSlaForm((f) => ({ ...f, name: e.target.value }))}
                required
              />
            </div>
            <div className="iw-field-grid">
              <div className="iw-field">
                <label htmlFor="sla-priority" className="iw-label">Priority</label>
                <select
                  id="sla-priority"
                  className="iw-select"
                  value={slaForm.priority}
                  onChange={(e) => setSlaForm((f) => ({ ...f, priority: e.target.value }))}
                >
                  <option value="CRITICAL">CRITICAL</option>
                  <option value="HIGH">HIGH</option>
                  <option value="MEDIUM">MEDIUM</option>
                  <option value="LOW">LOW</option>
                </select>
              </div>
              <div className="iw-field">
                <label htmlFor="sla-category" className="iw-label">Category (optional)</label>
                <select
                  id="sla-category"
                  className="iw-select"
                  value={slaForm.categoryId}
                  onChange={(e) => setSlaForm((f) => ({ ...f, categoryId: e.target.value }))}
                >
                  <option value="">All Categories (Default)</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="iw-field-grid">
              <div className="iw-field">
                <label htmlFor="sla-resp" className="iw-label">Response Target (min)</label>
                <input
                  id="sla-resp"
                  type="number"
                  min={5}
                  max={43200}
                  className="iw-input"
                  value={slaForm.responseTargetMinutes}
                  onChange={(e) => setSlaForm((f) => ({ ...f, responseTargetMinutes: Number(e.target.value) }))}
                  required
                />
              </div>
              <div className="iw-field">
                <label htmlFor="sla-res" className="iw-label">Resolution Target (min)</label>
                <input
                  id="sla-res"
                  type="number"
                  min={15}
                  max={129600}
                  className="iw-input"
                  value={slaForm.resolutionTargetMinutes}
                  onChange={(e) => setSlaForm((f) => ({ ...f, resolutionTargetMinutes: Number(e.target.value) }))}
                  required
                />
              </div>
              <div className="iw-field">
                <label htmlFor="sla-thresh" className="iw-label">Alert %</label>
                <input
                  id="sla-thresh"
                  type="number"
                  min={10}
                  max={99}
                  className="iw-input"
                  value={slaForm.escalationThresholdPct}
                  onChange={(e) => setSlaForm((f) => ({ ...f, escalationThresholdPct: Number(e.target.value) }))}
                  required
                />
              </div>
            </div>
            <button type="submit" className="iw-btn iw-btn--primary" disabled={saving}>
              <Plus size={16} aria-hidden="true" />
              <span>{saving ? 'Saving...' : 'Save SLA Policy'}</span>
            </button>
          </form>
        </div>

        <div>
          <DataTable
            caption="Configured SLA policies"
            columns={policyCols}
            rows={policies}
            loading={false}
          />
        </div>
      </section>

      <section className="iw-grid-2">
        <div className="iw-card">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem' }}>
            <MapPinned size={18} aria-hidden="true" />
            <h2 style={{ fontSize: '1.05rem', margin: 0 }}>Create Geographic Zone</h2>
          </div>
          <form className="iw-form" onSubmit={handleCreateZone}>
            <div className="iw-field-grid">
              <div className="iw-field">
                <label htmlFor="zone-name" className="iw-label">Zone Name</label>
                <input
                  id="zone-name"
                  type="text"
                  className="iw-input"
                  value={zoneForm.name}
                  onChange={(e) => setZoneForm((f) => ({ ...f, name: e.target.value }))}
                  required
                />
              </div>
              <div className="iw-field">
                <label htmlFor="zone-code" className="iw-label">Zone Code</label>
                <input
                  id="zone-code"
                  type="text"
                  className="iw-input"
                  placeholder="ZONE-NORTH"
                  value={zoneForm.code}
                  onChange={(e) => setZoneForm((f) => ({ ...f, code: e.target.value }))}
                  required
                />
              </div>
            </div>
            <div className="iw-field-grid">
              <div className="iw-field">
                <label htmlFor="zone-city" className="iw-label">City</label>
                <input
                  id="zone-city"
                  type="text"
                  className="iw-input"
                  value={zoneForm.city}
                  onChange={(e) => setZoneForm((f) => ({ ...f, city: e.target.value }))}
                  required
                />
              </div>
              <div className="iw-field">
                <label htmlFor="zone-state" className="iw-label">State</label>
                <input
                  id="zone-state"
                  type="text"
                  className="iw-input"
                  value={zoneForm.state}
                  onChange={(e) => setZoneForm((f) => ({ ...f, state: e.target.value }))}
                  required
                />
              </div>
            </div>
            <div className="iw-field-grid">
              <div className="iw-field">
                <label htmlFor="zone-lat" className="iw-label">Center Latitude</label>
                <input
                  id="zone-lat"
                  type="number"
                  step="any"
                  className="iw-input"
                  value={zoneForm.centerLat}
                  onChange={(e) => setZoneForm((f) => ({ ...f, centerLat: e.target.value }))}
                  required
                />
              </div>
              <div className="iw-field">
                <label htmlFor="zone-lng" className="iw-label">Center Longitude</label>
                <input
                  id="zone-lng"
                  type="number"
                  step="any"
                  className="iw-input"
                  value={zoneForm.centerLng}
                  onChange={(e) => setZoneForm((f) => ({ ...f, centerLng: e.target.value }))}
                  required
                />
              </div>
              <div className="iw-field">
                <label htmlFor="zone-dept" className="iw-label">Lead Department</label>
                <select
                  id="zone-dept"
                  className="iw-select"
                  value={zoneForm.departmentId}
                  onChange={(e) => setZoneForm((f) => ({ ...f, departmentId: e.target.value }))}
                >
                  <option value="">Cross-Department</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>{d.name}</option>
                  ))}
                </select>
              </div>
            </div>
            <button type="submit" className="iw-btn iw-btn--primary" disabled={saving}>Create Zone</button>
          </form>
        </div>

        <div className="iw-card">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem' }}>
            <MapPinned size={18} aria-hidden="true" />
            <h2 style={{ fontSize: '1.05rem', margin: 0 }}>Create Municipal Ward</h2>
          </div>
          <form className="iw-form" onSubmit={handleCreateWard}>
            <div className="iw-field-grid">
              <div className="iw-field">
                <label htmlFor="ward-name" className="iw-label">Ward Name</label>
                <input
                  id="ward-name"
                  type="text"
                  className="iw-input"
                  value={wardForm.name}
                  onChange={(e) => setWardForm((f) => ({ ...f, name: e.target.value }))}
                  required
                />
              </div>
              <div className="iw-field">
                <label htmlFor="ward-code" className="iw-label">Ward Code</label>
                <input
                  id="ward-code"
                  type="text"
                  className="iw-input"
                  placeholder="WARD-12"
                  value={wardForm.code}
                  onChange={(e) => setWardForm((f) => ({ ...f, code: e.target.value }))}
                  required
                />
              </div>
              <div className="iw-field">
                <label htmlFor="ward-zone" className="iw-label">Parent Zone</label>
                <select
                  id="ward-zone"
                  className="iw-select"
                  value={wardForm.zoneId}
                  onChange={(e) => setWardForm((f) => ({ ...f, zoneId: e.target.value }))}
                >
                  <option value="">Independent</option>
                  {zones.map((z) => (
                    <option key={z.id} value={z.id}>{z.name} ({z.code})</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="iw-field-grid">
              <div className="iw-field">
                <label htmlFor="ward-city" className="iw-label">City</label>
                <input
                  id="ward-city"
                  type="text"
                  className="iw-input"
                  value={wardForm.city}
                  onChange={(e) => setWardForm((f) => ({ ...f, city: e.target.value }))}
                  required
                />
              </div>
              <div className="iw-field">
                <label htmlFor="ward-state" className="iw-label">State</label>
                <input
                  id="ward-state"
                  type="text"
                  className="iw-input"
                  value={wardForm.state}
                  onChange={(e) => setWardForm((f) => ({ ...f, state: e.target.value }))}
                  required
                />
              </div>
              <div className="iw-field">
                <label htmlFor="ward-radius" className="iw-label">Radius (m)</label>
                <input
                  id="ward-radius"
                  type="number"
                  min={100}
                  max={20000}
                  className="iw-input"
                  value={wardForm.radiusMeters}
                  onChange={(e) => setWardForm((f) => ({ ...f, radiusMeters: e.target.value }))}
                  required
                />
              </div>
            </div>
            <div className="iw-field-grid">
              <div className="iw-field">
                <label htmlFor="ward-lat" className="iw-label">Center Latitude</label>
                <input
                  id="ward-lat"
                  type="number"
                  step="any"
                  className="iw-input"
                  value={wardForm.centerLat}
                  onChange={(e) => setWardForm((f) => ({ ...f, centerLat: e.target.value }))}
                  required
                />
              </div>
              <div className="iw-field">
                <label htmlFor="ward-lng" className="iw-label">Center Longitude</label>
                <input
                  id="ward-lng"
                  type="number"
                  step="any"
                  className="iw-input"
                  value={wardForm.centerLng}
                  onChange={(e) => setWardForm((f) => ({ ...f, centerLng: e.target.value }))}
                  required
                />
              </div>
            </div>
            <button type="submit" className="iw-btn iw-btn--primary" disabled={saving}>Create Ward</button>
          </form>
        </div>
      </section>

      <div className="iw-grid-2">
        <DataTable caption="Geographic zones" columns={zoneCols} rows={zones} loading={false} />
        <DataTable caption="Municipal wards" columns={wardCols} rows={wards} loading={false} />
      </div>
    </div>
  );
}

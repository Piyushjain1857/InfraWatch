import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, getApiErrorMessage } from '../../services/api.js';
import { LeafletMap } from '../../components/LeafletMap.jsx';
import { ErrorBanner, LoadingSkeleton } from '../../components/FeedbackStates.jsx';

export function AdminMapPage() {
  const navigate = useNavigate();
  const [mapData, setMapData] = useState({ complaints: [], hotspots: [], assets: [], wards: [] });
  const [categories, setCategories] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [status, setStatus] = useState('');
  const [priority, setPriority] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [showHeatmap, setShowHeatmap] = useState(true);
  const [showAssets, setShowAssets] = useState(true);
  const [showWards, setShowWards] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([api.get('/categories'), api.get('/departments')])
      .then(([cRes, dRes]) => {
        setCategories(cRes.data?.data?.categories || []);
        setDepartments(dRes.data?.data?.departments || []);
      })
      .catch(() => {});
  }, []);

  const loadMap = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/admin/complaints/map', {
        params: {
          ...(status ? { status } : {}),
          ...(priority ? { priority } : {}),
          ...(categoryId ? { categoryId } : {}),
          ...(departmentId ? { departmentId } : {}),
        },
      });
      setMapData(res.data?.data || { complaints: [], hotspots: [], assets: [], wards: [] });
    } catch (err) {
      setError(getApiErrorMessage(err, 'Unable to load GIS intelligence map.'));
    } finally {
      setLoading(false);
    }
  }, [status, priority, categoryId, departmentId]);

  useEffect(() => {
    loadMap();
  }, [loadMap]);

  return (
    <div>
      <div style={{ marginBottom: '1rem' }}>
        <h1>GIS Infrastructure Intelligence Map</h1>
        <p className="iw-muted">
          PostGIS spatial layers: clustered complaints, hotspot heatmap, ward zones, and municipal asset pins.
        </p>
      </div>

      <div className="iw-filter-bar">
        <div className="iw-field">
          <label htmlFor="adm-map-status" className="iw-label">Status</label>
          <select id="adm-map-status" className="iw-select" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All Statuses</option>
            <option value="PENDING">Pending</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="RESOLVED">Resolved</option>
          </select>
        </div>
        <div className="iw-field">
          <label htmlFor="adm-map-priority" className="iw-label">Priority</label>
          <select id="adm-map-priority" className="iw-select" value={priority} onChange={(e) => setPriority(e.target.value)}>
            <option value="">All Priorities</option>
            <option value="CRITICAL">Critical</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
          </select>
        </div>
        <div className="iw-field">
          <label htmlFor="adm-map-cat" className="iw-label">Category</label>
          <select id="adm-map-cat" className="iw-select" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            <option value="">All Categories</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        <div className="iw-field">
          <label htmlFor="adm-map-dept" className="iw-label">Department</label>
          <select id="adm-map-dept" className="iw-select" value={departmentId} onChange={(e) => setDepartmentId(e.target.value)}>
            <option value="">All Departments</option>
            {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </div>
      </div>

      <div className="iw-card" style={{ marginBottom: '1rem', padding: '0.75rem 1rem', display: 'flex', flexWrap: 'wrap', gap: '1.25rem' }}>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.86rem', fontWeight: 600 }}>
          <input type="checkbox" checked={showHeatmap} onChange={(e) => setShowHeatmap(e.target.checked)} />
          <span>Complaint Heatmap</span>
        </label>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.86rem', fontWeight: 600 }}>
          <input type="checkbox" checked={showAssets} onChange={(e) => setShowAssets(e.target.checked)} />
          <span>Asset Registry Layer ({mapData.assets?.length || 0})</span>
        </label>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.86rem', fontWeight: 600 }}>
          <input type="checkbox" checked={showWards} onChange={(e) => setShowWards(e.target.checked)} />
          <span>Ward Zones ({mapData.wards?.length || 0})</span>
        </label>
      </div>

      {error && <ErrorBanner message={error} onRetry={loadMap} />}
      {loading ? (
        <LoadingSkeleton rows={1} height={580} />
      ) : (
        <div className="iw-card" style={{ padding: '0.75rem' }}>
          <LeafletMap
            mode="cluster"
            markers={mapData.complaints || []}
            hotspots={mapData.hotspots || []}
            assets={mapData.assets || []}
            wards={mapData.wards || []}
            showHeatmap={showHeatmap}
            showAssets={showAssets}
            showWards={showWards}
            heightClass="iw-map-box iw-map-box--tall"
            onSelectComplaint={(item) => navigate(`/admin/complaints/${item.id}`)}
            ariaLabel="Administrative GIS infrastructure intelligence map"
          />
        </div>
      )}
    </div>
  );
}

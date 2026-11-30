import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, getApiErrorMessage } from '../../services/api.js';
import { LeafletMap } from '../../components/LeafletMap.jsx';
import { ErrorBanner, LoadingSkeleton } from '../../components/FeedbackStates.jsx';

export function AdminMapPage() {
  const navigate = useNavigate();
  const [markers, setMarkers] = useState([]);
  const [categories, setCategories] = useState([]);
  const [status, setStatus] = useState('');
  const [priority, setPriority] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/categories').then((r) => setCategories(r.data?.data?.categories || [])).catch(() => {});
  }, []);

  const loadMarkers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/admin/complaints/map', {
        params: {
          ...(status ? { status } : {}),
          ...(priority ? { priority } : {}),
          ...(categoryId ? { categoryId } : {}),
        },
      });
      setMarkers(res.data?.data?.complaints || []);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Unable to load infrastructure map markers.'));
    } finally {
      setLoading(false);
    }
  }, [status, priority, categoryId]);

  useEffect(() => {
    loadMarkers();
  }, [loadMarkers]);

  return (
    <div>
      <div style={{ marginBottom: '1.25rem' }}>
        <h1>Infrastructure Operations Map</h1>
        <p className="iw-muted">
          Geospatial complaint clustering with status color-coding and critical-issue rings.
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
          <label htmlFor="adm-map-pri" className="iw-label">Priority</label>
          <select id="adm-map-pri" className="iw-select" value={priority} onChange={(e) => setPriority(e.target.value)}>
            <option value="">All Priorities</option>
            <option value="LOW">Low</option>
            <option value="MEDIUM">Medium</option>
            <option value="HIGH">High</option>
            <option value="CRITICAL">Critical</option>
          </select>
        </div>
        <div className="iw-field">
          <label htmlFor="adm-map-cat" className="iw-label">Category</label>
          <select id="adm-map-cat" className="iw-select" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={loadMarkers} />}

      {loading ? (
        <LoadingSkeleton rows={1} height={540} />
      ) : (
        <div className="iw-card" style={{ padding: '0.75rem' }}>
          <LeafletMap
            mode="cluster"
            markers={markers}
            heightClass="iw-map-box iw-map-box--tall"
            onSelectComplaint={(item) => navigate(`/admin/complaints/${item.id}`)}
            ariaLabel="Administrative infrastructure complaint map"
          />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', paddingTop: '0.75rem', fontSize: '0.8125rem', color: 'var(--color-text-secondary)' }}>
            <span><strong>Plotted Issues:</strong> {markers.length}</span>
            <span>Amber = Pending</span>
            <span>Blue = In Progress</span>
            <span>Green = Resolved</span>
            <span>Red Ring = Unresolved Critical Priority</span>
          </div>
        </div>
      )}
    </div>
  );
}

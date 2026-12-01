import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, getApiErrorMessage } from '../../services/api.js';
import { LeafletMap } from '../../components/LeafletMap.jsx';
import { ErrorBanner, LoadingSkeleton } from '../../components/FeedbackStates.jsx';

export function PublicMapPage() {
  const navigate = useNavigate();
  const [markers, setMarkers] = useState([]);
  const [hotspots, setHotspots] = useState([]);
  const [categories, setCategories] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [showHeatmap, setShowHeatmap] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [mapRes, catRes] = await Promise.all([
        api.get('/public/map', {
          params: {
            ...(statusFilter ? { status: statusFilter } : {}),
            ...(categoryFilter ? { categoryId: categoryFilter } : {}),
          },
        }),
        api.get('/categories'),
      ]);
      setMarkers(mapRes.data?.data?.markers || []);
      setHotspots(mapRes.data?.data?.hotspots || []);
      setCategories(catRes.data?.data?.categories || []);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load public infrastructure map.'));
    } finally {
      setLoading(false);
    }
  }, [statusFilter, categoryFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  return (
    <div className="iw-container" style={{ paddingBlock: '2.5rem' }}>
      <div style={{ marginBottom: '1.25rem' }}>
        <h1>Public Infrastructure Issue Map</h1>
        <p className="iw-muted">
          Privacy-safe public view: marker coordinates are generalized (~110m grid) and personal citizen details are excluded.
        </p>
      </div>

      <div className="iw-filter-bar">
        <div className="iw-field">
          <label htmlFor="pub-map-status" className="iw-label">Status</label>
          <select
            id="pub-map-status"
            className="iw-select"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="">All Statuses</option>
            <option value="PENDING">Pending</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="RESOLVED">Resolved</option>
          </select>
        </div>
        <div className="iw-field">
          <label htmlFor="pub-map-cat" className="iw-label">Category</label>
          <select
            id="pub-map-cat"
            className="iw-select"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
          >
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </div>
        <div className="iw-field" style={{ justifyContent: 'flex-end' }}>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', minHeight: '44px', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={showHeatmap}
              onChange={(e) => setShowHeatmap(e.target.checked)}
            />
            <span style={{ fontWeight: 600, fontSize: '0.875rem' }}>Overlay Hotspot Heatmap</span>
          </label>
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={loadData} />}

      {loading ? (
        <LoadingSkeleton rows={1} height={540} />
      ) : (
        <div className="iw-card" style={{ padding: '0.75rem' }}>
          <LeafletMap
            mode="cluster"
            markers={markers}
            hotspots={hotspots}
            showHeatmap={showHeatmap}
            heightClass="iw-map-box iw-map-box--tall"
            onSelectComplaint={(item) => navigate(`/track?id=${encodeURIComponent(item.trackingId)}`)}
            ariaLabel="Public infrastructure issue map"
          />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', paddingTop: '0.75rem', fontSize: '0.8125rem', color: 'var(--color-text-secondary)' }}>
            <span><strong>Showing:</strong> {markers.length} generalized markers</span>
            <span>Amber = Pending</span>
            <span>Blue = In Progress</span>
            <span>Green = Resolved</span>
            <span>Red Ring = Critical Priority</span>
          </div>
        </div>
      )}
    </div>
  );
}

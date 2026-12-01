import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowRight, Boxes, MapPin } from 'lucide-react';
import { api, getApiErrorMessage } from '../../services/api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { ErrorBanner, LoadingSkeleton } from '../../components/FeedbackStates.jsx';
import { LeafletMap } from '../../components/LeafletMap.jsx';

export function AssetQrReportPage() {
  const { qrToken } = useParams();
  const { user } = useAuth();
  const [asset, setAsset] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    api
      .get(`/public/assets/qr/${encodeURIComponent(qrToken)}`)
      .then((res) => setAsset(res.data?.data?.asset || null))
      .catch((err) => setError(getApiErrorMessage(err, 'Infrastructure asset QR tag not found.')))
      .finally(() => setLoading(false));
  }, [qrToken]);

  return (
    <div className="iw-container" style={{ paddingBlock: '2.5rem', maxWidth: '780px' }}>
      {loading && <LoadingSkeleton rows={4} height={68} />}
      {error && <ErrorBanner message={error} />}
      {asset && (
        <div className="iw-card" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <div className="iw-card-header" style={{ marginBottom: 0 }}>
            <div>
              <div className="iw-mono" style={{ fontWeight: 700, color: 'var(--color-accent)' }}>
                {asset.assetCode}
              </div>
              <h1 style={{ fontSize: '1.5rem', marginTop: '0.25rem' }}>{asset.name}</h1>
            </div>
            <span className="iw-badge iw-badge--medium">
              <Boxes size={14} aria-hidden="true" />
              <span>{asset.category.replace(/_/g, ' ')}</span>
            </span>
          </div>

          <div className="iw-field-grid">
            <div>
              <div className="iw-muted" style={{ fontSize: '0.78rem', fontWeight: 600 }}>Current Condition</div>
              <div><strong>{asset.condition}</strong></div>
            </div>
            <div>
              <div className="iw-muted" style={{ fontSize: '0.78rem', fontWeight: 600 }}>Responsible Department</div>
              <div>{asset.department?.name || 'Municipal Infrastructure'}</div>
            </div>
            <div>
              <div className="iw-muted" style={{ fontSize: '0.78rem', fontWeight: 600 }}>Location</div>
              <div>{asset.address}</div>
            </div>
            <div>
              <div className="iw-muted" style={{ fontSize: '0.78rem', fontWeight: 600 }}>Logged Reports</div>
              <div>{asset._count?.complaints ?? 0} linked issue(s)</div>
            </div>
          </div>

          <LeafletMap
            mode="single"
            latitude={asset.latitude}
            longitude={asset.longitude}
            zoom={16}
            ariaLabel={`Asset location for ${asset.assetCode}`}
          />

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem' }}>
            <Link
              to={
                user?.role === 'CITIZEN'
                  ? `/citizen/report?assetId=${asset.id}&lat=${asset.latitude}&lng=${asset.longitude}&address=${encodeURIComponent(asset.address)}`
                  : '/register'
              }
              className="iw-btn iw-btn--primary"
            >
              <MapPin size={16} aria-hidden="true" />
              <span>{user?.role === 'CITIZEN' ? 'Report Issue on This Asset' : 'Sign Up & Report Issue'}</span>
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
            <Link to="/issues-map" className="iw-btn iw-btn--secondary">
              View Public Issue Map
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

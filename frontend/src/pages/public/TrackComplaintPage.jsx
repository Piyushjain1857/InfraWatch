import { useEffect, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { Lock, Search } from 'lucide-react';
import { api, getApiErrorMessage } from '../../services/api.js';
import { ErrorBanner, LoadingSkeleton } from '../../components/FeedbackStates.jsx';
import { formatDateTime, LifecycleBadge, PriorityBadge, StatusBadge } from '../../components/StatusBadge.jsx';

export function TrackComplaintPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialId = searchParams.get('id') || '';
  const [trackingInput, setTrackingInput] = useState(initialId);
  const [complaint, setComplaint] = useState(null);
  const [privacyNotice, setPrivacyNotice] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const lookupTrackingId = async (rawId) => {
    const clean = String(rawId || '').trim().toUpperCase();
    if (!clean) return;
    setLoading(true);
    setError('');
    setComplaint(null);
    try {
      const res = await api.get(`/public/track/${encodeURIComponent(clean)}`);
      setComplaint(res.data?.data?.complaint || null);
      setPrivacyNotice(res.data?.data?.privacyNotice || '');
    } catch (err) {
      setError(getApiErrorMessage(err, 'Unable to find that complaint tracking ID.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialId) {
      lookupTrackingId(initialId);
    }
  }, [initialId]);

  const handleSubmit = (e) => {
    e.preventDefault();
    const clean = trackingInput.trim().toUpperCase();
    if (!clean) return;
    setSearchParams({ id: clean });
    lookupTrackingId(clean);
  };

  return (
    <div className="iw-container" style={{ paddingBlock: '2.5rem', maxWidth: '860px' }}>
      <div style={{ marginBottom: '1.75rem' }}>
        <h1>Track Your Complaint</h1>
        <p className="iw-muted">
          Enter your InfraWatch tracking ID (for example <span className="iw-mono">INF-2026-000001</span>) to view anonymized progress and public updates.
        </p>
      </div>

      <search>
        <form onSubmit={handleSubmit} className="iw-card" style={{ marginBottom: '1.5rem' }}>
          <div className="iw-field">
            <label htmlFor="tracking-id-input" className="iw-label">
              Complaint Tracking ID
            </label>
            <span id="tracking-id-hint" className="iw-hint">
              Format: INF-YYYY-NNNNNN (or INF-DEMO-NNNNNN for demo tickets)
            </span>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem' }}>
              <input
                id="tracking-id-input"
                name="trackingId"
                type="search"
                className="iw-input"
                value={trackingInput}
                onChange={(e) => setTrackingInput(e.target.value)}
                placeholder="INF-2026-000001"
                aria-describedby="tracking-id-hint"
                autoCorrect="off"
                autoCapitalize="characters"
                spellCheck={false}
                required
                style={{ flex: '1 1 260px' }}
              />
              <button type="submit" className="iw-btn iw-btn--primary" disabled={loading}>
                <Search size={17} aria-hidden="true" />
                <span>{loading ? 'Searching...' : 'Track Status'}</span>
              </button>
            </div>
          </div>
        </form>
      </search>

      {error && <ErrorBanner message={error} />}
      {loading && <LoadingSkeleton rows={4} height={54} />}

      {complaint && (
        <section className="iw-card" aria-label="Tracking result">
          <div className="iw-card-header">
            <div>
              <div className="iw-mono" style={{ fontWeight: 700, color: 'var(--color-primary)' }}>
                {complaint.trackingId}
              </div>
              <h2 style={{ fontSize: '1.25rem', marginTop: '0.25rem' }}>{complaint.title}</h2>
            </div>
            <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
              <StatusBadge status={complaint.status} />
              {complaint.lifecycleStatus && <LifecycleBadge lifecycleStatus={complaint.lifecycleStatus} />}
              <PriorityBadge priority={complaint.priority} />
            </div>
          </div>

          {privacyNotice && (
            <div className="iw-alert iw-alert--info" style={{ marginBottom: '1rem', alignItems: 'center' }}>
              <Lock size={16} aria-hidden="true" />
              <span>
                {privacyNotice} <Link to="/login" style={{ fontWeight: 600 }}>Sign in</Link> for full authorized records.
              </span>
            </div>
          )}

          <div className="iw-field-grid" style={{ marginBottom: '1.5rem' }}>
            <div>
              <div className="iw-muted" style={{ fontSize: '0.78rem', fontWeight: 600 }}>Category</div>
              <div>{complaint.category?.name}</div>
            </div>
            <div>
              <div className="iw-muted" style={{ fontSize: '0.78rem', fontWeight: 600 }}>Assigned Department</div>
              <div>{complaint.department?.name || 'Pending Assignment'}</div>
            </div>
            <div>
              <div className="iw-muted" style={{ fontSize: '0.78rem', fontWeight: 600 }}>Location Area</div>
              <div>{complaint.locality}, {complaint.city}, {complaint.state}</div>
            </div>
            <div>
              <div className="iw-muted" style={{ fontSize: '0.78rem', fontWeight: 600 }}>Submitted At</div>
              <div>{formatDateTime(complaint.createdAt)}</div>
            </div>
            {complaint.resolvedAt && (
              <div>
                <div className="iw-muted" style={{ fontSize: '0.78rem', fontWeight: 600 }}>Resolved At</div>
                <div>{formatDateTime(complaint.resolvedAt)}</div>
              </div>
            )}
          </div>

          <h3 style={{ marginBottom: '0.75rem' }}>Status Timeline</h3>
          <ol style={{ listStyle: 'none', padding: 0, display: 'flex', flexDirection: 'column', gap: '0.75rem', marginBottom: '1.5rem' }}>
            {complaint.statusHistory?.map((entry) => (
              <li
                key={entry.id}
                style={{ borderInlineStart: '3px solid var(--color-accent)', paddingInlineStart: '0.875rem' }}
              >
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
                  {entry.toLifecycleStatus ? (
                    <LifecycleBadge lifecycleStatus={entry.toLifecycleStatus} />
                  ) : (
                    <StatusBadge status={entry.toStatus} />
                  )}
                  <span className="iw-muted" style={{ fontSize: '0.8rem' }}>
                    {formatDateTime(entry.createdAt)}
                  </span>
                </div>
                {entry.note && <p style={{ fontSize: '0.875rem', marginTop: '0.25rem' }}>{entry.note}</p>}
              </li>
            ))}
          </ol>

          {complaint.remarks?.length > 0 && (
            <>
              <h3 style={{ marginBottom: '0.75rem' }}>Public Administrative Remarks</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.625rem' }}>
                {complaint.remarks.map((rem) => (
                  <div key={rem.id} style={{ padding: '0.75rem', background: 'var(--color-bg)', borderRadius: 'var(--radius-md)', border: '1px solid var(--color-border)' }}>
                    <p style={{ fontSize: '0.9rem' }}>{rem.content}</p>
                    <div className="iw-muted" style={{ fontSize: '0.75rem', marginTop: '0.25rem' }}>
                      {rem.isResolutionRemark ? 'Resolution Remark' : 'Official Update'} &bull; {formatDateTime(rem.createdAt)}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </section>
      )}
    </div>
  );
}

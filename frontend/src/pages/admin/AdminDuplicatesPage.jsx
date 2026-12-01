import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Check, X } from 'lucide-react';
import { api, getApiErrorMessage } from '../../services/api.js';
import { useToast } from '../../context/ToastContext.jsx';
import { ErrorBanner, LoadingSkeleton } from '../../components/FeedbackStates.jsx';

export function AdminDuplicatesPage() {
  const { addToast } = useToast();
  const [statusFilter, setStatusFilter] = useState('PENDING_REVIEW');
  const [reviewNotes, setReviewNotes] = useState({});
  const [busyId, setBusyId] = useState('');

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['admin-duplicates', statusFilter],
    queryFn: async () => {
      const res = await api.get('/admin/duplicates', { params: { status: statusFilter } });
      return res.data?.data?.duplicates || [];
    },
  });

  const handleReview = async (id, status) => {
    const note = (reviewNotes[id] || '').trim() || (status === 'CONFIRMED_DUPLICATE' ? 'Confirmed duplicate incident.' : 'Confirmed distinct infrastructure defect.');
    setBusyId(id);
    try {
      await api.patch(`/admin/duplicates/${id}/review`, { status, reviewNote: note });
      addToast(`Duplicate candidate marked ${status.replace(/_/g, ' ')}.`, { variant: 'success' });
      refetch();
    } catch (err) {
      addToast(getApiErrorMessage(err), { variant: 'error' });
    } finally {
      setBusyId('');
    }
  };

  return (
    <div>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', marginBottom: '1.25rem' }}>
        <div>
          <h1>Duplicate Complaint Review Queue</h1>
          <p className="iw-muted">
            PostGIS-detected candidate duplicates require explicit human confirmation before merging or marking duplicate.
          </p>
        </div>
        <select className="iw-select" style={{ maxWidth: '220px' }} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Filter duplicate reviews">
          <option value="PENDING_REVIEW">Pending Review</option>
          <option value="CONFIRMED_DUPLICATE">Confirmed Duplicate</option>
          <option value="DISMISSED">Dismissed</option>
          <option value="ALL">All Records</option>
        </select>
      </div>

      {error && <ErrorBanner message={getApiErrorMessage(error)} onRetry={refetch} />}
      {isLoading ? (
        <LoadingSkeleton rows={4} height={84} />
      ) : !data?.length ? (
        <div className="iw-card"><p className="iw-muted">No duplicate review records match this status.</p></div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {data.map((dup) => (
            <article key={dup.id} className="iw-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.75rem' }}>
                <div>
                  <span className="iw-badge iw-badge--medium">
                    Similarity: {Math.round(dup.similarityScore * 100)}% &bull; Distance: {dup.distanceMeters ? `${Math.round(dup.distanceMeters)}m` : 'N/A'}
                  </span>
                </div>
                <span className="iw-badge iw-badge--pending">{dup.status.replace(/_/g, ' ')}</span>
              </div>

              <div className="iw-grid-2" style={{ gap: '0.875rem', marginBottom: '0.75rem' }}>
                <div style={{ padding: '0.75rem', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)', background: 'var(--color-bg)' }}>
                  <div className="iw-muted" style={{ fontSize: '0.72rem', fontWeight: 700 }}>NEW / SOURCE REPORT</div>
                  <Link to={`/admin/complaints/${dup.sourceComplaint.id}`} className="iw-mono" style={{ fontWeight: 700 }}>
                    {dup.sourceComplaint.trackingId}
                  </Link>
                  <div style={{ fontWeight: 600 }}>{dup.sourceComplaint.title}</div>
                  <div className="iw-muted" style={{ fontSize: '0.78rem' }}>{dup.sourceComplaint.locality}, {dup.sourceComplaint.city}</div>
                </div>
                <div style={{ padding: '0.75rem', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)', background: 'var(--color-bg)' }}>
                  <div className="iw-muted" style={{ fontSize: '0.72rem', fontWeight: 700 }}>EXISTING / TARGET REPORT</div>
                  <Link to={`/admin/complaints/${dup.targetComplaint.id}`} className="iw-mono" style={{ fontWeight: 700 }}>
                    {dup.targetComplaint.trackingId}
                  </Link>
                  <div style={{ fontWeight: 600 }}>{dup.targetComplaint.title}</div>
                  <div className="iw-muted" style={{ fontSize: '0.78rem' }}>{dup.targetComplaint.locality}, {dup.targetComplaint.city}</div>
                </div>
              </div>

              <div className="iw-muted" style={{ fontSize: '0.8rem', marginBottom: '0.75rem' }}>
                <strong>Match Signals:</strong> {(dup.reasons || []).join(' • ')}
              </div>

              {dup.status === 'PENDING_REVIEW' && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
                  <input
                    type="text"
                    className="iw-input"
                    style={{ flex: '1 1 220px', minHeight: '36px' }}
                    placeholder="Review note..."
                    value={reviewNotes[dup.id] || ''}
                    onChange={(e) => setReviewNotes((p) => ({ ...p, [dup.id]: e.target.value }))}
                  />
                  <button type="button" className="iw-btn iw-btn--primary iw-btn--sm" disabled={busyId === dup.id} onClick={() => handleReview(dup.id, 'CONFIRMED_DUPLICATE')}>
                    <Check size={14} aria-hidden="true" />
                    <span>Confirm Duplicate</span>
                  </button>
                  <button type="button" className="iw-btn iw-btn--secondary iw-btn--sm" disabled={busyId === dup.id} onClick={() => handleReview(dup.id, 'DISMISSED')}>
                    <X size={14} aria-hidden="true" />
                    <span>Keep Separate</span>
                  </button>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

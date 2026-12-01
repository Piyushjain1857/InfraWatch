import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, RotateCcw, Star } from 'lucide-react';
import { api, getApiErrorMessage } from '../../services/api.js';
import { useToast } from '../../context/ToastContext.jsx';
import { useNotifications } from '../../context/NotificationContext.jsx';
import { ComplaintDetailView } from '../../components/ComplaintDetailView.jsx';
import { ErrorBanner, LoadingSkeleton } from '../../components/FeedbackStates.jsx';

export function ComplaintDetailPage() {
  const { id } = useParams();
  const { addToast } = useToast();
  const { subscribeComplaint } = useNotifications();
  const [complaint, setComplaint] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [rating, setRating] = useState('5');
  const [comment, setComment] = useState('');
  const [satisfactionConfirmed, setSatisfactionConfirmed] = useState(true);
  const [submittingFeedback, setSubmittingFeedback] = useState(false);

  const [reopenReason, setReopenReason] = useState('');
  const [reopenFiles, setReopenFiles] = useState([]);
  const [reopening, setReopening] = useState(false);

  const loadComplaint = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get(`/complaints/${id}`);
      setComplaint(res.data?.data?.complaint || null);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Unable to load complaint details.'));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadComplaint();
    const unsub = subscribeComplaint(id);
    return () => unsub();
  }, [loadComplaint, subscribeComplaint, id]);

  const handleFeedbackSubmit = async (e) => {
    e.preventDefault();
    setSubmittingFeedback(true);
    try {
      await api.post(`/complaints/${id}/feedback`, {
        rating: Number(rating),
        comment: comment.trim() || undefined,
        satisfactionConfirmed,
      });
      addToast('Thank you! Your resolution feedback has been recorded.', { variant: 'success' });
      await loadComplaint();
    } catch (err) {
      addToast(getApiErrorMessage(err, 'Failed to submit feedback.'), { variant: 'error' });
    } finally {
      setSubmittingFeedback(false);
    }
  };

  const handleReopenSubmit = async (e) => {
    e.preventDefault();
    setReopening(true);
    try {
      const fd = new FormData();
      fd.append('reason', reopenReason.trim());
      reopenFiles.forEach((f) => fd.append('images', f));
      await api.post(`/complaints/${id}/reopen`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setReopenReason('');
      setReopenFiles([]);
      addToast('Complaint reopened and routed for re-inspection.', { variant: 'warning' });
      await loadComplaint();
    } catch (err) {
      addToast(getApiErrorMessage(err, 'Unable to reopen complaint.'), { variant: 'error' });
    } finally {
      setReopening(false);
    }
  };

  return (
    <div style={{ maxWidth: '980px', marginInline: 'auto' }}>
      <div style={{ marginBottom: '1rem' }}>
        <Link to="/citizen/complaints" className="iw-btn iw-btn--ghost iw-btn--sm">
          <ArrowLeft size={16} aria-hidden="true" />
          <span>Back to My Complaints</span>
        </Link>
      </div>

      {error && <ErrorBanner message={error} onRetry={loadComplaint} />}
      {loading && <LoadingSkeleton rows={5} height={72} />}

      {!loading && complaint && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <ComplaintDetailView complaint={complaint} isAdminView={false} onSupportSuccess={loadComplaint} />

          {complaint.status === 'RESOLVED' && !complaint.feedback && (
            <section className="iw-card" aria-label="Submit resolution feedback">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
                <Star size={18} color="var(--status-pending-fg)" aria-hidden="true" />
                <h2 style={{ fontSize: '1.0625rem' }}>Verify Repair & Rate Quality</h2>
              </div>
              <form className="iw-form" onSubmit={handleFeedbackSubmit}>
                <div className="iw-field">
                  <label htmlFor="fb-rating" className="iw-label">Satisfaction Rating (1–5)</label>
                  <select id="fb-rating" className="iw-select" value={rating} onChange={(e) => setRating(e.target.value)} style={{ maxWidth: '240px' }}>
                    <option value="5">5 — Excellent</option>
                    <option value="4">4 — Good</option>
                    <option value="3">3 — Satisfactory</option>
                    <option value="2">2 — Needs Improvement</option>
                    <option value="1">1 — Poor</option>
                  </select>
                </div>

                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem' }}>
                  <input type="checkbox" checked={satisfactionConfirmed} onChange={(e) => setSatisfactionConfirmed(e.target.checked)} />
                  <span>I confirm the repair has been completed satisfactorily at this location.</span>
                </label>

                <div className="iw-field">
                  <label htmlFor="fb-comment" className="iw-label">Comments (Optional)</label>
                  <textarea id="fb-comment" className="iw-textarea" maxLength={1000} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Share observations about the resolution..." />
                </div>

                <div>
                  <button type="submit" className="iw-btn iw-btn--primary" disabled={submittingFeedback}>
                    {submittingFeedback ? 'Submitting...' : 'Submit Verification Feedback'}
                  </button>
                </div>
              </form>
            </section>
          )}

          {complaint.status === 'RESOLVED' && (
            <section className="iw-card" aria-label="Reopen complaint if unresolved">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
                <RotateCcw size={17} color="var(--status-critical-fg)" aria-hidden="true" />
                <h2 style={{ fontSize: '1.0625rem' }}>Issue Not Resolved? Request Reopening</h2>
              </div>
              <form className="iw-form" onSubmit={handleReopenSubmit}>
                <div className="iw-field">
                  <label htmlFor="reopen-reason" className="iw-label">Reason for Reopening</label>
                  <textarea
                    id="reopen-reason"
                    className="iw-textarea"
                    style={{ minHeight: '78px' }}
                    minLength={10}
                    maxLength={1000}
                    value={reopenReason}
                    onChange={(e) => setReopenReason(e.target.value)}
                    placeholder="Explain what remains incomplete or defective..."
                    required
                  />
                </div>
                <div className="iw-field">
                  <label htmlFor="reopen-photos" className="iw-label">Supporting Photos (Optional, up to 3)</label>
                  <input
                    id="reopen-photos"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    onChange={(e) => setReopenFiles(Array.from(e.target.files || []).slice(0, 3))}
                  />
                </div>
                <div>
                  <button type="submit" className="iw-btn iw-btn--danger iw-btn--sm" disabled={reopening}>
                    {reopening ? 'Reopening...' : 'Reopen Complaint'}
                  </button>
                </div>
              </form>
            </section>
          )}
        </div>
      )}
    </div>
  );
}

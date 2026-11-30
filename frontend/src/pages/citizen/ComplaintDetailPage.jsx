import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Star } from 'lucide-react';
import { api, getApiErrorMessage } from '../../services/api.js';
import { useToast } from '../../context/ToastContext.jsx';
import { ComplaintDetailView } from '../../components/ComplaintDetailView.jsx';
import { ErrorBanner, LoadingSkeleton } from '../../components/FeedbackStates.jsx';

export function ComplaintDetailPage() {
  const { id } = useParams();
  const { addToast } = useToast();
  const [complaint, setComplaint] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [rating, setRating] = useState('5');
  const [comment, setComment] = useState('');
  const [submittingFeedback, setSubmittingFeedback] = useState(false);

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
  }, [loadComplaint]);

  const handleFeedbackSubmit = async (e) => {
    e.preventDefault();
    setSubmittingFeedback(true);
    try {
      await api.post(`/complaints/${id}/feedback`, {
        rating: Number(rating),
        comment: comment.trim() || undefined,
      });
      addToast('Thank you! Your resolution feedback has been recorded.', { variant: 'success' });
      await loadComplaint();
    } catch (err) {
      addToast(getApiErrorMessage(err, 'Failed to submit feedback.'), { variant: 'error' });
    } finally {
      setSubmittingFeedback(false);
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
          <ComplaintDetailView complaint={complaint} isAdminView={false} />

          {complaint.status === 'RESOLVED' && !complaint.feedback && (
            <section className="iw-card" aria-label="Submit resolution feedback">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
                <Star size={18} color="var(--status-pending-fg)" aria-hidden="true" />
                <h2 style={{ fontSize: '1.0625rem' }}>Rate Resolution Quality</h2>
              </div>
              <p className="iw-muted" style={{ marginBottom: '1rem', fontSize: '0.875rem' }}>
                Your complaint has been resolved. Please share feedback on the quality and timeliness of the repair.
              </p>

              <form className="iw-form" onSubmit={handleFeedbackSubmit}>
                <div className="iw-field">
                  <label htmlFor="fb-rating" className="iw-label">Satisfaction Rating (1–5)</label>
                  <select
                    id="fb-rating"
                    className="iw-select"
                    value={rating}
                    onChange={(e) => setRating(e.target.value)}
                    style={{ maxWidth: '240px' }}
                  >
                    <option value="5">5 — Excellent</option>
                    <option value="4">4 — Good</option>
                    <option value="3">3 — Satisfactory</option>
                    <option value="2">2 — Needs Improvement</option>
                    <option value="1">1 — Poor</option>
                  </select>
                </div>

                <div className="iw-field">
                  <label htmlFor="fb-comment" className="iw-label">Comments (Optional)</label>
                  <textarea
                    id="fb-comment"
                    className="iw-textarea"
                    maxLength={1000}
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="Share observations about the resolution..."
                  />
                </div>

                <div>
                  <button type="submit" className="iw-btn iw-btn--primary" disabled={submittingFeedback}>
                    {submittingFeedback ? 'Submitting...' : 'Submit Feedback'}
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

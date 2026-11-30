import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, CheckCheck } from 'lucide-react';
import { api, getApiErrorMessage } from '../../services/api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useNotifications } from '../../context/NotificationContext.jsx';
import { EmptyState, ErrorBanner, LoadingSkeleton } from '../../components/FeedbackStates.jsx';
import { formatDateTime } from '../../components/StatusBadge.jsx';

export function NotificationsPage() {
  const { isAdmin } = useAuth();
  const { markAsRead, markAllAsRead, fetchNotifications } = useNotifications();
  const [items, setItems] = useState([]);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const detailBase = isAdmin ? '/admin/complaints' : '/citizen/complaints';

  const loadList = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/notifications', {
        params: { page, limit: 15, unreadOnly: unreadOnly ? 'true' : 'false' },
      });
      setItems(res.data?.data?.notifications || []);
      setPagination(res.data?.meta?.pagination || null);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Unable to load notifications.'));
    } finally {
      setLoading(false);
    }
  }, [page, unreadOnly]);

  useEffect(() => {
    loadList();
  }, [loadList]);

  const handleMarkRead = async (id) => {
    await markAsRead(id);
    setItems((prev) =>
      prev.map((n) => (n.id === id ? { ...n, isRead: true } : n))
    );
  };

  const handleMarkAll = async () => {
    await markAllAsRead();
    setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
    await fetchNotifications();
  };

  return (
    <div style={{ maxWidth: '880px', marginInline: 'auto' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', marginBottom: '1.25rem' }}>
        <div>
          <h1>Notifications</h1>
          <p className="iw-muted">Status transitions, department assignments, and administrative updates.</p>
        </div>
        <div style={{ display: 'flex', gap: '0.625rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`iw-btn iw-btn--sm ${unreadOnly ? 'iw-btn--primary' : 'iw-btn--secondary'}`}
            onClick={() => {
              setUnreadOnly((v) => !v);
              setPage(1);
            }}
          >
            {unreadOnly ? 'Showing Unread Only' : 'Filter Unread'}
          </button>
          <button type="button" className="iw-btn iw-btn--secondary iw-btn--sm" onClick={handleMarkAll}>
            <CheckCheck size={16} aria-hidden="true" />
            <span>Mark All Read</span>
          </button>
        </div>
      </div>

      {error && (
        <div style={{ marginBottom: '1rem' }}>
          <ErrorBanner message={error} onRetry={loadList} />
        </div>
      )}

      {loading ? (
        <LoadingSkeleton rows={5} height={64} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="No notifications to show"
          description={unreadOnly ? 'All notifications have been read.' : 'You will receive alerts here as complaints progress.'}
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {items.map((note) => (
            <div
              key={note.id}
              className="iw-card"
              style={{
                backgroundColor: note.isRead ? 'var(--color-surface)' : 'var(--color-primary-soft)',
                borderColor: note.isRead ? 'var(--color-border)' : '#93c5fd',
              }}
            >
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '0.5rem', marginBottom: '0.375rem' }}>
                <strong>{note.title}</strong>
                <span className="iw-muted" style={{ fontSize: '0.78rem' }}>{formatDateTime(note.createdAt)}</span>
              </div>
              <p style={{ fontSize: '0.9rem', color: 'var(--color-text-secondary)', marginBottom: '0.625rem' }}>
                {note.message}
              </p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center' }}>
                {note.complaintId && (
                  <Link to={`${detailBase}/${note.complaintId}`} className="iw-btn iw-btn--secondary iw-btn--sm">
                    Open Complaint ({note.complaint?.trackingId || 'View'})
                  </Link>
                )}
                {!note.isRead && (
                  <button
                    type="button"
                    className="iw-btn iw-btn--ghost iw-btn--sm"
                    onClick={() => handleMarkRead(note.id)}
                  >
                    Mark as read
                  </button>
                )}
              </div>
            </div>
          ))}

          {pagination && pagination.totalPages > 1 && (
            <div className="iw-pagination">
              <span className="iw-muted" style={{ fontSize: '0.84rem' }}>
                Page {pagination.page} of {pagination.totalPages}
              </span>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button
                  type="button"
                  className="iw-btn iw-btn--secondary iw-btn--sm"
                  disabled={pagination.page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Previous
                </button>
                <button
                  type="button"
                  className="iw-btn iw-btn--secondary iw-btn--sm"
                  disabled={pagination.page >= pagination.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, CheckCheck } from 'lucide-react';
import { useNotifications } from '../context/NotificationContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { formatDateTime } from './StatusBadge.jsx';

export function NotificationBell() {
  const { notifications, unreadCount, markAsRead, markAllAsRead, socketConnected } = useNotifications();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);

  const role = user?.role;
  const basePath =
    role === 'FIELD_WORKER'
      ? '/worker'
      : role === 'AUDITOR'
        ? '/auditor'
        : ['ADMIN', 'SUPER_ADMIN', 'DEPARTMENT_MANAGER'].includes(role)
          ? '/admin'
          : '/citizen';
  const notificationsPage = `${basePath}/notifications`;
  const detailBase = role === 'AUDITOR' ? '/auditor/complaints' : role === 'FIELD_WORKER' ? '/worker' : `${basePath}/complaints`;

  return (
    <div style={{ position: 'relative' }}>
      <button
        type="button"
        className="iw-btn iw-btn--ghost iw-btn--sm"
        aria-label={`Notifications (${unreadCount} unread)`}
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        style={{ position: 'relative', minWidth: '40px', minHeight: '40px' }}
      >
        <Bell size={19} aria-hidden="true" />
        <span
          title={socketConnected ? 'Real-time Socket.IO connected' : 'Polling synchronization active'}
          style={{
            position: 'absolute',
            bottom: '5px',
            left: '6px',
            width: '7px',
            height: '7px',
            borderRadius: '50%',
            backgroundColor: socketConnected ? '#16a34a' : '#f59e0b',
          }}
        />
        {unreadCount > 0 && (
          <span
            style={{
              position: 'absolute',
              top: '4px',
              right: '4px',
              minWidth: '18px',
              height: '18px',
              paddingInline: '4px',
              borderRadius: '999px',
              backgroundColor: 'var(--status-critical-border)',
              color: '#ffffff',
              fontSize: '0.6875rem',
              fontWeight: 700,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="region"
          aria-label="Recent notifications"
          style={{
            position: 'absolute',
            insetInlineEnd: 0,
            insetBlockStart: 'calc(100% + 8px)',
            width: 'min(360px, calc(100vw - 2rem))',
            backgroundColor: 'var(--color-surface)',
            border: '1px solid var(--color-border-strong)',
            borderRadius: 'var(--radius-lg)',
            boxShadow: 'var(--shadow-md)',
            zIndex: 50,
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '0.75rem 1rem',
              borderBlockEnd: '1px solid var(--color-border)',
            }}
          >
            <strong style={{ fontSize: '0.875rem' }}>Notifications</strong>
            <div style={{ display: 'flex', gap: '0.375rem' }}>
              {unreadCount > 0 && (
                <button
                  type="button"
                  className="iw-btn iw-btn--ghost iw-btn--sm"
                  onClick={markAllAsRead}
                  style={{ fontSize: '0.75rem' }}
                >
                  <CheckCheck size={14} aria-hidden="true" />
                  <span>Mark all read</span>
                </button>
              )}
            </div>
          </div>

          <div style={{ maxHeight: '320px', overflowY: 'auto' }}>
            {notifications.length === 0 ? (
              <p className="iw-muted" style={{ padding: '1.25rem', textAlign: 'center', fontSize: '0.84rem' }}>
                No notifications yet.
              </p>
            ) : (
              notifications.slice(0, 6).map((item) => (
                <div
                  key={item.id}
                  style={{
                    padding: '0.75rem 1rem',
                    borderBlockEnd: '1px solid var(--color-border)',
                    backgroundColor: item.isRead ? 'transparent' : 'var(--color-primary-soft)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem' }}>
                    <strong style={{ fontSize: '0.8125rem' }}>{item.title}</strong>
                    {!item.isRead && (
                      <button
                        type="button"
                        className="iw-btn iw-btn--ghost iw-btn--sm"
                        style={{ minHeight: '24px', padding: '0 0.375rem', fontSize: '0.7rem' }}
                        onClick={() => markAsRead(item.id)}
                      >
                        Read
                      </button>
                    )}
                  </div>
                  <p style={{ fontSize: '0.8rem', color: 'var(--color-text-secondary)', marginBlock: '0.25rem' }}>
                    {item.message}
                  </p>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', color: 'var(--color-text-muted)' }}>
                    <span>{formatDateTime(item.createdAt)}</span>
                    {item.complaintId && role !== 'FIELD_WORKER' && (
                      <Link to={`${detailBase}/${item.complaintId}`} onClick={() => setOpen(false)}>
                        View Issue
                      </Link>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>

          <div style={{ padding: '0.625rem 1rem', backgroundColor: 'var(--color-bg)', textAlign: 'center' }}>
            <Link to={notificationsPage} onClick={() => setOpen(false)} style={{ fontSize: '0.8125rem', fontWeight: 600 }}>
              View all notifications
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

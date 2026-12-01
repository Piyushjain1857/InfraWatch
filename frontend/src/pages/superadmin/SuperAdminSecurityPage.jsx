import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Bot,
  CheckCircle2,
  KeyRound,
  Lock,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { api, getApiErrorMessage } from '../../services/api.js';
import { useToast } from '../../context/ToastContext.jsx';
import { DataTable } from '../../components/DataTable.jsx';
import { ErrorBanner, LoadingSkeleton } from '../../components/FeedbackStates.jsx';
import { formatDateTime } from '../../components/StatusBadge.jsx';

export function SuperAdminSecurityPage() {
  const { addToast } = useToast();
  const [overview, setOverview] = useState(null);
  const [rbac, setRbac] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [secRes, rbacRes] = await Promise.all([
        api.get('/super-admin/security/overview'),
        api.get('/super-admin/rbac'),
      ]);
      setOverview(secRes.data?.data || null);
      setRbac(rbacRes.data?.data || null);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load security operations overview.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleRevokeSession = async (sessionId) => {
    setBusyId(sessionId);
    try {
      await api.delete(`/super-admin/security/sessions/${sessionId}`);
      addToast('User session revoked immediately.', { variant: 'success' });
      await loadData();
    } catch (err) {
      addToast(getApiErrorMessage(err, 'Failed to revoke session.'), { variant: 'error' });
    } finally {
      setBusyId('');
    }
  };

  const handleResolveEvent = async (eventId) => {
    setBusyId(eventId);
    try {
      await api.patch(`/super-admin/security/events/${eventId}/resolve`);
      addToast('Security event marked resolved.', { variant: 'success' });
      await loadData();
    } catch (err) {
      addToast(getApiErrorMessage(err, 'Failed to resolve security event.'), { variant: 'error' });
    } finally {
      setBusyId('');
    }
  };

  if (loading) return <LoadingSkeleton rows={6} height={84} />;
  if (error) return <ErrorBanner message={error} onRetry={loadData} />;

  const metrics = overview?.metrics || {};
  const activeSessions = overview?.activeSessions || [];
  const recentEvents = overview?.recentEvents || [];
  const privilegedActions = overview?.privilegedActions || [];
  const aiUsage = metrics.aiUsage24h || [];

  const sessionColumns = [
    {
      key: 'user',
      header: 'Account',
      render: (row) => (
        <div>
          <strong>{row.user?.fullName || 'Unknown'}</strong>
          <div className="iw-muted" style={{ fontSize: '0.78rem' }}>
            {row.user?.email} · {row.user?.role}
          </div>
        </div>
      ),
    },
    {
      key: 'mfa',
      header: 'MFA Status',
      render: (row) => (
        <span className={`iw-badge ${row.mfaVerified || row.user?.mfaEnabled ? 'iw-badge--resolved' : 'iw-badge--medium'}`}>
          {row.mfaVerified ? 'MFA Verified' : row.user?.mfaEnabled ? 'MFA Enabled' : 'Password Only'}
        </span>
      ),
    },
    {
      key: 'ip',
      header: 'IP & Client',
      render: (row) => (
        <div>
          <span className="iw-mono" style={{ fontSize: '0.8rem' }}>{row.ipAddress || '—'}</span>
          <div className="iw-muted" style={{ fontSize: '0.75rem', maxWidth: '240px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {row.deviceInfo || 'Browser session'}
          </div>
        </div>
      ),
    },
    {
      key: 'lastActive',
      header: 'Last Active',
      render: (row) => <span style={{ fontSize: '0.8rem' }}>{formatDateTime(row.lastActiveAt)}</span>,
    },
    {
      key: 'actions',
      header: 'Action',
      render: (row) => (
        <button
          type="button"
          className="iw-btn iw-btn--danger iw-btn--sm"
          disabled={busyId === row.id}
          onClick={() => handleRevokeSession(row.id)}
        >
          <Trash2 size={14} aria-hidden="true" />
          <span>{busyId === row.id ? 'Revoking...' : 'Revoke'}</span>
        </button>
      ),
    },
  ];

  const eventColumns = [
    {
      key: 'createdAt',
      header: 'Time',
      render: (row) => <span style={{ fontSize: '0.8rem' }}>{formatDateTime(row.createdAt)}</span>,
    },
    {
      key: 'severity',
      header: 'Severity',
      render: (row) => (
        <span
          className={`iw-badge ${
            row.severity === 'CRITICAL'
              ? 'iw-badge--critical'
              : row.severity === 'HIGH'
                ? 'iw-badge--high'
                : 'iw-badge--medium'
          }`}
        >
          {row.severity}
        </span>
      ),
    },
    {
      key: 'eventType',
      header: 'Event',
      render: (row) => (
        <div>
          <span className="iw-mono" style={{ fontSize: '0.78rem', fontWeight: 700 }}>{row.eventType}</span>
          {row.description && <div className="iw-muted" style={{ fontSize: '0.78rem' }}>{row.description}</div>}
        </div>
      ),
    },
    {
      key: 'actor',
      header: 'User / IP',
      render: (row) => (
        <div style={{ fontSize: '0.8rem' }}>
          <div>{row.user?.email || 'Anonymous'}</div>
          <div className="iw-muted iw-mono">{row.ipAddress || '—'}</div>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) =>
        row.resolvedAt ? (
          <span className="iw-badge iw-badge--resolved">
            <CheckCircle2 size={13} aria-hidden="true" />
            <span>Resolved</span>
          </span>
        ) : (
          <button
            type="button"
            className="iw-btn iw-btn--secondary iw-btn--sm"
            disabled={busyId === row.id}
            onClick={() => handleResolveEvent(row.id)}
          >
            Resolve
          </button>
        ),
    },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div>
        <h1>Security Operations Center</h1>
        <p className="iw-muted">
          Live session governance, brute-force &amp; lockout telemetry, AI quota usage, and RBAC permission boundaries.
        </p>
      </div>

      <div className="iw-kpi-grid">
        <article className="iw-kpi-card">
          <div className="iw-kpi-card__top">
            <span className="iw-kpi-card__label">Active Sessions</span>
            <KeyRound size={18} aria-hidden="true" />
          </div>
          <div className="iw-kpi-card__value">{metrics.activeSessionsCount ?? 0}</div>
        </article>
        <article className="iw-kpi-card">
          <div className="iw-kpi-card__top">
            <span className="iw-kpi-card__label">Failed Logins (24h)</span>
            <Lock size={18} aria-hidden="true" />
          </div>
          <div className="iw-kpi-card__value">{metrics.failedLogins24h ?? 0}</div>
        </article>
        <article className="iw-kpi-card">
          <div className="iw-kpi-card__top">
            <span className="iw-kpi-card__label">Account Lockouts (24h)</span>
            <ShieldAlert size={18} aria-hidden="true" />
          </div>
          <div className="iw-kpi-card__value">{metrics.lockoutEvents24h ?? 0}</div>
        </article>
        <article className="iw-kpi-card">
          <div className="iw-kpi-card__top">
            <span className="iw-kpi-card__label">Rate Limit Trips (24h)</span>
            <Activity size={18} aria-hidden="true" />
          </div>
          <div className="iw-kpi-card__value">{metrics.rateLimitViolations24h ?? 0}</div>
        </article>
      </div>

      <section className="iw-card">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem' }}>
          <Bot size={18} aria-hidden="true" />
          <h2 style={{ fontSize: '1.05rem', margin: 0 }}>AI Telemetry (Last 24 Hours)</h2>
        </div>
        {aiUsage.length === 0 ? (
          <p className="iw-muted" style={{ margin: 0 }}>No Gemini AI requests recorded in the past 24 hours.</p>
        ) : (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem' }}>
            {aiUsage.map((item) => (
              <div key={item.status} className="iw-badge iw-badge--in-progress">
                <span className="iw-mono">{item.status}:</span>
                <strong>{item.count}</strong>
              </div>
            ))}
          </div>
        )}
      </section>

      <section>
        <h2 style={{ fontSize: '1.1rem', marginBottom: '0.75rem' }}>Active Authenticated Sessions</h2>
        <DataTable
          caption="Active server-side user sessions"
          columns={sessionColumns}
          rows={activeSessions}
          loading={false}
          emptyMessage="No active sessions found."
        />
      </section>

      <section>
        <h2 style={{ fontSize: '1.1rem', marginBottom: '0.75rem' }}>Security Event Stream</h2>
        <DataTable
          caption="Recent security anomalies, lockouts, and session events"
          columns={eventColumns}
          rows={recentEvents}
          loading={false}
          emptyMessage="No security events logged yet."
        />
      </section>

      <div className="iw-grid-2">
        <section className="iw-card">
          <h2 style={{ fontSize: '1.05rem', marginBottom: '0.75rem' }}>Recent Privileged Actions</h2>
          {privilegedActions.length === 0 ? (
            <p className="iw-muted">No privileged actions recorded yet.</p>
          ) : (
            <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
              {privilegedActions.map((act) => (
                <li key={act.id} style={{ borderBottom: '1px solid var(--color-border)', paddingBottom: '0.5rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem' }}>
                    <span className="iw-mono" style={{ fontSize: '0.78rem', fontWeight: 700 }}>{act.action}</span>
                    <span className="iw-muted" style={{ fontSize: '0.75rem' }}>{formatDateTime(act.createdAt)}</span>
                  </div>
                  <div className="iw-muted" style={{ fontSize: '0.78rem' }}>
                    {act.actor ? `${act.actor.fullName} (${act.actor.role})` : 'System'} · {act.entityType}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="iw-card">
          <h2 style={{ fontSize: '1.05rem', marginBottom: '0.75rem' }}>6-Role RBAC Matrix</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {(rbac?.roles || []).map((roleRow) => (
              <div key={roleRow.id} style={{ borderBottom: '1px solid var(--color-border)', paddingBottom: '0.6rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.25rem' }}>
                  <strong>{roleRow.name} ({roleRow.code})</strong>
                  <span className="iw-muted" style={{ fontSize: '0.78rem' }}>
                    {roleRow._count?.users ?? 0} linked accounts
                  </span>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                  {(roleRow.permissions || []).slice(0, 10).map((rp) => (
                    <span key={rp.permission?.id || rp.permissionId} className="iw-badge iw-badge--low iw-mono" style={{ fontSize: '0.7rem' }}>
                      {rp.permission?.code}
                    </span>
                  ))}
                  {(roleRow.permissions || []).length > 10 && (
                    <span className="iw-muted" style={{ fontSize: '0.75rem' }}>
                      +{roleRow.permissions.length - 10} more
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

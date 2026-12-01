import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { CheckCircle2, Clock, FileText, MapPin, PlusCircle, RefreshCw, ThumbsUp } from 'lucide-react';
import { api, getApiErrorMessage } from '../../services/api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useNotifications } from '../../context/NotificationContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { ErrorBanner, LoadingSkeleton } from '../../components/FeedbackStates.jsx';
import { formatDateTime, PriorityBadge, StatusBadge } from '../../components/StatusBadge.jsx';

const PIE_COLORS = ['#D97706', '#2563EB', '#16A34A'];

export function CitizenOverviewPage() {
  const { user } = useAuth();
  const { notifications } = useNotifications();
  const { addToast } = useToast();
  const [recentComplaints, setRecentComplaints] = useState([]);
  const [nearbyIssues, setNearbyIssues] = useState([]);
  const [summary, setSummary] = useState({ total: 0, pending: 0, inProgress: 0, resolved: 0, supportedCount: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = async () => {
    setLoading(true);
    setError('');
    try {
      const [myRes, nearRes] = await Promise.all([
        api.get('/complaints/my', { params: { page: 1, limit: 5 } }),
        api.get('/complaints/nearby', { params: { latitude: 28.629, longitude: 77.218, radiusMeters: 10000, limit: 5 } }).catch(() => null),
      ]);
      setRecentComplaints(myRes.data?.data?.complaints || []);
      setSummary(myRes.data?.data?.summary || { total: 0, pending: 0, inProgress: 0, resolved: 0, supportedCount: 0 });
      setNearbyIssues(nearRes?.data?.data?.complaints || []);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Unable to load citizen dashboard.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  const handleSupportNearby = async (complaintId) => {
    try {
      await api.post(`/complaints/${complaintId}/support`, { comment: 'Supported from neighborhood feed.' });
      addToast('Support added to neighborhood complaint.', { variant: 'success' });
      loadDashboard();
    } catch (err) {
      addToast(getApiErrorMessage(err, 'Unable to support complaint.'), { variant: 'error' });
    }
  };

  const chartData = [
    { name: 'Pending', value: summary.pending },
    { name: 'In Progress', value: summary.inProgress },
    { name: 'Resolved', value: summary.resolved },
  ].filter((d) => d.value > 0);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div
        className="iw-card"
        style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '1rem' }}
      >
        <div>
          <h1 style={{ fontSize: '1.5rem', marginBottom: '0.25rem' }}>Welcome, {user?.fullName}</h1>
          <p className="iw-muted">
            Report defects with AI diagnostics, endorse nearby reports, and track municipal repairs.
          </p>
        </div>
        <Link to="/citizen/report" className="iw-btn iw-btn--primary">
          <PlusCircle size={18} aria-hidden="true" />
          <span>Report an Issue</span>
        </Link>
      </div>

      {error && <ErrorBanner message={error} onRetry={loadDashboard} />}

      {loading ? (
        <LoadingSkeleton rows={4} height={64} />
      ) : (
        <>
          <div className="iw-kpi-grid" style={{ marginBottom: 0 }}>
            <div className="iw-kpi-card">
              <div>
                <div className="iw-kpi-label">My Complaints</div>
                <div className="iw-kpi-value">{summary.total}</div>
              </div>
              <span className="iw-kpi-icon"><FileText size={19} aria-hidden="true" /></span>
            </div>
            <div className="iw-kpi-card">
              <div>
                <div className="iw-kpi-label">Pending</div>
                <div className="iw-kpi-value">{summary.pending}</div>
              </div>
              <span className="iw-kpi-icon"><Clock size={19} aria-hidden="true" /></span>
            </div>
            <div className="iw-kpi-card">
              <div>
                <div className="iw-kpi-label">In Progress</div>
                <div className="iw-kpi-value">{summary.inProgress}</div>
              </div>
              <span className="iw-kpi-icon"><RefreshCw size={19} aria-hidden="true" /></span>
            </div>
            <div className="iw-kpi-card">
              <div>
                <div className="iw-kpi-label">Resolved</div>
                <div className="iw-kpi-value" style={{ color: 'var(--status-resolved-fg)' }}>{summary.resolved}</div>
                <div className="iw-kpi-sub">{summary.supportedCount || 0} civic endorsement(s)</div>
              </div>
              <span className="iw-kpi-icon"><CheckCircle2 size={19} aria-hidden="true" /></span>
            </div>
          </div>

          <div className="iw-grid-2">
            <section className="iw-card" aria-label="Complaint status distribution">
              <div className="iw-card-header">
                <h2 style={{ fontSize: '1.0625rem' }}>Complaint Status Distribution</h2>
              </div>
              {chartData.length === 0 ? (
                <p className="iw-muted" style={{ paddingBlock: '2rem', textAlign: 'center' }}>
                  No complaints submitted yet.
                </p>
              ) : (
                <div style={{ width: '100%', height: 240 }}>
                  <ResponsiveContainer>
                    <PieChart>
                      <Pie
                        data={chartData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={52}
                        outerRadius={84}
                        paddingAngle={3}
                        label={({ name, value }) => `${name}: ${value}`}
                      >
                        {chartData.map((entry) => (
                          <Cell
                            key={entry.name}
                            fill={
                              entry.name === 'Pending'
                                ? PIE_COLORS[0]
                                : entry.name === 'In Progress'
                                  ? PIE_COLORS[1]
                                  : PIE_COLORS[2]
                            }
                          />
                        ))}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>

            <section className="iw-card" aria-label="Nearby community reports">
              <div className="iw-card-header">
                <h2 style={{ fontSize: '1.0625rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                  <MapPin size={17} aria-hidden="true" />
                  <span>Nearby Civic Reports</span>
                </h2>
              </div>
              {nearbyIssues.length === 0 ? (
                <p className="iw-muted">No nearby reports found in this sector.</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.625rem' }}>
                  {nearbyIssues.map((item) => (
                    <div key={item.id} style={{ padding: '0.65rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--color-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem' }}>
                      <div style={{ minWidth: 0 }}>
                        <div className="iw-mono" style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--color-primary)' }}>
                          {item.trackingId} &bull; {Math.round(item.distanceMeters)}m
                        </div>
                        <div style={{ fontWeight: 600, fontSize: '0.86rem' }}>{item.title}</div>
                      </div>
                      <button
                        type="button"
                        className="iw-btn iw-btn--secondary iw-btn--sm"
                        onClick={() => handleSupportNearby(item.id)}
                      >
                        <ThumbsUp size={13} aria-hidden="true" />
                        <span>{item.supportCount || 0}</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          <section className="iw-card" aria-label="Recent complaint activity">
            <div className="iw-card-header">
              <h2 style={{ fontSize: '1.0625rem' }}>Recent Complaint Activity</h2>
              <Link to="/citizen/complaints" style={{ fontSize: '0.84rem', fontWeight: 600 }}>
                View all complaints
              </Link>
            </div>
            {recentComplaints.length === 0 ? (
              <p className="iw-muted">No complaints filed yet.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                {recentComplaints.map((c) => (
                  <div key={c.id} style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', padding: '0.75rem', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)' }}>
                    <div>
                      <div className="iw-mono" style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--color-primary)' }}>
                        {c.trackingId}
                      </div>
                      <Link to={`/citizen/complaints/${c.id}`} style={{ fontWeight: 600 }}>
                        {c.title}
                      </Link>
                      <div className="iw-muted" style={{ fontSize: '0.8rem' }}>
                        {c.category?.name} &bull; {c.locality}, {c.city}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                      <PriorityBadge priority={c.priority} />
                      <StatusBadge status={c.status} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {notifications.length > 0 && (
            <section className="iw-card" aria-label="Latest notifications">
              <div className="iw-card-header">
                <h2 style={{ fontSize: '1.0625rem' }}>Latest Notifications</h2>
                <Link to="/citizen/notifications" style={{ fontSize: '0.84rem', fontWeight: 600 }}>View all</Link>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                {notifications.slice(0, 3).map((n) => (
                  <div key={n.id} style={{ padding: '0.625rem', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)' }}>
                    <strong style={{ fontSize: '0.85rem' }}>{n.title}</strong>
                    <p style={{ fontSize: '0.8rem', color: 'var(--color-text-secondary)' }}>{n.message}</p>
                    <span className="iw-muted" style={{ fontSize: '0.72rem' }}>{formatDateTime(n.createdAt)}</span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}

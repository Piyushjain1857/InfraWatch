import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { CheckCircle2, Clock, FileText, PlusCircle, RefreshCw } from 'lucide-react';
import { api, getApiErrorMessage } from '../../services/api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useNotifications } from '../../context/NotificationContext.jsx';
import { ErrorBanner, LoadingSkeleton } from '../../components/FeedbackStates.jsx';
import { formatDateTime, PriorityBadge, StatusBadge } from '../../components/StatusBadge.jsx';

const PIE_COLORS = ['#D97706', '#2563EB', '#16A34A'];

export function CitizenOverviewPage() {
  const { user } = useAuth();
  const { notifications } = useNotifications();
  const [recentComplaints, setRecentComplaints] = useState([]);
  const [summary, setSummary] = useState({ total: 0, pending: 0, inProgress: 0, resolved: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/complaints/my', { params: { page: 1, limit: 5 } });
      setRecentComplaints(res.data?.data?.complaints || []);
      setSummary(res.data?.data?.summary || { total: 0, pending: 0, inProgress: 0, resolved: 0 });
    } catch (err) {
      setError(getApiErrorMessage(err, 'Unable to load citizen dashboard.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  const chartData = [
    { name: 'Pending', value: summary.pending },
    { name: 'In Progress', value: summary.inProgress },
    { name: 'Resolved', value: summary.resolved },
  ].filter((d) => d.value > 0);

  return (
    <div>
      <div
        className="iw-card"
        style={{
          marginBottom: '1.5rem',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '1rem',
        }}
      >
        <div>
          <h1 style={{ fontSize: '1.5rem', marginBottom: '0.25rem' }}>
            Welcome, {user?.fullName}
          </h1>
          <p className="iw-muted">
            Submit neighborhood infrastructure issues, track municipal progress, and monitor updates.
          </p>
        </div>
        <Link to="/citizen/report" className="iw-btn iw-btn--primary">
          <PlusCircle size={18} aria-hidden="true" />
          <span>Report an Issue</span>
        </Link>
      </div>

      {error && (
        <div style={{ marginBottom: '1.25rem' }}>
          <ErrorBanner message={error} onRetry={loadDashboard} />
        </div>
      )}

      {loading ? (
        <LoadingSkeleton rows={4} height={64} />
      ) : (
        <>
          <div className="iw-kpi-grid">
            <div className="iw-kpi-card">
              <div>
                <div className="iw-kpi-label">Total Complaints</div>
                <div className="iw-kpi-value">{summary.total}</div>
              </div>
              <span className="iw-kpi-icon">
                <FileText size={20} aria-hidden="true" />
              </span>
            </div>
            <div className="iw-kpi-card">
              <div>
                <div className="iw-kpi-label">Pending</div>
                <div className="iw-kpi-value">{summary.pending}</div>
              </div>
              <span className="iw-kpi-icon">
                <Clock size={20} aria-hidden="true" />
              </span>
            </div>
            <div className="iw-kpi-card">
              <div>
                <div className="iw-kpi-label">In Progress</div>
                <div className="iw-kpi-value">{summary.inProgress}</div>
              </div>
              <span className="iw-kpi-icon">
                <RefreshCw size={20} aria-hidden="true" />
              </span>
            </div>
            <div className="iw-kpi-card">
              <div>
                <div className="iw-kpi-label">Resolved</div>
                <div className="iw-kpi-value" style={{ color: 'var(--status-resolved-fg)' }}>
                  {summary.resolved}
                </div>
              </div>
              <span className="iw-kpi-icon">
                <CheckCircle2 size={20} aria-hidden="true" />
              </span>
            </div>
          </div>

          <div className="iw-grid-2" style={{ marginBottom: '1.5rem' }}>
            <section className="iw-card" aria-label="Complaint status distribution">
              <div className="iw-card-header">
                <h2 style={{ fontSize: '1.0625rem' }}>Complaint Status Distribution</h2>
              </div>
              {chartData.length === 0 ? (
                <p className="iw-muted" style={{ paddingBlock: '2rem', textAlign: 'center' }}>
                  No complaints submitted yet. Submit your first report to see distribution metrics.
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
                        {chartData.map((entry, index) => (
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

            <section className="iw-card" aria-label="Recent notifications">
              <div className="iw-card-header">
                <h2 style={{ fontSize: '1.0625rem' }}>Recent Notifications</h2>
                <Link to="/citizen/notifications" style={{ fontSize: '0.84rem', fontWeight: 600 }}>
                  View all
                </Link>
              </div>
              {notifications.length === 0 ? (
                <p className="iw-muted">You have no notifications yet.</p>
              ) : (
                <ul style={{ listStyle: 'none', padding: 0, display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  {notifications.slice(0, 4).map((note) => (
                    <li
                      key={note.id}
                      style={{
                        padding: '0.625rem 0.75rem',
                        borderRadius: 'var(--radius-md)',
                        border: '1px solid var(--color-border)',
                        background: note.isRead ? 'var(--color-bg)' : 'var(--color-primary-soft)',
                      }}
                    >
                      <div style={{ fontWeight: 600, fontSize: '0.875rem' }}>{note.title}</div>
                      <div style={{ fontSize: '0.8125rem', color: 'var(--color-text-secondary)' }}>{note.message}</div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)', marginTop: '0.25rem' }}>
                        {formatDateTime(note.createdAt)}
                      </div>
                    </li>
                  ))}
                </ul>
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
                  <div
                    key={c.id}
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '0.75rem',
                      padding: '0.75rem',
                      border: '1px solid var(--color-border)',
                      borderRadius: 'var(--radius-md)',
                    }}
                  >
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
        </>
      )}
    </div>
  );
}

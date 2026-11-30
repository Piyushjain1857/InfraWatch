import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  AlertOctagon,
  CalendarClock,
  CheckCircle2,
  Clock,
  FileText,
  Gauge,
  RefreshCw,
} from 'lucide-react';
import { api, getApiErrorMessage } from '../../services/api.js';
import { ErrorBanner, LoadingSkeleton } from '../../components/FeedbackStates.jsx';
import { formatDateTime, PriorityBadge, StatusBadge } from '../../components/StatusBadge.jsx';

const STATUS_COLORS = {
  PENDING: '#D97706',
  IN_PROGRESS: '#2563EB',
  RESOLVED: '#16A34A',
};

export function AdminDashboardPage() {
  const [dashboard, setDashboard] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadData = async () => {
    setLoading(true);
    setError('');
    try {
      const [dashRes, analyticsRes] = await Promise.all([
        api.get('/admin/dashboard'),
        api.get('/admin/analytics'),
      ]);
      setDashboard(dashRes.data?.data || null);
      setAnalytics(analyticsRes.data?.data || null);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load administrative dashboard.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  if (loading) {
    return <LoadingSkeleton rows={5} height={74} />;
  }

  if (error) {
    return <ErrorBanner message={error} onRetry={loadData} />;
  }

  const stats = dashboard?.stats || {};
  const recentCritical = dashboard?.recentCritical || [];
  const statusPieData = (analytics?.byStatus || [])
    .filter((s) => s.count > 0)
    .map((s) => ({
      name: s.status.replace('_', ' '),
      rawStatus: s.status,
      value: s.count,
    }));

  return (
    <div>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', marginBottom: '1.25rem' }}>
        <div>
          <h1>Administration Dashboard</h1>
          <p className="iw-muted">Live municipal complaint operations, response metrics, and critical escalations.</p>
        </div>
        <div style={{ display: 'flex', gap: '0.625rem', flexWrap: 'wrap' }}>
          <Link to="/admin/complaints" className="iw-btn iw-btn--primary iw-btn--sm">
            Manage Complaints
          </Link>
          <Link to="/admin/map" className="iw-btn iw-btn--secondary iw-btn--sm">
            Open Infrastructure Map
          </Link>
        </div>
      </div>

      {/* 8 Dashboard KPI Cards */}
      <div className="iw-kpi-grid">
        <div className="iw-kpi-card">
          <div>
            <div className="iw-kpi-label">Total Complaints</div>
            <div className="iw-kpi-value">{stats.totalComplaints ?? 0}</div>
          </div>
          <span className="iw-kpi-icon"><FileText size={19} aria-hidden="true" /></span>
        </div>
        <div className="iw-kpi-card">
          <div>
            <div className="iw-kpi-label">Pending Complaints</div>
            <div className="iw-kpi-value">{stats.pendingComplaints ?? 0}</div>
          </div>
          <span className="iw-kpi-icon"><Clock size={19} aria-hidden="true" /></span>
        </div>
        <div className="iw-kpi-card">
          <div>
            <div className="iw-kpi-label">In Progress</div>
            <div className="iw-kpi-value">{stats.inProgressComplaints ?? 0}</div>
          </div>
          <span className="iw-kpi-icon"><RefreshCw size={19} aria-hidden="true" /></span>
        </div>
        <div className="iw-kpi-card">
          <div>
            <div className="iw-kpi-label">Resolved Complaints</div>
            <div className="iw-kpi-value" style={{ color: 'var(--status-resolved-fg)' }}>
              {stats.resolvedComplaints ?? 0}
            </div>
          </div>
          <span className="iw-kpi-icon"><CheckCircle2 size={19} aria-hidden="true" /></span>
        </div>
        <div className="iw-kpi-card">
          <div>
            <div className="iw-kpi-label">Critical Issues (Open)</div>
            <div className="iw-kpi-value" style={{ color: 'var(--status-critical-fg)' }}>
              {stats.criticalComplaints ?? 0}
            </div>
          </div>
          <span className="iw-kpi-icon"><AlertOctagon size={19} aria-hidden="true" /></span>
        </div>
        <div className="iw-kpi-card">
          <div>
            <div className="iw-kpi-label">Resolution Rate</div>
            <div className="iw-kpi-value">{stats.resolutionRate ?? 0}%</div>
          </div>
          <span className="iw-kpi-icon"><Gauge size={19} aria-hidden="true" /></span>
        </div>
        <div className="iw-kpi-card">
          <div>
            <div className="iw-kpi-label">Avg Resolution Time</div>
            <div className="iw-kpi-value">{stats.avgResolutionHours ?? 0}h</div>
          </div>
          <span className="iw-kpi-icon"><CalendarClock size={19} aria-hidden="true" /></span>
        </div>
        <div className="iw-kpi-card">
          <div>
            <div className="iw-kpi-label">Received Today</div>
            <div className="iw-kpi-value">{stats.complaintsToday ?? 0}</div>
          </div>
          <span className="iw-kpi-icon"><Activity size={19} aria-hidden="true" /></span>
        </div>
      </div>

      {/* Charts */}
      <div className="iw-grid-2" style={{ marginBottom: '1.5rem' }}>
        <section className="iw-card" aria-label="Monthly complaint trends">
          <div className="iw-card-header">
            <h2 style={{ fontSize: '1.0625rem' }}>Monthly Complaint Trends</h2>
            <Link to="/admin/analytics" style={{ fontSize: '0.84rem', fontWeight: 600 }}>Full Analytics</Link>
          </div>
          <div style={{ width: '100%', height: 270 }}>
            <ResponsiveContainer>
              <BarChart data={analytics?.monthlyTrends || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="month" fontSize={12} />
                <YAxis allowDecimals={false} fontSize={12} />
                <Tooltip />
                <Legend />
                <Bar dataKey="total" name="Total Reported" fill="#1E3A5F" radius={[4, 4, 0, 0]} />
                <Bar dataKey="resolved" name="Resolved" fill="#0D9488" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="iw-card" aria-label="Status distribution">
          <div className="iw-card-header">
            <h2 style={{ fontSize: '1.0625rem' }}>Complaints by Status</h2>
          </div>
          {statusPieData.length === 0 ? (
            <p className="iw-muted" style={{ textAlign: 'center', paddingBlock: '3rem' }}>No complaint records yet.</p>
          ) : (
            <div style={{ width: '100%', height: 270 }}>
              <ResponsiveContainer>
                <PieChart>
                  <Pie
                    data={statusPieData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={56}
                    outerRadius={90}
                    paddingAngle={3}
                    label={({ name, value }) => `${name}: ${value}`}
                  >
                    {statusPieData.map((item) => (
                      <Cell key={item.rawStatus} fill={STATUS_COLORS[item.rawStatus] || '#64748B'} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>

      {/* Critical Open Issues */}
      <section className="iw-card" aria-label="Critical active issues">
        <div className="iw-card-header">
          <h2 style={{ fontSize: '1.0625rem' }}>Active Critical Issues</h2>
          <Link to="/admin/complaints/critical" style={{ fontSize: '0.84rem', fontWeight: 600 }}>
            View all critical
          </Link>
        </div>
        {recentCritical.length === 0 ? (
          <p className="iw-muted">There are currently no unresolved critical complaints.</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.625rem' }}>
            {recentCritical.map((item) => (
              <div
                key={item.id}
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '0.75rem',
                  padding: '0.75rem',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid #fecaca',
                  backgroundColor: '#fffafa',
                }}
              >
                <div>
                  <span className="iw-mono" style={{ fontWeight: 700, fontSize: '0.8rem', color: 'var(--color-primary)' }}>
                    {item.trackingId}
                  </span>{' '}
                  <Link to={`/admin/complaints/${item.id}`} style={{ fontWeight: 600 }}>
                    {item.title}
                  </Link>
                  <div className="iw-muted" style={{ fontSize: '0.8rem' }}>
                    {item.category?.name} &bull; {item.locality}, {item.city} &bull; {formatDateTime(item.createdAt)}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                  <PriorityBadge priority={item.priority} />
                  <StatusBadge status={item.status} />
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

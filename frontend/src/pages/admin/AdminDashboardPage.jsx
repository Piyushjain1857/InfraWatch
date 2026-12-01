import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertOctagon,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  CopyCheck,
  FileText,
  Gauge,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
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
import { api, getApiErrorMessage } from '../../services/api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { ErrorBanner, LoadingSkeleton } from '../../components/FeedbackStates.jsx';
import { formatDateTime, LifecycleBadge, PriorityBadge, SlaBadge } from '../../components/StatusBadge.jsx';

const STATUS_COLORS = {
  PENDING: '#D97706',
  IN_PROGRESS: '#2563EB',
  RESOLVED: '#16A34A',
};

export function AdminDashboardPage({ readOnly = false }) {
  const { user } = useAuth();
  const base = readOnly ? '/auditor' : '/admin';

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['admin-dashboard', user?.role, user?.departmentId],
    queryFn: async () => {
      const [dashRes, analyticsRes] = await Promise.all([
        api.get('/admin/dashboard'),
        api.get('/admin/analytics'),
      ]);
      return {
        dashboard: dashRes.data?.data || {},
        analytics: analyticsRes.data?.data || {},
      };
    },
  });

  if (isLoading) return <LoadingSkeleton rows={5} height={74} />;
  if (error) return <ErrorBanner message={getApiErrorMessage(error, 'Failed to load command center.')} onRetry={refetch} />;

  const stats = data?.dashboard?.stats || {};
  const recentCritical = data?.dashboard?.recentCritical || [];
  const liveFeed = data?.dashboard?.liveFeed || [];
  const analytics = data?.analytics || {};

  const statusPieData = (analytics.byStatus || [])
    .filter((s) => s.count > 0)
    .map((s) => ({
      name: s.status.replace('_', ' '),
      rawStatus: s.status,
      value: s.count,
    }));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}>
        <div>
          <h1>{readOnly ? 'Compliance & Audit Overview' : 'Smart City Command Center'}</h1>
          <p className="iw-muted">
            Live database-backed infrastructure telemetry, SLA compliance monitoring, and active dispatch operations.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.625rem', flexWrap: 'wrap' }}>
          <Link to={`${base}/complaints`} className="iw-btn iw-btn--primary iw-btn--sm">
            {readOnly ? 'Review Timelines' : 'Manage Incidents'}
          </Link>
          {!readOnly && (
            <Link to="/admin/map" className="iw-btn iw-btn--secondary iw-btn--sm">
              GIS Command Map
            </Link>
          )}
        </div>
      </div>

      {/* Command Center KPI Grid */}
      <div className="iw-kpi-grid" style={{ marginBottom: 0 }}>
        <div className="iw-kpi-card">
          <div>
            <div className="iw-kpi-label">Active Incidents</div>
            <div className="iw-kpi-value">{stats.activeIncidents ?? 0}</div>
            <div className="iw-kpi-sub">{stats.totalComplaints ?? 0} total logged</div>
          </div>
          <span className="iw-kpi-icon"><FileText size={18} aria-hidden="true" /></span>
        </div>
        <div className="iw-kpi-card">
          <div>
            <div className="iw-kpi-label">Critical (Open)</div>
            <div className="iw-kpi-value" style={{ color: 'var(--status-critical-fg)' }}>{stats.criticalComplaints ?? 0}</div>
            <div className="iw-kpi-sub">{stats.complaintsToday ?? 0} received today</div>
          </div>
          <span className="iw-kpi-icon"><AlertOctagon size={18} aria-hidden="true" /></span>
        </div>
        <div className="iw-kpi-card">
          <div>
            <div className="iw-kpi-label">Overdue SLA</div>
            <div className="iw-kpi-value" style={{ color: stats.overdueComplaints > 0 ? 'var(--status-critical-fg)' : 'inherit' }}>
              {stats.overdueComplaints ?? 0}
            </div>
            <div className="iw-kpi-sub">{stats.slaComplianceRate ?? 100}% SLA compliance</div>
          </div>
          <span className="iw-kpi-icon"><ShieldAlert size={18} aria-hidden="true" /></span>
        </div>
        <div className="iw-kpi-card">
          <div>
            <div className="iw-kpi-label">Active Repair Teams</div>
            <div className="iw-kpi-value">{stats.activeWorkOrdersCount ?? 0}</div>
            <div className="iw-kpi-sub">{stats.activeFieldWorkersCount ?? 0} active field staff</div>
          </div>
          <span className="iw-kpi-icon"><ClipboardList size={18} aria-hidden="true" /></span>
        </div>
        <div className="iw-kpi-card">
          <div>
            <div className="iw-kpi-label">Resolution Rate</div>
            <div className="iw-kpi-value" style={{ color: 'var(--status-resolved-fg)' }}>{stats.resolutionRate ?? 0}%</div>
            <div className="iw-kpi-sub">{stats.resolvedComplaints ?? 0} resolved</div>
          </div>
          <span className="iw-kpi-icon"><CheckCircle2 size={18} aria-hidden="true" /></span>
        </div>
        <div className="iw-kpi-card">
          <div>
            <div className="iw-kpi-label">Avg Resolution</div>
            <div className="iw-kpi-value">{stats.avgResolutionHours ?? 0}h</div>
            <div className="iw-kpi-sub">Mean time to close</div>
          </div>
          <span className="iw-kpi-icon"><CalendarClock size={18} aria-hidden="true" /></span>
        </div>
        <div className="iw-kpi-card">
          <div>
            <div className="iw-kpi-label">Pending Duplicates</div>
            <div className="iw-kpi-value">{stats.pendingDuplicatesCount ?? 0}</div>
            <div className="iw-kpi-sub">Awaiting review</div>
          </div>
          <span className="iw-kpi-icon"><CopyCheck size={18} aria-hidden="true" /></span>
        </div>
        <div className="iw-kpi-card">
          <div>
            <div className="iw-kpi-label">Pending AI Reviews</div>
            <div className="iw-kpi-value">{stats.pendingAiReviewsCount ?? 0}</div>
            <div className="iw-kpi-sub">Human gate required</div>
          </div>
          <span className="iw-kpi-icon"><Gauge size={18} aria-hidden="true" /></span>
        </div>
      </div>

      {/* Charts */}
      <div className="iw-grid-2">
        <section className="iw-card" aria-label="Monthly complaint trends">
          <div className="iw-card-header">
            <h2 style={{ fontSize: '1.05rem' }}>Monthly Complaint & SLA Trends</h2>
            <Link to={`${base}/analytics`} style={{ fontSize: '0.84rem', fontWeight: 600 }}>Full Analytics</Link>
          </div>
          <div style={{ width: '100%', height: 270 }}>
            <ResponsiveContainer>
              <BarChart data={analytics.monthlyTrends || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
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
            <h2 style={{ fontSize: '1.05rem' }}>Incidents by Citizen Status</h2>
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

      {/* Live Feed & Critical Alerts */}
      <div className="iw-grid-2">
        <section className="iw-card" aria-label="Critical active issues">
          <div className="iw-card-header">
            <h2 style={{ fontSize: '1.05rem' }}>Active Critical Incidents</h2>
            {!readOnly && (
              <Link to="/admin/complaints/critical" style={{ fontSize: '0.84rem', fontWeight: 600 }}>View all critical</Link>
            )}
          </div>
          {recentCritical.length === 0 ? (
            <p className="iw-muted">No unresolved critical incidents.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.625rem' }}>
              {recentCritical.map((item) => (
                <div key={item.id} style={{ padding: '0.75rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--status-critical-border)', backgroundColor: 'var(--status-critical-bg)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                  <div>
                    <span className="iw-mono" style={{ fontWeight: 700, fontSize: '0.8rem' }}>{item.trackingId}</span>{' '}
                    <Link to={`${base}/complaints/${item.id}`} style={{ fontWeight: 600 }}>{item.title}</Link>
                    <div className="iw-muted" style={{ fontSize: '0.78rem' }}>
                      {item.category?.name} &bull; {item.locality}, {item.city}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                    <SlaBadge slaDueAt={item.slaDueAt} status={item.status} />
                    <LifecycleBadge lifecycleStatus={item.lifecycleStatus} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="iw-card" aria-label="Live operational feed">
          <div className="iw-card-header">
            <h2 style={{ fontSize: '1.05rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <Activity size={17} aria-hidden="true" />
              <span>Live Incident Activity Feed</span>
            </h2>
            <button type="button" className="iw-btn iw-btn--ghost iw-btn--sm" onClick={() => refetch()}>
              <RefreshCw size={14} aria-hidden="true" />
              <span>Refresh</span>
            </button>
          </div>
          {liveFeed.length === 0 ? (
            <p className="iw-muted">No recent complaint activity.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              {liveFeed.map((item) => (
                <div key={item.id} style={{ padding: '0.625rem 0.75rem', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <div>
                    <Link to={`${base}/complaints/${item.id}`} className="iw-mono" style={{ fontWeight: 700, fontSize: '0.8rem' }}>
                      {item.trackingId}
                    </Link>{' '}
                    <span style={{ fontWeight: 600, fontSize: '0.85rem' }}>{item.title}</span>
                    <div className="iw-muted" style={{ fontSize: '0.75rem' }}>
                      {item.city} &bull; Score {item.priorityScore}/100 &bull; {formatDateTime(item.updatedAt)}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '0.35rem', alignItems: 'center' }}>
                    <PriorityBadge priority={item.priority} />
                    <LifecycleBadge lifecycleStatus={item.lifecycleStatus} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

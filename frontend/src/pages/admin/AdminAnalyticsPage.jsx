import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api, getApiErrorMessage } from '../../services/api.js';
import { ErrorBanner, LoadingSkeleton } from '../../components/FeedbackStates.jsx';

const STATUS_COLORS = {
  PENDING: '#D97706',
  IN_PROGRESS: '#2563EB',
  RESOLVED: '#16A34A',
};

export function AdminAnalyticsPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadAnalytics = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/admin/analytics');
      setData(res.data?.data || null);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load analytics data.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAnalytics();
  }, []);

  if (loading) return <LoadingSkeleton rows={5} height={110} />;
  if (error) return <ErrorBanner message={error} onRetry={loadAnalytics} />;

  const statusData = (data?.byStatus || [])
    .filter((s) => s.count > 0)
    .map((s) => ({ name: s.status.replace('_', ' '), status: s.status, value: s.count }));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div>
        <h1>Infrastructure Analytics</h1>
        <p className="iw-muted">Trends, departmental throughput, geographic concentrations, and resolution times.</p>
      </div>

      <div className="iw-grid-2">
        <section className="iw-card">
          <h2 style={{ fontSize: '1.0625rem', marginBottom: '0.75rem' }}>Monthly Complaint Trends</h2>
          <div style={{ width: '100%', height: 280 }}>
            <ResponsiveContainer>
              <BarChart data={data?.monthlyTrends || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="month" fontSize={12} />
                <YAxis allowDecimals={false} fontSize={12} />
                <Tooltip />
                <Legend />
                <Bar dataKey="total" name="Total" fill="#1E3A5F" />
                <Bar dataKey="inProgress" name="In Progress" fill="#2563EB" />
                <Bar dataKey="resolved" name="Resolved" fill="#0D9488" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="iw-card">
          <h2 style={{ fontSize: '1.0625rem', marginBottom: '0.75rem' }}>Resolution Performance Over Time</h2>
          <div style={{ width: '100%', height: 280 }}>
            <ResponsiveContainer>
              <LineChart data={data?.monthlyTrends || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="month" fontSize={12} />
                <YAxis fontSize={12} />
                <Tooltip />
                <Legend />
                <Line type="monotone" dataKey="resolutionRate" name="Resolution Rate (%)" stroke="#0D9488" strokeWidth={2} />
                <Line type="monotone" dataKey="avgResolutionHours" name="Avg Resolution (hrs)" stroke="#1E3A5F" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="iw-card">
          <h2 style={{ fontSize: '1.0625rem', marginBottom: '0.75rem' }}>Complaints by Category</h2>
          <div style={{ width: '100%', height: 300 }}>
            <ResponsiveContainer>
              <BarChart data={(data?.byCategory || []).filter((c) => c.total > 0)} layout="vertical" margin={{ left: 30 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis type="number" allowDecimals={false} fontSize={12} />
                <YAxis dataKey="category" type="category" width={145} fontSize={11} />
                <Tooltip />
                <Legend />
                <Bar dataKey="total" name="Total" fill="#1E3A5F" />
                <Bar dataKey="resolved" name="Resolved" fill="#0D9488" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="iw-card">
          <h2 style={{ fontSize: '1.0625rem', marginBottom: '0.75rem' }}>Complaints by Priority & Status</h2>
          <div style={{ width: '100%', height: 150, marginBottom: '0.5rem' }}>
            <ResponsiveContainer>
              <BarChart data={data?.byPriority || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="priority" fontSize={12} />
                <YAxis allowDecimals={false} fontSize={12} />
                <Tooltip />
                <Bar dataKey="count" name="Complaints" fill="#1E3A5F" />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div style={{ width: '100%', height: 150 }}>
            <ResponsiveContainer>
              <PieChart>
                <Pie data={statusData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={56} label>
                  {statusData.map((item) => (
                    <Cell key={item.status} fill={STATUS_COLORS[item.status] || '#64748B'} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="iw-card">
          <h2 style={{ fontSize: '1.0625rem', marginBottom: '0.75rem' }}>Department-Wise Performance</h2>
          <div style={{ width: '100%', height: 280 }}>
            <ResponsiveContainer>
              <BarChart data={data?.byDepartment || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="department" fontSize={10} interval={0} angle={-15} textAnchor="end" height={60} />
                <YAxis allowDecimals={false} fontSize={12} />
                <Tooltip />
                <Legend />
                <Bar dataKey="pending" name="Pending" stackId="a" fill="#D97706" />
                <Bar dataKey="inProgress" name="In Progress" stackId="a" fill="#2563EB" />
                <Bar dataKey="resolved" name="Resolved" stackId="a" fill="#16A34A" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="iw-card">
          <h2 style={{ fontSize: '1.0625rem', marginBottom: '0.75rem' }}>Geographic Distribution (Top Cities)</h2>
          <div style={{ width: '100%', height: 280 }}>
            <ResponsiveContainer>
              <BarChart data={data?.byCity || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="city" fontSize={12} />
                <YAxis allowDecimals={false} fontSize={12} />
                <Tooltip />
                <Bar dataKey="count" name="Complaints" fill="#0D9488" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="iw-card">
          <h2 style={{ fontSize: '1.0625rem', marginBottom: '0.75rem' }}>Ward-Wise Comparison</h2>
          <div style={{ width: '100%', height: 280 }}>
            <ResponsiveContainer>
              <BarChart data={data?.byWard || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="ward" fontSize={11} interval={0} angle={-15} textAnchor="end" height={55} />
                <YAxis allowDecimals={false} fontSize={12} />
                <Tooltip />
                <Legend />
                <Bar dataKey="total" name="Total" fill="#1E3A5F" />
                <Bar dataKey="resolved" name="Resolved" fill="#16A34A" />
                <Bar dataKey="critical" name="Critical" fill="#DC2626" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="iw-card">
          <h2 style={{ fontSize: '1.0625rem', marginBottom: '0.75rem' }}>SLA Compliance Rate by Department (%)</h2>
          <div style={{ width: '100%', height: 280 }}>
            <ResponsiveContainer>
              <BarChart data={data?.byDepartment || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="department" fontSize={10} interval={0} angle={-15} textAnchor="end" height={60} />
                <YAxis domain={[0, 100]} fontSize={12} />
                <Tooltip />
                <Legend />
                <Bar dataKey="slaComplianceRate" name="SLA Compliance (%)" fill="#0D9488" />
                <Bar dataKey="avgResolutionHours" name="Avg Resolution (hrs)" fill="#D97706" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>
    </div>
  );
}

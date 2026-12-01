import { useQuery } from '@tanstack/react-query';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api, getApiErrorMessage } from '../../services/api.js';
import { ErrorBanner, LoadingSkeleton } from '../../components/FeedbackStates.jsx';

export function PublicTransparencyPage() {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['public-transparency'],
    queryFn: async () => {
      const [statsRes, transRes] = await Promise.all([
        api.get('/public/stats'),
        api.get('/public/transparency'),
      ]);
      return {
        stats: statsRes.data?.data?.stats || {},
        recentResolved: statsRes.data?.data?.recentResolved || [],
        ...transRes.data?.data,
      };
    },
  });

  if (isLoading) {
    return (
      <div className="iw-container" style={{ paddingBlock: '2.5rem' }}>
        <LoadingSkeleton rows={5} height={74} />
      </div>
    );
  }

  if (error) {
    return (
      <div className="iw-container" style={{ paddingBlock: '2.5rem' }}>
        <ErrorBanner message={getApiErrorMessage(error)} onRetry={refetch} />
      </div>
    );
  }

  const s = data?.stats || {};

  return (
    <div className="iw-container" style={{ paddingBlock: '2.5rem', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      <div>
        <h1>Public Transparency Portal</h1>
        <p className="iw-muted">
          Privacy-safe civic infrastructure metrics, ward performance, and SLA compliance indicators. Citizen personal details and sensitive photos are strictly excluded.
        </p>
      </div>

      <div className="iw-kpi-grid" style={{ marginBottom: 0 }}>
        <div className="iw-kpi-card">
          <div>
            <div className="iw-kpi-label">Total Complaints Received</div>
            <div className="iw-kpi-value">{s.totalComplaints ?? 0}</div>
          </div>
        </div>
        <div className="iw-kpi-card">
          <div>
            <div className="iw-kpi-label">Resolved Complaints</div>
            <div className="iw-kpi-value" style={{ color: 'var(--status-resolved-fg)' }}>{s.resolvedComplaints ?? 0}</div>
          </div>
        </div>
        <div className="iw-kpi-card">
          <div>
            <div className="iw-kpi-label">City-Wide Resolution Rate</div>
            <div className="iw-kpi-value">{s.resolutionRate ?? 0}%</div>
          </div>
        </div>
        <div className="iw-kpi-card">
          <div>
            <div className="iw-kpi-label">Average Resolution Time</div>
            <div className="iw-kpi-value">{s.avgResolutionHours ?? 0}h</div>
          </div>
        </div>
      </div>

      <div className="iw-grid-2">
        <section className="iw-card">
          <h2 style={{ fontSize: '1.0625rem', marginBottom: '0.875rem' }}>Category Distribution</h2>
          <div style={{ width: '100%', height: 280 }}>
            <ResponsiveContainer>
              <BarChart data={(data?.categoryDistribution || []).filter((c) => c.total > 0)}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                <XAxis dataKey="name" fontSize={11} />
                <YAxis allowDecimals={false} fontSize={11} />
                <Tooltip />
                <Bar dataKey="total" name="Total" fill="#1E3A5F" radius={[4, 4, 0, 0]} />
                <Bar dataKey="resolved" name="Resolved" fill="#0D9488" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="iw-card">
          <h2 style={{ fontSize: '1.0625rem', marginBottom: '0.875rem' }}>Department SLA Performance</h2>
          <div className="iw-table-region">
            <table className="iw-table">
              <thead>
                <tr>
                  <th scope="col">Department</th>
                  <th scope="col">Total</th>
                  <th scope="col">Resolved</th>
                  <th scope="col">SLA Compliance</th>
                </tr>
              </thead>
              <tbody>
                {(data?.departmentPerformance || []).map((d) => (
                  <tr key={d.id}>
                    <td>{d.name}</td>
                    <td>{d.total}</td>
                    <td>{d.resolved}</td>
                    <td className="iw-mono">{d.slaComplianceRate}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <div className="iw-grid-2">
        <section className="iw-card">
          <h2 style={{ fontSize: '1.0625rem', marginBottom: '0.875rem' }}>Ward-Level Performance</h2>
          {!(data?.wardPerformance || []).length ? (
            <p className="iw-muted">No wards configured yet.</p>
          ) : (
            <div className="iw-table-region">
              <table className="iw-table">
                <thead>
                  <tr>
                    <th scope="col">Ward</th>
                    <th scope="col">Total</th>
                    <th scope="col">Resolved</th>
                    <th scope="col">Rate</th>
                  </tr>
                </thead>
                <tbody>
                  {data.wardPerformance.map((w) => (
                    <tr key={w.id}>
                      <td>{w.name}</td>
                      <td>{w.total}</td>
                      <td>{w.resolved}</td>
                      <td className="iw-mono">{w.resolutionRate}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="iw-card">
          <h2 style={{ fontSize: '1.0625rem', marginBottom: '0.875rem' }}>Public Infrastructure Hotspots (Generalized)</h2>
          {!(data?.hotspots || []).length ? (
            <p className="iw-muted">No recurring geographic hotspots detected yet.</p>
          ) : (
            <div className="iw-table-region">
              <table className="iw-table">
                <thead>
                  <tr>
                    <th scope="col">Area</th>
                    <th scope="col">Incidents</th>
                    <th scope="col">Open</th>
                    <th scope="col">Critical</th>
                  </tr>
                </thead>
                <tbody>
                  {data.hotspots.slice(0, 8).map((h, i) => (
                    <tr key={i}>
                      <td>{h.locality || h.city || 'Sector Cluster'}</td>
                      <td className="iw-mono">{h.incidentCount}</td>
                      <td className="iw-mono">{h.openCount}</td>
                      <td className="iw-mono">{h.criticalCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

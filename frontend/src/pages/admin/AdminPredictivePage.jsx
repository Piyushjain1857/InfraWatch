import { useQuery } from '@tanstack/react-query';
import { Bot } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api, getApiErrorMessage } from '../../services/api.js';
import { ErrorBanner, LoadingSkeleton } from '../../components/FeedbackStates.jsx';

export function AdminPredictivePage() {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['predictive-maintenance'],
    queryFn: async () => {
      const res = await api.get('/ai/predictive-maintenance');
      return res.data?.data || {};
    },
  });

  if (isLoading) return <LoadingSkeleton rows={5} height={74} />;
  if (error) return <ErrorBanner message={getApiErrorMessage(error)} onRetry={refetch} />;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div>
        <h1>Predictive Maintenance Intelligence</h1>
        <p className="iw-muted">{data?.methodologyNote}</p>
      </div>

      {data?.aiNarrative && (
        <section className="iw-alert iw-alert--info" style={{ flexDirection: 'column', gap: '0.4rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <Bot size={17} aria-hidden="true" />
            <strong>Maintenance Risk Summary ({data.aiPowered ? 'Gemini Assisted' : 'Rule-Based Observation'})</strong>
          </div>
          <p style={{ whiteSpace: 'pre-wrap', fontSize: '0.88rem' }}>{data.aiNarrative}</p>
        </section>
      )}

      <div className="iw-grid-2">
        <section className="iw-card">
          <h2 style={{ fontSize: '1.05rem', marginBottom: '0.875rem' }}>180-Day Incident & Breach Patterns</h2>
          <div style={{ width: '100%', height: 260 }}>
            <ResponsiveContainer>
              <BarChart data={data?.seasonalTrends || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                <XAxis dataKey="month" fontSize={12} />
                <YAxis allowDecimals={false} fontSize={12} />
                <Tooltip />
                <Bar dataKey="total" name="Observed Complaints" fill="#1E3A5F" radius={[4, 4, 0, 0]} />
                <Bar dataKey="breached" name="SLA Breaches" fill="#DC2626" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="iw-card">
          <h2 style={{ fontSize: '1.05rem', marginBottom: '0.875rem' }}>Department Workload Pressure Index</h2>
          <div className="iw-table-region">
            <table className="iw-table">
              <thead>
                <tr>
                  <th scope="col">Department</th>
                  <th scope="col">Open</th>
                  <th scope="col">Breached</th>
                  <th scope="col">Pressure Index</th>
                </tr>
              </thead>
              <tbody>
                {(data?.departmentPressure || []).map((d) => (
                  <tr key={d.departmentId}>
                    <td>{d.departmentName}</td>
                    <td className="iw-mono">{d.openCount}</td>
                    <td className="iw-mono">{d.breachedCount}</td>
                    <td className="iw-mono"><strong>{d.pressureIndex}/100</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <section className="iw-card">
        <h2 style={{ fontSize: '1.05rem', marginBottom: '0.875rem' }}>At-Risk Infrastructure Assets (Observed Factors)</h2>
        <div className="iw-table-region">
          <table className="iw-table iw-table--responsive">
            <thead>
              <tr>
                <th scope="col">Asset</th>
                <th scope="col">Condition</th>
                <th scope="col">180d Complaints</th>
                <th scope="col">Risk Score</th>
                <th scope="col">Observation Reasons</th>
                <th scope="col">Recommended Inspection</th>
              </tr>
            </thead>
            <tbody>
              {(data?.atRiskAssets || []).map((a) => (
                <tr key={a.id}>
                  <td data-label="Asset"><span className="iw-mono">{a.assetCode}</span><div style={{ fontWeight: 600 }}>{a.name}</div></td>
                  <td data-label="Condition">{a.condition}</td>
                  <td data-label="Complaints" className="iw-mono">{a.historicalComplaints180d} ({a.openComplaints} open)</td>
                  <td data-label="Risk">
                    <span className={a.riskLevel === 'CRITICAL' ? 'iw-badge iw-badge--critical' : a.riskLevel === 'HIGH' ? 'iw-badge iw-badge--high' : 'iw-badge iw-badge--medium'}>
                      {a.riskScore}/100 ({a.riskLevel})
                    </span>
                  </td>
                  <td data-label="Reasons" style={{ fontSize: '0.78rem' }}>{a.observationReasons?.join('; ')}</td>
                  <td data-label="Action" style={{ fontSize: '0.8rem' }}>{a.recommendedAction}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

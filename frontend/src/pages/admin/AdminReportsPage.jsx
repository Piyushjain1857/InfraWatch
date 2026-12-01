import { useEffect, useState } from 'react';
import { Download, FileText, Printer, RefreshCw } from 'lucide-react';
import { api, getApiErrorMessage } from '../../services/api.js';
import { useToast } from '../../context/ToastContext.jsx';
import { ErrorBanner, LoadingSkeleton } from '../../components/FeedbackStates.jsx';

const REPORT_TYPES = [
  { value: 'daily', label: 'Daily Infrastructure Report' },
  { value: 'weekly', label: 'Weekly Operational Report' },
  { value: 'monthly', label: 'Monthly City Performance Report' },
  { value: 'department', label: 'Department Performance Report' },
  { value: 'sla', label: 'SLA Compliance Report' },
  { value: 'critical', label: 'Critical Incident Report' },
  { value: 'asset', label: 'Asset Maintenance Report' },
  { value: 'geographic', label: 'Geographic Issue Summary' },
];

export function AdminReportsPage() {
  const { addToast } = useToast();
  const [departments, setDepartments] = useState([]);
  const [reportType, setReportType] = useState('weekly');
  const [departmentId, setDepartmentId] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/departments').then((res) => setDepartments(res.data?.data?.departments || [])).catch(() => {});
  }, []);

  const buildParams = () => ({
    reportType,
    ...(departmentId ? { departmentId } : {}),
    ...(dateFrom ? { dateFrom } : {}),
    ...(dateTo ? { dateTo } : {}),
  });

  const handleGenerate = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/reports/preview', { params: buildParams() });
      setReport(res.data?.data?.report || null);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Unable to generate report preview.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    api
      .get('/reports/preview', { params: { reportType } })
      .then((res) => {
        if (active) setReport(res.data?.data?.report || null);
      })
      .catch((err) => {
        if (active) setError(getApiErrorMessage(err, 'Unable to generate report preview.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reportType]);

  const handleDownload = async (format) => {
    try {
      const res = await api.get(`/reports/${format}`, {
        params: buildParams(),
        responseType: 'blob',
      });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `infrawatch-${reportType}-${new Date().toISOString().slice(0, 10)}.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      addToast(getApiErrorMessage(err, `Failed to export ${format.toUpperCase()} report.`), { variant: 'error' });
    }
  };

  return (
    <div>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', marginBottom: '1.25rem' }} className="iw-no-print">
        <div>
          <h1>Operational & Compliance Reporting</h1>
          <p className="iw-muted">Generate scoped operational reports with CSV, PDF, print layouts, and Gemini executive summaries.</p>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button type="button" className="iw-btn iw-btn--secondary iw-btn--sm" onClick={() => handleDownload('csv')}>
            <Download size={15} aria-hidden="true" />
            <span>Export CSV</span>
          </button>
          <button type="button" className="iw-btn iw-btn--primary iw-btn--sm" onClick={() => handleDownload('pdf')}>
            <FileText size={15} aria-hidden="true" />
            <span>Export PDF</span>
          </button>
          <button type="button" className="iw-btn iw-btn--secondary iw-btn--sm" onClick={() => window.print()}>
            <Printer size={15} aria-hidden="true" />
            <span>Print</span>
          </button>
        </div>
      </div>

      <div className="iw-filter-bar iw-no-print">
        <div className="iw-field">
          <label htmlFor="rep-type" className="iw-label">Report Type</label>
          <select id="rep-type" className="iw-select" value={reportType} onChange={(e) => setReportType(e.target.value)}>
            {REPORT_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </div>
        <div className="iw-field">
          <label htmlFor="rep-dept" className="iw-label">Department</label>
          <select id="rep-dept" className="iw-select" value={departmentId} onChange={(e) => setDepartmentId(e.target.value)}>
            <option value="">All Authorized Departments</option>
            {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </div>
        <div className="iw-field">
          <label htmlFor="rep-from" className="iw-label">From Date</label>
          <input id="rep-from" type="date" className="iw-input" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
        </div>
        <div className="iw-field">
          <label htmlFor="rep-to" className="iw-label">To Date</label>
          <input id="rep-to" type="date" className="iw-input" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
        </div>
        <button type="button" className="iw-btn iw-btn--primary" onClick={handleGenerate} disabled={loading}>
          <RefreshCw size={15} aria-hidden="true" />
          <span>{loading ? 'Generating...' : 'Generate'}</span>
        </button>
      </div>

      {error && <ErrorBanner message={error} onRetry={handleGenerate} />}
      {loading && <LoadingSkeleton rows={4} height={64} />}

      {!loading && report && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <section className="iw-card">
            <h2 style={{ fontSize: '1.15rem', marginBottom: '0.25rem' }}>{report.title}</h2>
            <div className="iw-muted" style={{ fontSize: '0.8rem', marginBottom: '0.875rem' }}>
              Generated: {report.generatedAt} &bull; Coverage: {report.coverage?.from?.slice(0, 10)} to {report.coverage?.to?.slice(0, 10)}
            </div>

            {report.executiveSummary && (
              <div className="iw-alert iw-alert--info" style={{ marginBottom: '1rem', flexDirection: 'column', gap: '0.25rem' }}>
                <strong style={{ fontSize: '0.82rem' }}>Executive Summary</strong>
                <p style={{ fontSize: '0.875rem' }}>{report.executiveSummary}</p>
              </div>
            )}

            <div className="iw-kpi-grid" style={{ marginBottom: 0 }}>
              {Object.entries(report.summary || {}).map(([k, v]) => (
                <div key={k} className="iw-kpi-card">
                  <div>
                    <div className="iw-kpi-label">{k.replace(/([A-Z])/g, ' $1')}</div>
                    <div className="iw-kpi-value">{v}</div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <div className="iw-table-region">
            <table className="iw-table">
              <thead>
                <tr>
                  {report.rows?.[0] &&
                    Object.keys(report.rows[0]).map((col) => <th key={col} scope="col">{col}</th>)}
                </tr>
              </thead>
              <tbody>
                {(report.rows || []).slice(0, 50).map((row, idx) => (
                  <tr key={idx}>
                    {Object.values(row).map((val, j) => (
                      <td key={j}>{String(val)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

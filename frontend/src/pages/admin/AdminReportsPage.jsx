import { useEffect, useState } from 'react';
import { Download, FileSpreadsheet } from 'lucide-react';
import { api, getApiErrorMessage } from '../../services/api.js';
import { useToast } from '../../context/ToastContext.jsx';

export function AdminReportsPage() {
  const { addToast } = useToast();
  const [categories, setCategories] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [exporting, setExporting] = useState(false);
  const [filters, setFilters] = useState({
    status: '',
    priority: '',
    categoryId: '',
    departmentId: '',
    city: '',
    dateFrom: '',
    dateTo: '',
  });

  useEffect(() => {
    Promise.all([api.get('/categories'), api.get('/departments')])
      .then(([cRes, dRes]) => {
        setCategories(cRes.data?.data?.categories || []);
        setDepartments(dRes.data?.data?.departments || []);
      })
      .catch(() => {});
  }, []);

  const handleDownload = async (e) => {
    e.preventDefault();
    setExporting(true);
    try {
      const params = {};
      Object.entries(filters).forEach(([k, v]) => {
        if (v) params[k] = v;
      });
      const res = await api.get('/admin/reports/export', {
        params,
        responseType: 'blob',
      });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `infrawatch-complaints-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      addToast('CSV report exported successfully.', { variant: 'success' });
    } catch (err) {
      addToast(getApiErrorMessage(err, 'Failed to download CSV report.'), { variant: 'error' });
    } finally {
      setExporting(false);
    }
  };

  return (
    <div style={{ maxWidth: '820px', marginInline: 'auto' }}>
      <div style={{ marginBottom: '1.25rem' }}>
        <h1>Complaint Reports & CSV Export</h1>
        <p className="iw-muted">
          Generate audit-ready CSV exports filtered by status, priority, department, category, city, or date range.
        </p>
      </div>

      <section className="iw-card">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem', marginBottom: '1rem' }}>
          <FileSpreadsheet size={20} color="var(--color-primary)" aria-hidden="true" />
          <h2 style={{ fontSize: '1.125rem' }}>Export Configuration</h2>
        </div>

        <form className="iw-form" onSubmit={handleDownload}>
          <div className="iw-field-grid">
            <div className="iw-field">
              <label htmlFor="rep-status" className="iw-label">Status</label>
              <select
                id="rep-status"
                className="iw-select"
                value={filters.status}
                onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value }))}
              >
                <option value="">All Statuses</option>
                <option value="PENDING">Pending</option>
                <option value="IN_PROGRESS">In Progress</option>
                <option value="RESOLVED">Resolved</option>
              </select>
            </div>
            <div className="iw-field">
              <label htmlFor="rep-pri" className="iw-label">Priority</label>
              <select
                id="rep-pri"
                className="iw-select"
                value={filters.priority}
                onChange={(e) => setFilters((f) => ({ ...f, priority: e.target.value }))}
              >
                <option value="">All Priorities</option>
                <option value="LOW">Low</option>
                <option value="MEDIUM">Medium</option>
                <option value="HIGH">High</option>
                <option value="CRITICAL">Critical</option>
              </select>
            </div>
            <div className="iw-field">
              <label htmlFor="rep-cat" className="iw-label">Category</label>
              <select
                id="rep-cat"
                className="iw-select"
                value={filters.categoryId}
                onChange={(e) => setFilters((f) => ({ ...f, categoryId: e.target.value }))}
              >
                <option value="">All Categories</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            <div className="iw-field">
              <label htmlFor="rep-dept" className="iw-label">Department</label>
              <select
                id="rep-dept"
                className="iw-select"
                value={filters.departmentId}
                onChange={(e) => setFilters((f) => ({ ...f, departmentId: e.target.value }))}
              >
                <option value="">All Departments</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            </div>
            <div className="iw-field">
              <label htmlFor="rep-city" className="iw-label">City</label>
              <input
                id="rep-city"
                type="text"
                className="iw-input"
                placeholder="Any city"
                value={filters.city}
                onChange={(e) => setFilters((f) => ({ ...f, city: e.target.value }))}
              />
            </div>
            <div className="iw-field">
              <label htmlFor="rep-from" className="iw-label">Date From</label>
              <input
                id="rep-from"
                type="date"
                className="iw-input"
                value={filters.dateFrom}
                onChange={(e) => setFilters((f) => ({ ...f, dateFrom: e.target.value }))}
              />
            </div>
            <div className="iw-field">
              <label htmlFor="rep-to" className="iw-label">Date To</label>
              <input
                id="rep-to"
                type="date"
                className="iw-input"
                value={filters.dateTo}
                onChange={(e) => setFilters((f) => ({ ...f, dateTo: e.target.value }))}
              />
            </div>
          </div>

          <div>
            <button type="submit" className="iw-btn iw-btn--primary" disabled={exporting}>
              <Download size={17} aria-hidden="true" />
              <span>{exporting ? 'Generating CSV...' : 'Download CSV Report'}</span>
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

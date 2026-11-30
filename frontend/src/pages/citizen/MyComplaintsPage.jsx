import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { PlusCircle } from 'lucide-react';
import { api, getApiErrorMessage } from '../../services/api.js';
import { useDebounce } from '../../hooks/useDebounce.js';
import { DataTable } from '../../components/DataTable.jsx';
import { ErrorBanner } from '../../components/FeedbackStates.jsx';
import { formatDate, PriorityBadge, StatusBadge } from '../../components/StatusBadge.jsx';

export function MyComplaintsPage({ historyMode = false }) {
  const [complaints, setComplaints] = useState([]);
  const [categories, setCategories] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 350);
  const [status, setStatus] = useState(historyMode ? 'RESOLVED' : '');
  const [categoryId, setCategoryId] = useState('');
  const [priority, setPriority] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    setStatus(historyMode ? 'RESOLVED' : '');
    setPage(1);
  }, [historyMode]);

  useEffect(() => {
    api.get('/categories').then((r) => setCategories(r.data?.data?.categories || [])).catch(() => {});
  }, []);

  const fetchList = useCallback(
    async (signal) => {
      setLoading(true);
      setError('');
      try {
        const res = await api.get('/complaints/my', {
          signal,
          params: {
            page,
            limit: 10,
            ...(debouncedSearch ? { search: debouncedSearch } : {}),
            ...(status ? { status } : {}),
            ...(categoryId ? { categoryId } : {}),
            ...(priority ? { priority } : {}),
          },
        });
        setComplaints(res.data?.data?.complaints || []);
        setPagination(res.data?.meta?.pagination || null);
      } catch (err) {
        const msg = getApiErrorMessage(err, 'Failed to load complaints.');
        if (msg) setError(msg);
      } finally {
        setLoading(false);
      }
    },
    [page, debouncedSearch, status, categoryId, priority]
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchList(controller.signal);
    return () => controller.abort();
  }, [fetchList]);

  const columns = [
    {
      key: 'trackingId',
      header: 'Tracking ID',
      render: (row) => (
        <Link to={`/citizen/complaints/${row.id}`} className="iw-mono" style={{ fontWeight: 700 }}>
          {row.trackingId}
        </Link>
      ),
    },
    {
      key: 'title',
      header: 'Complaint',
      render: (row) => (
        <div>
          <Link to={`/citizen/complaints/${row.id}`} style={{ fontWeight: 600, color: 'var(--color-text)' }}>
            {row.title}
          </Link>
          <div className="iw-muted" style={{ fontSize: '0.78rem' }}>
            {row.category?.name}
          </div>
        </div>
      ),
    },
    {
      key: 'location',
      header: 'Location',
      render: (row) => `${row.locality}, ${row.city}`,
    },
    {
      key: 'priority',
      header: 'Priority',
      render: (row) => <PriorityBadge priority={row.priority} />,
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => <StatusBadge status={row.status} />,
    },
    {
      key: 'department',
      header: 'Department',
      render: (row) => row.department?.name || 'Pending Assignment',
    },
    {
      key: 'createdAt',
      header: historyMode ? 'Resolved / Filed' : 'Submitted',
      render: (row) => (
        <div>
          <div>{formatDate(historyMode && row.resolvedAt ? row.resolvedAt : row.createdAt)}</div>
        </div>
      ),
    },
  ];

  return (
    <div>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', marginBottom: '1.25rem' }}>
        <div>
          <h1>{historyMode ? 'Complaint History' : 'My Complaints'}</h1>
          <p className="iw-muted">
            {historyMode
              ? 'Review resolved and historical submissions and submit feedback.'
              : 'Search, filter, and monitor every infrastructure complaint you have filed.'}
          </p>
        </div>
        <Link to="/citizen/report" className="iw-btn iw-btn--primary">
          <PlusCircle size={17} aria-hidden="true" />
          <span>Report an Issue</span>
        </Link>
      </div>

      <search>
        <div className="iw-filter-bar">
          <div className="iw-field">
            <label htmlFor="my-search" className="iw-label">Search</label>
            <input
              id="my-search"
              type="search"
              className="iw-input"
              placeholder="Tracking ID, title, city..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <div className="iw-field">
            <label htmlFor="my-status" className="iw-label">Status</label>
            <select
              id="my-status"
              className="iw-select"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Statuses</option>
              <option value="PENDING">Pending</option>
              <option value="IN_PROGRESS">In Progress</option>
              <option value="RESOLVED">Resolved</option>
            </select>
          </div>
          <div className="iw-field">
            <label htmlFor="my-cat" className="iw-label">Category</label>
            <select
              id="my-cat"
              className="iw-select"
              value={categoryId}
              onChange={(e) => {
                setCategoryId(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
          <div className="iw-field">
            <label htmlFor="my-priority" className="iw-label">Priority</label>
            <select
              id="my-priority"
              className="iw-select"
              value={priority}
              onChange={(e) => {
                setPriority(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Priorities</option>
              <option value="LOW">Low</option>
              <option value="MEDIUM">Medium</option>
              <option value="HIGH">High</option>
              <option value="CRITICAL">Critical</option>
            </select>
          </div>
        </div>
      </search>

      {error && (
        <div style={{ marginBottom: '1rem' }}>
          <ErrorBanner message={error} onRetry={() => fetchList()} />
        </div>
      )}

      <DataTable
        caption={historyMode ? 'Historical citizen complaints' : 'Citizen complaints list'}
        columns={columns}
        rows={complaints}
        loading={loading}
        pagination={pagination}
        onPageChange={setPage}
        emptyTitle="No complaints match your filters"
        emptyDescription="Submit an infrastructure issue or clear your filters to see complaints."
      />
    </div>
  );
}

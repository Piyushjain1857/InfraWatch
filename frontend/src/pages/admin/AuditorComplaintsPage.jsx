import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye } from 'lucide-react';
import { api, getApiErrorMessage } from '../../services/api.js';
import { useDebounce } from '../../hooks/useDebounce.js';
import { DataTable } from '../../components/DataTable.jsx';
import { ErrorBanner } from '../../components/FeedbackStates.jsx';
import {
  LifecycleBadge,
  PriorityBadge,
  SlaBadge,
  StatusBadge,
  formatDate,
} from '../../components/StatusBadge.jsx';

export function AuditorComplaintsPage() {
  const [rows, setRows] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 350);
  const [status, setStatus] = useState('');
  const [lifecycleStatus, setLifecycleStatus] = useState('');
  const [priority, setPriority] = useState('');
  const [page, setPage] = useState(1);

  const loadComplaints = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/admin/complaints', {
        params: {
          page,
          limit: 15,
          ...(debouncedSearch ? { search: debouncedSearch } : {}),
          ...(status ? { status } : {}),
          ...(lifecycleStatus ? { lifecycleStatus } : {}),
          ...(priority ? { priority } : {}),
        },
      });
      setRows(res.data?.data?.complaints || []);
      setPagination(res.data?.meta?.pagination || null);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load complaint audit queue.'));
    } finally {
      setLoading(false);
    }
  }, [page, debouncedSearch, status, lifecycleStatus, priority]);

  useEffect(() => {
    loadComplaints();
  }, [loadComplaints]);

  const columns = [
    {
      key: 'trackingId',
      header: 'Tracking & Title',
      render: (row) => (
        <div>
          <Link to={`/auditor/complaints/${row.id}`} className="iw-mono" style={{ fontWeight: 700, fontSize: '0.82rem' }}>
            {row.trackingId}
          </Link>
          <div style={{ fontWeight: 600, fontSize: '0.875rem' }}>{row.title}</div>
          <div className="iw-muted" style={{ fontSize: '0.75rem' }}>{row.locality}, {row.city}</div>
        </div>
      ),
    },
    {
      key: 'lifecycle',
      header: 'Lifecycle & SLA',
      render: (row) => (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem', alignItems: 'flex-start' }}>
          <LifecycleBadge lifecycleStatus={row.lifecycleStatus} />
          <StatusBadge status={row.status} />
          <SlaBadge slaDueAt={row.slaDueAt} slaBreachedAt={row.slaBreachedAt} status={row.status} />
        </div>
      ),
    },
    {
      key: 'priority',
      header: 'Priority Score',
      render: (row) => (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', alignItems: 'flex-start' }}>
          <PriorityBadge priority={row.priority} />
          <span className="iw-muted iw-mono" style={{ fontSize: '0.75rem' }}>{row.priorityScore ?? 0}/100</span>
        </div>
      ),
    },
    {
      key: 'department',
      header: 'Department / Ward',
      render: (row) => (
        <div style={{ fontSize: '0.82rem' }}>
          <div>{row.department?.name || 'Unassigned'}</div>
          <div className="iw-muted">{row.ward?.name || '—'}</div>
        </div>
      ),
    },
    {
      key: 'createdAt',
      header: 'Submitted',
      render: (row) => formatDate(row.createdAt),
    },
    {
      key: 'action',
      header: 'Inspect',
      render: (row) => (
        <Link to={`/auditor/complaints/${row.id}`} className="iw-btn iw-btn--secondary iw-btn--sm">
          <Eye size={14} aria-hidden="true" />
          <span>Timeline</span>
        </Link>
      ),
    },
  ];

  return (
    <div>
      <div style={{ marginBottom: '1.25rem' }}>
        <h1>Complaint Compliance Timelines (Read-Only)</h1>
        <p className="iw-muted">
          Inspect full lifecycle transitions, AI decision reviews, SLA compliance, and resolution evidence.
        </p>
      </div>

      <search>
        <div className="iw-filter-bar">
          <div className="iw-field">
            <label htmlFor="aud-search" className="iw-label">Search</label>
            <input
              id="aud-search"
              type="search"
              className="iw-input"
              placeholder="Tracking ID, title, locality..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <div className="iw-field">
            <label htmlFor="aud-status" className="iw-label">Summary Status</label>
            <select
              id="aud-status"
              className="iw-select"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All</option>
              <option value="PENDING">Pending</option>
              <option value="IN_PROGRESS">In Progress</option>
              <option value="RESOLVED">Resolved</option>
            </select>
          </div>
          <div className="iw-field">
            <label htmlFor="aud-lifecycle" className="iw-label">Lifecycle Stage</label>
            <select
              id="aud-lifecycle"
              className="iw-select"
              value={lifecycleStatus}
              onChange={(e) => {
                setLifecycleStatus(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Stages</option>
              <option value="SUBMITTED">Submitted</option>
              <option value="UNDER_REVIEW">Under Review</option>
              <option value="VERIFIED">Verified</option>
              <option value="ASSIGNED">Assigned</option>
              <option value="IN_PROGRESS">In Progress</option>
              <option value="REPAIR_COMPLETED">Repair Completed</option>
              <option value="QUALITY_VERIFICATION">Quality Verification</option>
              <option value="RESOLVED">Resolved</option>
              <option value="REOPENED">Reopened</option>
              <option value="DUPLICATE">Duplicate</option>
              <option value="REJECTED">Rejected</option>
            </select>
          </div>
          <div className="iw-field">
            <label htmlFor="aud-priority" className="iw-label">Priority</label>
            <select
              id="aud-priority"
              className="iw-select"
              value={priority}
              onChange={(e) => {
                setPriority(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Priorities</option>
              <option value="CRITICAL">Critical</option>
              <option value="HIGH">High</option>
              <option value="MEDIUM">Medium</option>
              <option value="LOW">Low</option>
            </select>
          </div>
        </div>
      </search>

      {error && (
        <div style={{ marginBottom: '1rem' }}>
          <ErrorBanner message={error} onRetry={loadComplaints} />
        </div>
      )}

      <DataTable
        caption="Read-only complaint audit queue"
        columns={columns}
        rows={rows}
        loading={loading}
        pagination={pagination}
        onPageChange={setPage}
      />
    </div>
  );
}

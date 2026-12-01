import { useCallback, useEffect, useState } from 'react';
import { api, getApiErrorMessage } from '../../services/api.js';
import { useDebounce } from '../../hooks/useDebounce.js';
import { DataTable } from '../../components/DataTable.jsx';
import { ErrorBanner } from '../../components/FeedbackStates.jsx';
import { formatDateTime } from '../../components/StatusBadge.jsx';

export function SuperAdminAuditLogsPage({
  endpoint = '/super-admin/audit-logs',
  title = 'System Audit Logs',
  subtitle = 'Immutable security and administrative event trail across InfraWatch.',
}) {
  const [logs, setLogs] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [action, setAction] = useState('');
  const [search, setSearch] = useState('');
  const debouncedAction = useDebounce(action, 350);
  const debouncedSearch = useDebounce(search, 350);
  const [entityType, setEntityType] = useState('');
  const [page, setPage] = useState(1);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get(endpoint, {
        params: {
          page,
          limit: 25,
          ...(debouncedAction ? { action: debouncedAction } : {}),
          ...(debouncedSearch ? { search: debouncedSearch } : {}),
          ...(entityType ? { entityType } : {}),
        },
      });
      setLogs(res.data?.data?.logs || []);
      setPagination(res.data?.meta?.pagination || null);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load audit logs.'));
    } finally {
      setLoading(false);
    }
  }, [endpoint, page, debouncedAction, debouncedSearch, entityType]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const columns = [
    {
      key: 'createdAt',
      header: 'Timestamp',
      render: (row) => <span style={{ fontSize: '0.8rem' }}>{formatDateTime(row.createdAt)}</span>,
    },
    {
      key: 'action',
      header: 'Action',
      render: (row) => <span className="iw-mono" style={{ fontWeight: 700, fontSize: '0.8rem' }}>{row.action}</span>,
    },
    {
      key: 'actor',
      header: 'Actor',
      render: (row) =>
        row.actor ? (
          <div>
            <div>{row.actor.fullName}</div>
            <div className="iw-muted" style={{ fontSize: '0.75rem' }}>{row.actor.email} ({row.actor.role})</div>
          </div>
        ) : (
          'System'
        ),
    },
    {
      key: 'entity',
      header: 'Entity',
      render: (row) => `${row.entityType}${row.entityId ? ` #${row.entityId.slice(0, 8)}` : ''}`,
    },
    {
      key: 'details',
      header: 'Details',
      render: (row) => (
        <span className="iw-mono" style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)' }}>
          {row.details ? JSON.stringify(row.details) : '—'}
        </span>
      ),
    },
    {
      key: 'ipAddress',
      header: 'IP',
      render: (row) => <span className="iw-mono" style={{ fontSize: '0.75rem' }}>{row.ipAddress || '—'}</span>,
    },
  ];

  return (
    <div>
      <div style={{ marginBottom: '1.25rem' }}>
        <h1>{title}</h1>
        <p className="iw-muted">{subtitle}</p>
      </div>

      <search>
        <div className="iw-filter-bar">
          <div className="iw-field">
            <label htmlFor="audit-search" className="iw-label">Search Actor / Action / ID</label>
            <input
              id="audit-search"
              type="search"
              className="iw-input"
              placeholder="Actor email, entity ID, action..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <div className="iw-field">
            <label htmlFor="audit-action" className="iw-label">Filter Action</label>
            <input
              id="audit-action"
              type="search"
              className="iw-input"
              placeholder="e.g. COMPLAINT_STATUS_UPDATED"
              value={action}
              onChange={(e) => {
                setAction(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <div className="iw-field">
            <label htmlFor="audit-entity" className="iw-label">Entity Type</label>
            <select
              id="audit-entity"
              className="iw-select"
              value={entityType}
              onChange={(e) => {
                setEntityType(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Entities</option>
              <option value="User">User</option>
              <option value="Session">Session</option>
              <option value="Complaint">Complaint</option>
              <option value="WorkOrder">WorkOrder</option>
              <option value="InfrastructureAsset">InfrastructureAsset</option>
              <option value="ComplaintDuplicate">ComplaintDuplicate</option>
              <option value="AIAnalysis">AIAnalysis</option>
              <option value="Department">Department</option>
              <option value="ComplaintCategory">ComplaintCategory</option>
              <option value="SLAPolicy">SLAPolicy</option>
              <option value="GeographicZone">GeographicZone</option>
              <option value="Ward">Ward</option>
              <option value="SystemSetting">SystemSetting</option>
            </select>
          </div>
        </div>
      </search>

      {error && (
        <div style={{ marginBottom: '1rem' }}>
          <ErrorBanner message={error} onRetry={loadLogs} />
        </div>
      )}

      <DataTable
        caption="Immutable platform audit logs"
        columns={columns}
        rows={logs}
        loading={loading}
        pagination={pagination}
        onPageChange={setPage}
      />
    </div>
  );
}

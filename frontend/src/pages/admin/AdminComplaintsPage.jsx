import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, Layers } from 'lucide-react';
import { api, getApiErrorMessage } from '../../services/api.js';
import { useDebounce } from '../../hooks/useDebounce.js';
import { useToast } from '../../context/ToastContext.jsx';
import { DataTable } from '../../components/DataTable.jsx';
import { ModalDialog } from '../../components/ModalDialog.jsx';
import { ErrorBanner } from '../../components/FeedbackStates.jsx';
import { formatDate, PriorityBadge, StatusBadge } from '../../components/StatusBadge.jsx';

export function AdminComplaintsPage({
  title = 'All Complaints',
  presetStatus = '',
  presetPriority = '',
}) {
  const { addToast } = useToast();

  const [complaints, setComplaints] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [categories, setCategories] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 350);
  const [status, setStatus] = useState(presetStatus);
  const [priority, setPriority] = useState(presetPriority);
  const [categoryId, setCategoryId] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [city, setCity] = useState('');
  const debouncedCity = useDebounce(city, 350);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortOrder, setSortOrder] = useState('desc');
  const [page, setPage] = useState(1);

  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkStatus, setBulkStatus] = useState('IN_PROGRESS');
  const [bulkRemark, setBulkRemark] = useState('');
  const [bulkSaving, setBulkSaving] = useState(false);

  useEffect(() => {
    setStatus(presetStatus);
    setPriority(presetPriority);
    setPage(1);
    setSelectedIds([]);
  }, [presetStatus, presetPriority]);

  useEffect(() => {
    Promise.all([api.get('/categories'), api.get('/departments')])
      .then(([cRes, dRes]) => {
        setCategories(cRes.data?.data?.categories || []);
        setDepartments(dRes.data?.data?.departments || []);
      })
      .catch(() => {});
  }, []);

  const buildFilterParams = useCallback(
    () => ({
      ...(debouncedSearch ? { search: debouncedSearch } : {}),
      ...(status ? { status } : {}),
      ...(priority ? { priority } : {}),
      ...(categoryId ? { categoryId } : {}),
      ...(departmentId ? { departmentId } : {}),
      ...(debouncedCity ? { city: debouncedCity } : {}),
      ...(dateFrom ? { dateFrom } : {}),
      ...(dateTo ? { dateTo } : {}),
      sortBy,
      sortOrder,
    }),
    [debouncedSearch, status, priority, categoryId, departmentId, debouncedCity, dateFrom, dateTo, sortBy, sortOrder]
  );

  const fetchList = useCallback(
    async (signal) => {
      setLoading(true);
      setError('');
      try {
        const res = await api.get('/admin/complaints', {
          signal,
          params: {
            page,
            limit: 12,
            ...buildFilterParams(),
          },
        });
        setComplaints(res.data?.data?.complaints || []);
        setPagination(res.data?.meta?.pagination || null);
      } catch (err) {
        const msg = getApiErrorMessage(err, 'Unable to load complaints.');
        if (msg) setError(msg);
      } finally {
        setLoading(false);
      }
    },
    [page, buildFilterParams]
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchList(controller.signal);
    return () => controller.abort();
  }, [fetchList]);

  const toggleSelectOne = (id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]));
  };

  const toggleSelectAll = () => {
    if (complaints.length === 0) return;
    const pageIds = complaints.map((c) => c.id);
    const allSelected = pageIds.every((id) => selectedIds.includes(id));
    if (allSelected) {
      setSelectedIds((prev) => prev.filter((id) => !pageIds.includes(id)));
    } else {
      setSelectedIds((prev) => [...new Set([...prev, ...pageIds])]);
    }
  };

  const handleBulkSubmit = async (e) => {
    e.preventDefault();
    if (bulkStatus === 'RESOLVED' && bulkRemark.trim().length < 5) {
      addToast('Resolution remark (at least 5 characters) is required when resolving complaints.', {
        variant: 'error',
      });
      return;
    }

    setBulkSaving(true);
    try {
      const res = await api.patch('/admin/complaints/bulk-status', {
        complaintIds: selectedIds,
        status: bulkStatus,
        remark: bulkRemark.trim(),
      });
      addToast(res.data?.message || 'Bulk status update completed.', { variant: 'success' });
      setBulkOpen(false);
      setBulkRemark('');
      setSelectedIds([]);
      await fetchList();
    } catch (err) {
      addToast(getApiErrorMessage(err, 'Bulk update failed.'), { variant: 'error' });
    } finally {
      setBulkSaving(false);
    }
  };

  const handleExportCsv = async () => {
    try {
      const res = await api.get('/admin/reports/export', {
        params: buildFilterParams(),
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
    } catch (err) {
      addToast(getApiErrorMessage(err, 'Unable to export CSV report.'), { variant: 'error' });
    }
  };

  const allOnPageSelected =
    complaints.length > 0 && complaints.every((c) => selectedIds.includes(c.id));

  const columns = [
    {
      key: 'select',
      labelText: 'Select',
      header: (
        <input
          type="checkbox"
          aria-label="Select all complaints on this page"
          checked={allOnPageSelected}
          onChange={toggleSelectAll}
        />
      ),
      render: (row) => (
        <input
          type="checkbox"
          aria-label={`Select ${row.trackingId}`}
          checked={selectedIds.includes(row.id)}
          onChange={() => toggleSelectOne(row.id)}
        />
      ),
    },
    {
      key: 'trackingId',
      header: 'Tracking ID',
      render: (row) => (
        <Link to={`/admin/complaints/${row.id}`} className="iw-mono" style={{ fontWeight: 700 }}>
          {row.trackingId}
        </Link>
      ),
    },
    {
      key: 'title',
      header: 'Complaint Title',
      render: (row) => (
        <Link to={`/admin/complaints/${row.id}`} style={{ fontWeight: 600, color: 'var(--color-text)' }}>
          {row.title}
        </Link>
      ),
    },
    {
      key: 'citizen',
      header: 'Citizen',
      render: (row) => row.citizen?.fullName || '—',
    },
    {
      key: 'category',
      header: 'Category',
      render: (row) => row.category?.name || '—',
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
      render: (row) => row.department?.name || 'Unassigned',
    },
    {
      key: 'createdAt',
      header: 'Submitted',
      render: (row) => formatDate(row.createdAt),
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (row) => (
        <Link to={`/admin/complaints/${row.id}`} className="iw-btn iw-btn--secondary iw-btn--sm">
          Manage
        </Link>
      ),
    },
  ];

  return (
    <div>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', marginBottom: '1.25rem' }}>
        <div>
          <h1>{title}</h1>
          <p className="iw-muted">Filter, assign, export, and manage municipal infrastructure complaints.</p>
        </div>
        <div style={{ display: 'flex', gap: '0.625rem', flexWrap: 'wrap' }}>
          {selectedIds.length > 0 && (
            <button
              type="button"
              className="iw-btn iw-btn--primary iw-btn--sm"
              onClick={() => setBulkOpen(true)}
            >
              <Layers size={16} aria-hidden="true" />
              <span>Bulk Update ({selectedIds.length})</span>
            </button>
          )}
          <button type="button" className="iw-btn iw-btn--secondary iw-btn--sm" onClick={handleExportCsv}>
            <Download size={16} aria-hidden="true" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      <search>
        <div className="iw-filter-bar">
          <div className="iw-field">
            <label htmlFor="adm-search" className="iw-label">Search</label>
            <input
              id="adm-search"
              type="search"
              className="iw-input"
              placeholder="Tracking ID, title, citizen..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
          {!presetStatus && (
            <div className="iw-field">
              <label htmlFor="adm-status" className="iw-label">Status</label>
              <select
                id="adm-status"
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
          )}
          {!presetPriority && (
            <div className="iw-field">
              <label htmlFor="adm-priority" className="iw-label">Priority</label>
              <select
                id="adm-priority"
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
          )}
          <div className="iw-field">
            <label htmlFor="adm-cat" className="iw-label">Category</label>
            <select
              id="adm-cat"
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
            <label htmlFor="adm-dept" className="iw-label">Department</label>
            <select
              id="adm-dept"
              className="iw-select"
              value={departmentId}
              onChange={(e) => {
                setDepartmentId(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Departments</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
          </div>
          <div className="iw-field">
            <label htmlFor="adm-city" className="iw-label">City</label>
            <input
              id="adm-city"
              type="text"
              className="iw-input"
              placeholder="Filter city..."
              value={city}
              onChange={(e) => {
                setCity(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <div className="iw-field">
            <label htmlFor="adm-from" className="iw-label">From Date</label>
            <input
              id="adm-from"
              type="date"
              className="iw-input"
              value={dateFrom}
              onChange={(e) => {
                setDateFrom(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <div className="iw-field">
            <label htmlFor="adm-to" className="iw-label">To Date</label>
            <input
              id="adm-to"
              type="date"
              className="iw-input"
              value={dateTo}
              onChange={(e) => {
                setDateTo(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <div className="iw-field">
            <label htmlFor="adm-sort" className="iw-label">Sort By</label>
            <select
              id="adm-sort"
              className="iw-select"
              value={`${sortBy}:${sortOrder}`}
              onChange={(e) => {
                const [sb, so] = e.target.value.split(':');
                setSortBy(sb);
                setSortOrder(so);
                setPage(1);
              }}
            >
              <option value="createdAt:desc">Newest First</option>
              <option value="createdAt:asc">Oldest First</option>
              <option value="priority:desc">Priority (High–Low)</option>
              <option value="status:asc">Status</option>
              <option value="trackingId:desc">Tracking ID</option>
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
        caption={`${title} management table`}
        columns={columns}
        rows={complaints}
        loading={loading}
        pagination={pagination}
        onPageChange={setPage}
      />

      <ModalDialog
        open={bulkOpen}
        onClose={() => !bulkSaving && setBulkOpen(false)}
        title={`Bulk Update ${selectedIds.length} Complaint(s)`}
        footer={
          <>
            <button
              type="button"
              className="iw-btn iw-btn--secondary"
              onClick={() => setBulkOpen(false)}
              disabled={bulkSaving}
            >
              Cancel
            </button>
            <button
              type="submit"
              form="bulk-status-form"
              className="iw-btn iw-btn--primary"
              disabled={bulkSaving}
            >
              {bulkSaving ? 'Updating...' : 'Confirm Bulk Update'}
            </button>
          </>
        }
      >
        <form id="bulk-status-form" className="iw-form" onSubmit={handleBulkSubmit}>
          <div className="iw-field">
            <label htmlFor="bulk-status-sel" className="iw-label">Target Status</label>
            <select
              id="bulk-status-sel"
              className="iw-select"
              value={bulkStatus}
              onChange={(e) => setBulkStatus(e.target.value)}
            >
              <option value="PENDING">Pending</option>
              <option value="IN_PROGRESS">In Progress</option>
              <option value="RESOLVED">Resolved</option>
            </select>
          </div>
          <div className="iw-field">
            <label htmlFor="bulk-remark" className="iw-label">
              Official Remark {bulkStatus === 'RESOLVED' ? '(Required)' : '(Optional)'}
            </label>
            <textarea
              id="bulk-remark"
              className="iw-textarea"
              value={bulkRemark}
              onChange={(e) => setBulkRemark(e.target.value)}
              required={bulkStatus === 'RESOLVED'}
              minLength={bulkStatus === 'RESOLVED' ? 5 : 0}
              placeholder="Provide status update or resolution summary..."
            />
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, XCircle } from 'lucide-react';
import { api, getApiErrorMessage } from '../../services/api.js';
import { useToast } from '../../context/ToastContext.jsx';
import { ErrorBanner, LoadingSkeleton } from '../../components/FeedbackStates.jsx';
import { formatDateTime } from '../../components/StatusBadge.jsx';

export function AdminWorkOrdersPage() {
  const { addToast } = useToast();
  const [statusFilter, setStatusFilter] = useState('');
  const [verifyRemark, setVerifyRemark] = useState('');
  const [busyId, setBusyId] = useState('');

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['work-orders', 'admin', statusFilter],
    queryFn: async () => {
      const res = await api.get('/work-orders', {
        params: statusFilter ? { status: statusFilter } : {},
      });
      return res.data?.data?.workOrders || [];
    },
  });

  const handleVerify = async (woId, decision) => {
    const remark = verifyRemark.trim() || `Quality verification ${decision.toLowerCase()} by supervisor.`;
    setBusyId(woId);
    try {
      await api.post(`/work-orders/${woId}/verify`, { decision, remarks: remark });
      addToast(`Work order ${decision.toLowerCase()}.`, { variant: 'success' });
      setVerifyRemark('');
      refetch();
    } catch (err) {
      addToast(getApiErrorMessage(err), { variant: 'error' });
    } finally {
      setBusyId('');
    }
  };

  return (
    <div>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', marginBottom: '1.25rem' }}>
        <div>
          <h1>Field Work Orders</h1>
          <p className="iw-muted">Track technician dispatch, repair progress, and verify completed work.</p>
        </div>
        <select className="iw-select" style={{ maxWidth: '220px' }} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Filter work orders by status">
          <option value="">All Work Order Statuses</option>
          <option value="ASSIGNED">Assigned</option>
          <option value="ACCEPTED">Accepted</option>
          <option value="IN_PROGRESS">In Progress</option>
          <option value="PAUSED">Paused</option>
          <option value="COMPLETED">Completed (Needs Verification)</option>
          <option value="VERIFIED">Verified</option>
        </select>
      </div>

      {error && <ErrorBanner message={getApiErrorMessage(error)} onRetry={refetch} />}
      {isLoading ? (
        <LoadingSkeleton rows={4} height={70} />
      ) : !data?.length ? (
        <div className="iw-card"><p className="iw-muted">No work orders match the selected filter.</p></div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {data.map((wo) => (
            <div key={wo.id} className="iw-card">
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '0.75rem', marginBottom: '0.5rem' }}>
                <div>
                  <span className="iw-mono" style={{ fontWeight: 700, color: 'var(--color-primary)' }}>
                    {wo.workOrderNumber}
                  </span>{' '}
                  &bull;{' '}
                  <Link to={`/admin/complaints/${wo.complaintId}`} style={{ fontWeight: 600 }}>
                    {wo.complaint?.trackingId}: {wo.complaint?.title}
                  </Link>
                  <div className="iw-muted" style={{ fontSize: '0.82rem' }}>
                    Technician: <strong>{wo.assignedWorker?.fullName}</strong> &bull; {wo.department?.name} &bull; Due: {formatDateTime(wo.dueAt)}
                  </div>
                </div>
                <span className="iw-badge iw-badge--in-progress">{wo.status}</span>
              </div>

              {wo.completionRemarks && (
                <div style={{ padding: '0.625rem', background: 'var(--color-bg)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', fontSize: '0.85rem', marginBottom: '0.75rem' }}>
                  <strong>Completion Remarks:</strong> {wo.completionRemarks}
                </div>
              )}

              {wo.status === 'COMPLETED' && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
                  <input
                    type="text"
                    className="iw-input"
                    style={{ flex: '1 1 240px', minHeight: '36px' }}
                    placeholder="Verification remarks (min 5 chars)..."
                    value={verifyRemark}
                    onChange={(e) => setVerifyRemark(e.target.value)}
                  />
                  <button type="button" className="iw-btn iw-btn--primary iw-btn--sm" disabled={busyId === wo.id} onClick={() => handleVerify(wo.id, 'VERIFIED')}>
                    <CheckCircle2 size={14} aria-hidden="true" />
                    <span>Verify & Resolve</span>
                  </button>
                  <button type="button" className="iw-btn iw-btn--danger iw-btn--sm" disabled={busyId === wo.id} onClick={() => handleVerify(wo.id, 'REJECTED')}>
                    <XCircle size={14} aria-hidden="true" />
                    <span>Return for Rework</span>
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

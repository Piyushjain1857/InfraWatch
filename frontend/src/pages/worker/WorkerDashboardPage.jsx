import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, Clock, MapPin, Navigation, Pause, Play, Upload, Wrench } from 'lucide-react';
import { api, getApiErrorMessage } from '../../services/api.js';
import { useToast } from '../../context/ToastContext.jsx';
import { ErrorBanner, LoadingSkeleton } from '../../components/FeedbackStates.jsx';
import { formatDateTime, PriorityBadge } from '../../components/StatusBadge.jsx';

export function WorkerDashboardPage() {
  const { addToast } = useToast();
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [remarks, setRemarks] = useState('');
  const [difficultyNotes, setDifficultyNotes] = useState('');
  const [files, setFiles] = useState([]);
  const [busyId, setBusyId] = useState('');

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['work-orders', 'worker-dashboard'],
    queryFn: async () => {
      const [ordersRes, statsRes] = await Promise.all([
        api.get('/work-orders'),
        api.get('/work-orders/worker-stats'),
      ]);
      return {
        workOrders: ordersRes.data?.data?.workOrders || [],
        stats: statsRes.data?.data || {},
      };
    },
  });

  const handleAction = async (orderId, actionPath, withFiles = false) => {
    setBusyId(orderId);
    try {
      if (withFiles) {
        const fd = new FormData();
        if (remarks.trim()) fd.append('remarks', remarks.trim());
        if (difficultyNotes.trim()) fd.append('difficultyNotes', difficultyNotes.trim());
        files.forEach((f) => fd.append('images', f));
        await api.post(`/work-orders/${orderId}/${actionPath}`, fd, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
      } else {
        await api.post(`/work-orders/${orderId}/${actionPath}`, {
          remarks: remarks.trim(),
          difficultyNotes: difficultyNotes.trim(),
        });
      }
      addToast(`Work order ${actionPath} updated.`, { variant: 'success' });
      setRemarks('');
      setDifficultyNotes('');
      setFiles([]);
      setSelectedOrder(null);
      refetch();
    } catch (err) {
      addToast(getApiErrorMessage(err, 'Work order action failed.'), { variant: 'error' });
    } finally {
      setBusyId('');
    }
  };

  const handleToggleConsent = async () => {
    const profile = data?.stats?.profile;
    const nextConsent = !profile?.locationConsentGranted;
    try {
      if (nextConsent && navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          async (pos) => {
            await api.patch('/work-orders/location-consent', {
              locationConsentGranted: true,
              latitude: pos.coords.latitude,
              longitude: pos.coords.longitude,
            });
            addToast('Shift location sharing enabled with explicit consent.', { variant: 'success' });
            refetch();
          },
          async () => {
            await api.patch('/work-orders/location-consent', { locationConsentGranted: true });
            addToast('Location sharing consent enabled.', { variant: 'info' });
            refetch();
          }
        );
      } else {
        await api.patch('/work-orders/location-consent', { locationConsentGranted: nextConsent });
        addToast(nextConsent ? 'Location consent enabled.' : 'Location sharing disabled and coordinates cleared.', { variant: 'info' });
        refetch();
      }
    } catch (err) {
      addToast(getApiErrorMessage(err), { variant: 'error' });
    }
  };

  if (isLoading) return <LoadingSkeleton rows={4} height={74} />;
  if (error) return <ErrorBanner message={getApiErrorMessage(error)} onRetry={refetch} />;

  const summary = data?.stats?.summary || {};
  const profile = data?.stats?.profile || {};
  const workOrders = data?.workOrders || [];
  const recentActivity = data?.stats?.recentActivity || [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div className="iw-card" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}>
        <div>
          <h1 style={{ fontSize: '1.5rem' }}>Field Worker Operations</h1>
          <p className="iw-muted">
            Badge <span className="iw-mono">{profile.badgeNumber || 'N/A'}</span> &bull; {profile.specialization || 'Field Maintenance'}
          </p>
        </div>
        <button
          type="button"
          className={profile.locationConsentGranted ? 'iw-btn iw-btn--accent iw-btn--sm' : 'iw-btn iw-btn--secondary iw-btn--sm'}
          onClick={handleToggleConsent}
        >
          <MapPin size={15} aria-hidden="true" />
          <span>{profile.locationConsentGranted ? 'Location Consent: ON (Tap to Disable)' : 'Enable Shift Location Consent'}</span>
        </button>
      </div>

      <div className="iw-kpi-grid" style={{ marginBottom: 0 }}>
        <div className="iw-kpi-card">
          <div>
            <div className="iw-kpi-label">Active Tasks</div>
            <div className="iw-kpi-value">{summary.activeCount ?? 0}</div>
          </div>
          <span className="iw-kpi-icon"><Wrench size={18} aria-hidden="true" /></span>
        </div>
        <div className="iw-kpi-card">
          <div>
            <div className="iw-kpi-label">Overdue Tasks</div>
            <div className="iw-kpi-value" style={{ color: 'var(--status-critical-fg)' }}>{summary.overdueCount ?? 0}</div>
          </div>
          <span className="iw-kpi-icon"><Clock size={18} aria-hidden="true" /></span>
        </div>
        <div className="iw-kpi-card">
          <div>
            <div className="iw-kpi-label">Completed Repairs</div>
            <div className="iw-kpi-value" style={{ color: 'var(--status-resolved-fg)' }}>{summary.completedCount ?? 0}</div>
          </div>
          <span className="iw-kpi-icon"><CheckCircle2 size={18} aria-hidden="true" /></span>
        </div>
        <div className="iw-kpi-card">
          <div>
            <div className="iw-kpi-label">Estimated Workload</div>
            <div className="iw-kpi-value">{summary.estimatedWorkloadHours ?? 0}h</div>
          </div>
        </div>
      </div>

      <section className="iw-card" aria-label="Assigned work orders">
        <div className="iw-card-header">
          <h2 style={{ fontSize: '1.1rem' }}>Assigned Work Orders ({workOrders.length})</h2>
        </div>

        {workOrders.length === 0 ? (
          <p className="iw-muted">No repair work orders assigned to you yet.</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            {workOrders.map((wo) => {
              const comp = wo.complaint || {};
              const navUrl = `https://www.openstreetmap.org/directions?to=${comp.latitude},${comp.longitude}`;
              const isExpanded = selectedOrder === wo.id;

              return (
                <article key={wo.id} className="iw-card" style={{ background: 'var(--color-bg)', padding: '1rem' }}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '0.75rem', marginBottom: '0.625rem' }}>
                    <div>
                      <div className="iw-mono" style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--color-primary)' }}>
                        {wo.workOrderNumber} &bull; {comp.trackingId}
                      </div>
                      <h3 style={{ fontSize: '1rem', marginTop: '0.15rem' }}>{comp.title}</h3>
                      <div className="iw-muted" style={{ fontSize: '0.82rem' }}>
                        {comp.address}, {comp.locality}, {comp.city} &bull; Due: {formatDateTime(wo.dueAt)}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                      <PriorityBadge priority={comp.priority} />
                      <span className="iw-badge iw-badge--in-progress">{wo.status}</span>
                    </div>
                  </div>

                  {wo.instructions && (
                    <div style={{ padding: '0.625rem', background: 'var(--color-surface)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)', fontSize: '0.85rem', marginBottom: '0.75rem' }}>
                      <strong>Instructions:</strong> {wo.instructions}
                    </div>
                  )}

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                    <a href={navUrl} target="_blank" rel="noreferrer" className="iw-btn iw-btn--secondary iw-btn--sm">
                      <Navigation size={14} aria-hidden="true" />
                      <span>Navigate</span>
                    </a>

                    {wo.status === 'ASSIGNED' && (
                      <button type="button" className="iw-btn iw-btn--primary iw-btn--sm" disabled={busyId === wo.id} onClick={() => handleAction(wo.id, 'accept')}>
                        Accept Task
                      </button>
                    )}

                    {(wo.status === 'ACCEPTED' || wo.status === 'PAUSED') && (
                      <button type="button" className="iw-btn iw-btn--primary iw-btn--sm" disabled={busyId === wo.id} onClick={() => handleAction(wo.id, 'start')}>
                        <Play size={14} aria-hidden="true" />
                        <span>{wo.status === 'PAUSED' ? 'Resume Work' : 'Start Work'}</span>
                      </button>
                    )}

                    {wo.status === 'IN_PROGRESS' && (
                      <button type="button" className="iw-btn iw-btn--secondary iw-btn--sm" disabled={busyId === wo.id} onClick={() => handleAction(wo.id, 'pause')}>
                        <Pause size={14} aria-hidden="true" />
                        <span>Pause</span>
                      </button>
                    )}

                    {['ACCEPTED', 'IN_PROGRESS', 'PAUSED'].includes(wo.status) && (
                      <button type="button" className="iw-btn iw-btn--accent iw-btn--sm" onClick={() => setSelectedOrder(isExpanded ? null : wo.id)}>
                        <Upload size={14} aria-hidden="true" />
                        <span>{isExpanded ? 'Hide Report Form' : 'Update Progress / Complete'}</span>
                      </button>
                    )}
                  </div>

                  {isExpanded && (
                    <div className="iw-form" style={{ marginTop: '1rem', paddingTop: '1rem', borderBlockStart: '1px solid var(--color-border)' }}>
                      <div className="iw-field">
                        <label htmlFor={`wo-rem-${wo.id}`} className="iw-label">Progress / Completion Remarks</label>
                        <textarea
                          id={`wo-rem-${wo.id}`}
                          className="iw-textarea"
                          style={{ minHeight: '76px' }}
                          value={remarks}
                          onChange={(e) => setRemarks(e.target.value)}
                          placeholder="Describe repair steps completed (min 5 chars to mark complete)..."
                        />
                      </div>
                      <div className="iw-field">
                        <label htmlFor={`wo-diff-${wo.id}`} className="iw-label">Operational Difficulties (Optional)</label>
                        <input
                          id={`wo-diff-${wo.id}`}
                          type="text"
                          className="iw-input"
                          value={difficultyNotes}
                          onChange={(e) => setDifficultyNotes(e.target.value)}
                          placeholder="Traffic diversion, underground utility interference, weather..."
                        />
                      </div>
                      <div className="iw-field">
                        <label htmlFor={`wo-files-${wo.id}`} className="iw-label">Progress / After-Repair Evidence Photos</label>
                        <input
                          id={`wo-files-${wo.id}`}
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          multiple
                          onChange={(e) => setFiles(Array.from(e.target.files || []).slice(0, 5))}
                        />
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                        <button type="button" className="iw-btn iw-btn--secondary iw-btn--sm" disabled={busyId === wo.id} onClick={() => handleAction(wo.id, 'progress', true)}>
                          Save Progress Update
                        </button>
                        <button
                          type="button"
                          className="iw-btn iw-btn--primary iw-btn--sm"
                          disabled={busyId === wo.id || remarks.trim().length < 5}
                          onClick={() => handleAction(wo.id, 'complete', true)}
                        >
                          Submit Completion Report
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {recentActivity.length > 0 && (
        <section className="iw-card" aria-label="Personal activity history">
          <h2 style={{ fontSize: '1.05rem', marginBottom: '0.75rem' }}>Personal Activity History</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            {recentActivity.map((act) => (
              <div key={act.id} style={{ padding: '0.5rem 0.75rem', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', fontSize: '0.82rem' }}>
                <span>
                  <strong className="iw-mono">{act.workOrder?.workOrderNumber}</strong>: {act.action.replace(/_/g, ' ')} {act.remarks ? `— ${act.remarks}` : ''}
                </span>
                <span className="iw-muted">{formatDateTime(act.createdAt)}</span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

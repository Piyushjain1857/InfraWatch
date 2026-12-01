import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Bot, CheckCircle2, ClipboardList, ImagePlus } from 'lucide-react';
import { api, getApiErrorMessage } from '../../services/api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useNotifications } from '../../context/NotificationContext.jsx';
import { ComplaintDetailView } from '../../components/ComplaintDetailView.jsx';
import { ErrorBanner, LoadingSkeleton } from '../../components/FeedbackStates.jsx';

const LIFECYCLE_OPTIONS = [
  'SUBMITTED',
  'UNDER_REVIEW',
  'VERIFIED',
  'ASSIGNED',
  'IN_PROGRESS',
  'REPAIR_COMPLETED',
  'QUALITY_VERIFICATION',
  'RESOLVED',
  'REOPENED',
  'DUPLICATE',
  'REJECTED',
  'CANCELLED',
];

export function AdminComplaintDetailPage({ readOnly = false }) {
  const { id } = useParams();
  const { user } = useAuth();
  const { addToast } = useToast();
  const { subscribeComplaint } = useNotifications();

  const [complaint, setComplaint] = useState(null);
  const [departments, setDepartments] = useState([]);
  const [workers, setWorkers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [lifecycleStatus, setLifecycleStatus] = useState('SUBMITTED');
  const [lifecycleRemark, setLifecycleRemark] = useState('');
  const [priority, setPriority] = useState('MEDIUM');
  const [priorityReason, setPriorityReason] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [remarkContent, setRemarkContent] = useState('');
  const [remarkPublic, setRemarkPublic] = useState(true);
  const [resFiles, setResFiles] = useState([]);
  const [workerId, setWorkerId] = useState('');
  const [woInstructions, setWoInstructions] = useState('');
  const [aiVerification, setAiVerification] = useState(null);
  const [busyAction, setBusyAction] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const requests = [api.get(`/complaints/${id}`), api.get('/departments')];
      if (!readOnly && ['ADMIN', 'SUPER_ADMIN', 'DEPARTMENT_MANAGER'].includes(user?.role)) {
        requests.push(api.get('/work-orders/workers').catch(() => null));
      }
      const [compRes, deptRes, workerRes] = await Promise.all(requests);
      const item = compRes.data?.data?.complaint;
      setComplaint(item);
      setLifecycleStatus(item.lifecycleStatus || 'SUBMITTED');
      setPriority(item.priority);
      setDepartmentId(item.departmentId || '');
      setDepartments(deptRes.data?.data?.departments || []);
      const wList = workerRes?.data?.data?.workers || [];
      setWorkers(wList);
      if (wList.length > 0) {
        setWorkerId((prev) => prev || wList[0].id);
      }
    } catch (err) {
      setError(getApiErrorMessage(err, 'Unable to load complaint details.'));
    } finally {
      setLoading(false);
    }
  }, [id, readOnly, user?.role]);

  useEffect(() => {
    loadData();
    const unsub = subscribeComplaint(id);
    return () => unsub();
  }, [loadData, subscribeComplaint, id]);

  const handleLifecycleUpdate = async (e) => {
    e.preventDefault();
    setBusyAction('lifecycle');
    try {
      await api.patch(`/admin/complaints/${id}/lifecycle`, {
        lifecycleStatus,
        remark: lifecycleRemark.trim(),
      });
      setLifecycleRemark('');
      addToast('Lifecycle status transitioned and citizen notified.', { variant: 'success' });
      await loadData();
    } catch (err) {
      addToast(getApiErrorMessage(err, 'Lifecycle transition rejected.'), { variant: 'error' });
    } finally {
      setBusyAction('');
    }
  };

  const handlePriorityUpdate = async (e) => {
    e.preventDefault();
    setBusyAction('priority');
    try {
      await api.patch(`/admin/complaints/${id}/priority`, {
        priority,
        reason: priorityReason.trim(),
      });
      setPriorityReason('');
      addToast('Complaint priority updated and audited.', { variant: 'success' });
      await loadData();
    } catch (err) {
      addToast(getApiErrorMessage(err, 'Priority update failed.'), { variant: 'error' });
    } finally {
      setBusyAction('');
    }
  };

  const handleAssignDepartment = async (e) => {
    e.preventDefault();
    setBusyAction('assign');
    try {
      await api.patch(`/admin/complaints/${id}/assign`, { departmentId: departmentId || null });
      addToast('Department assignment saved.', { variant: 'success' });
      await loadData();
    } catch (err) {
      addToast(getApiErrorMessage(err, 'Department assignment failed.'), { variant: 'error' });
    } finally {
      setBusyAction('');
    }
  };

  const handleAssignWorkOrder = async (e) => {
    e.preventDefault();
    if (!workerId) return;
    setBusyAction('workorder');
    try {
      await api.post('/work-orders', {
        complaintId: id,
        assignedWorkerId: workerId,
        instructions: woInstructions.trim(),
      });
      setWoInstructions('');
      addToast('Field work order created and technician notified.', { variant: 'success' });
      await loadData();
    } catch (err) {
      addToast(getApiErrorMessage(err, 'Unable to dispatch work order.'), { variant: 'error' });
    } finally {
      setBusyAction('');
    }
  };

  const handleRunRepairVerification = async () => {
    setBusyAction('verify-ai');
    try {
      const res = await api.post(`/ai/complaints/${id}/verify-repair`);
      setAiVerification(res.data?.data?.verification || null);
      addToast('Before-and-after repair visual comparison completed.', { variant: 'info' });
      await loadData();
    } catch (err) {
      addToast(getApiErrorMessage(err, 'AI repair verification unavailable.'), { variant: 'warning' });
    } finally {
      setBusyAction('');
    }
  };

  const handleReviewAi = async (analysisId, reviewStatus) => {
    try {
      await api.patch(`/admin/ai-analyses/${analysisId}/review`, {
        reviewStatus,
        reviewNote: `Reviewed by ${user?.fullName}`,
      });
      addToast(`AI analysis marked ${reviewStatus}.`, { variant: 'success' });
      await loadData();
    } catch (err) {
      addToast(getApiErrorMessage(err), { variant: 'error' });
    }
  };

  const handleAddRemark = async (e) => {
    e.preventDefault();
    setBusyAction('remark');
    try {
      await api.post(`/admin/complaints/${id}/remarks`, {
        content: remarkContent.trim(),
        isPublic: remarkPublic,
      });
      setRemarkContent('');
      addToast('Remark posted.', { variant: 'success' });
      await loadData();
    } catch (err) {
      addToast(getApiErrorMessage(err, 'Unable to add remark.'), { variant: 'error' });
    } finally {
      setBusyAction('');
    }
  };

  const handleUploadResolutionPhotos = async (e) => {
    e.preventDefault();
    if (resFiles.length === 0) return;
    const payload = new FormData();
    resFiles.forEach((f) => payload.append('images', f));
    setBusyAction('photos');
    try {
      await api.post(`/admin/complaints/${id}/resolution-images`, payload, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setResFiles([]);
      addToast('Resolution evidence uploaded.', { variant: 'success' });
      await loadData();
    } catch (err) {
      addToast(getApiErrorMessage(err, 'Failed to upload resolution evidence.'), { variant: 'error' });
    } finally {
      setBusyAction('');
    }
  };

  return (
    <div style={{ maxWidth: '1240px', marginInline: 'auto' }}>
      <div style={{ marginBottom: '1rem' }}>
        <Link to={readOnly ? '/auditor/complaints' : '/admin/complaints'} className="iw-btn iw-btn--ghost iw-btn--sm">
          <ArrowLeft size={16} aria-hidden="true" />
          <span>Back to Complaints</span>
        </Link>
      </div>

      {error && <ErrorBanner message={error} onRetry={loadData} />}
      {loading && <LoadingSkeleton rows={5} height={74} />}

      {!loading && complaint && (
        <div className={readOnly ? '' : 'iw-detail-split'}>
          <ComplaintDetailView complaint={complaint} isAdminView />

          {!readOnly && (
            <aside style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }} aria-label="Administrative controls">
              {/* Lifecycle State Machine */}
              <section className="iw-card">
                <h2 style={{ fontSize: '1rem', marginBottom: '0.75rem' }}>12-Stage Lifecycle State Machine</h2>
                <form className="iw-form" onSubmit={handleLifecycleUpdate}>
                  <div className="iw-field">
                    <label htmlFor="adm-lc-status" className="iw-label">Target Lifecycle Stage</label>
                    <select id="adm-lc-status" className="iw-select" value={lifecycleStatus} onChange={(e) => setLifecycleStatus(e.target.value)}>
                      {LIFECYCLE_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>{opt.replace(/_/g, ' ')}</option>
                      ))}
                    </select>
                  </div>
                  <div className="iw-field">
                    <label htmlFor="adm-lc-rem" className="iw-label">Transition Remarks</label>
                    <textarea
                      id="adm-lc-rem"
                      className="iw-textarea"
                      style={{ minHeight: '72px' }}
                      value={lifecycleRemark}
                      onChange={(e) => setLifecycleRemark(e.target.value)}
                      placeholder="Required for Resolved, Rejected, Duplicate, Reopened, Cancelled..."
                    />
                  </div>
                  <button type="submit" className="iw-btn iw-btn--primary" disabled={busyAction === 'lifecycle'}>
                    {busyAction === 'lifecycle' ? 'Transitioning...' : 'Transition Lifecycle'}
                  </button>
                </form>
              </section>

              {/* Before-and-After AI Repair Verification */}
              <section className="iw-card">
                <h2 style={{ fontSize: '1rem', marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <Bot size={16} aria-hidden="true" />
                  <span>Before & After Repair Verification</span>
                </h2>
                <button
                  type="button"
                  className="iw-btn iw-btn--accent iw-btn--sm"
                  onClick={handleRunRepairVerification}
                  disabled={busyAction === 'verify-ai'}
                  style={{ width: '100%' }}
                >
                  {busyAction === 'verify-ai' ? 'Comparing Evidence...' : 'Run Gemini Visual Verification'}
                </button>
                {aiVerification && (
                  <div className="iw-alert iw-alert--info" style={{ marginTop: '0.75rem', flexDirection: 'column', gap: '0.35rem' }}>
                    <strong>Status: {aiVerification.verificationStatus}</strong>
                    <p style={{ fontSize: '0.82rem' }}>{aiVerification.visibleChangeSummary}</p>
                    {aiVerification.flags?.length > 0 && (
                      <div className="iw-mono" style={{ fontSize: '0.75rem', color: 'var(--status-critical-fg)' }}>
                        Flags: {aiVerification.flags.join(', ')}
                      </div>
                    )}
                    <span className="iw-muted" style={{ fontSize: '0.73rem' }}>{aiVerification.disclaimer}</span>
                  </div>
                )}
                {complaint.aiAnalyses?.some((a) => !a.humanReviewed) && (
                  <div style={{ marginTop: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                    {complaint.aiAnalyses
                      .filter((a) => !a.humanReviewed)
                      .map((a) => (
                        <div key={a.id} style={{ padding: '0.5rem', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.4rem' }}>
                          <span style={{ fontSize: '0.78rem' }}>{a.analysisType.replace(/_/g, ' ')}</span>
                          <button type="button" className="iw-btn iw-btn--secondary iw-btn--sm" onClick={() => handleReviewAi(a.id, 'APPROVED')}>
                            <CheckCircle2 size={13} aria-hidden="true" />
                            <span>Approve</span>
                          </button>
                        </div>
                      ))}
                  </div>
                )}
              </section>

              {/* Dispatch Field Worker */}
              <section className="iw-card">
                <h2 style={{ fontSize: '1rem', marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <ClipboardList size={16} aria-hidden="true" />
                  <span>Dispatch Field Work Order</span>
                </h2>
                <form className="iw-form" onSubmit={handleAssignWorkOrder}>
                  <div className="iw-field">
                    <label htmlFor="wo-worker" className="iw-label">Field Technician</label>
                    <select id="wo-worker" className="iw-select" value={workerId} onChange={(e) => setWorkerId(e.target.value)} required>
                      <option value="">Select technician...</option>
                      {workers.map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.fullName} ({w.activeTaskCount} active)
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="iw-field">
                    <label htmlFor="wo-inst" className="iw-label">Work Instructions</label>
                    <textarea id="wo-inst" className="iw-textarea" style={{ minHeight: '72px' }} minLength={5} value={woInstructions} onChange={(e) => setWoInstructions(e.target.value)} required placeholder="Inspect, isolate hazard, repair, upload after photos..." />
                  </div>
                  <button type="submit" className="iw-btn iw-btn--secondary" disabled={busyAction === 'workorder' || !workerId}>
                    {busyAction === 'workorder' ? 'Dispatching...' : 'Dispatch Work Order'}
                  </button>
                </form>
              </section>

              {/* Assign Department (City Admin / Super Admin) */}
              {['ADMIN', 'SUPER_ADMIN'].includes(user?.role) && (
                <section className="iw-card">
                  <h2 style={{ fontSize: '1rem', marginBottom: '0.75rem' }}>Assign Department</h2>
                  <form className="iw-form" onSubmit={handleAssignDepartment}>
                    <div className="iw-field">
                      <label htmlFor="adm-det-dept" className="iw-label">Department</label>
                      <select id="adm-det-dept" className="iw-select" value={departmentId} onChange={(e) => setDepartmentId(e.target.value)}>
                        <option value="">Unassigned</option>
                        {departments.map((d) => (
                          <option key={d.id} value={d.id}>{d.name}</option>
                        ))}
                      </select>
                    </div>
                    <button type="submit" className="iw-btn iw-btn--secondary" disabled={busyAction === 'assign'}>
                      {busyAction === 'assign' ? 'Assigning...' : 'Update Assignment'}
                    </button>
                  </form>
                </section>
              )}

              {/* Priority Override */}
              <section className="iw-card">
                <h2 style={{ fontSize: '1rem', marginBottom: '0.75rem' }}>Priority Level & Override</h2>
                <form className="iw-form" onSubmit={handlePriorityUpdate}>
                  <div className="iw-field">
                    <label htmlFor="adm-det-pri" className="iw-label">Priority</label>
                    <select id="adm-det-pri" className="iw-select" value={priority} onChange={(e) => setPriority(e.target.value)}>
                      <option value="LOW">Low</option>
                      <option value="MEDIUM">Medium</option>
                      <option value="HIGH">High</option>
                      <option value="CRITICAL">Critical</option>
                    </select>
                  </div>
                  <div className="iw-field">
                    <label htmlFor="adm-pri-reason" className="iw-label">Override Justification</label>
                    <input id="adm-pri-reason" type="text" className="iw-input" value={priorityReason} onChange={(e) => setPriorityReason(e.target.value)} placeholder="Mandatory if overriding recommendation..." />
                  </div>
                  <button type="submit" className="iw-btn iw-btn--secondary" disabled={busyAction === 'priority'}>
                    {busyAction === 'priority' ? 'Saving...' : 'Save Priority'}
                  </button>
                </form>
              </section>

              {/* Add Remark */}
              <section className="iw-card">
                <h2 style={{ fontSize: '1rem', marginBottom: '0.75rem' }}>Add Remark</h2>
                <form className="iw-form" onSubmit={handleAddRemark}>
                  <div className="iw-field">
                    <label htmlFor="adm-new-rem" className="iw-label">Remark Content</label>
                    <textarea id="adm-new-rem" className="iw-textarea" style={{ minHeight: '76px' }} minLength={3} value={remarkContent} onChange={(e) => setRemarkContent(e.target.value)} required />
                  </div>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem' }}>
                    <input type="checkbox" checked={remarkPublic} onChange={(e) => setRemarkPublic(e.target.checked)} />
                    <span>Visible to citizen</span>
                  </label>
                  <button type="submit" className="iw-btn iw-btn--secondary" disabled={busyAction === 'remark'}>
                    {busyAction === 'remark' ? 'Posting...' : 'Post Remark'}
                  </button>
                </form>
              </section>

              {/* Resolution Evidence */}
              <section className="iw-card">
                <h2 style={{ fontSize: '1rem', marginBottom: '0.75rem' }}>Resolution Evidence</h2>
                <form className="iw-form" onSubmit={handleUploadResolutionPhotos}>
                  <div className="iw-field">
                    <label htmlFor="res-photos" className="iw-label">Upload Photos (JPEG/PNG/WebP)</label>
                    <input id="res-photos" type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={(e) => setResFiles(Array.from(e.target.files || []).slice(0, 5))} />
                  </div>
                  <button type="submit" className="iw-btn iw-btn--accent" disabled={resFiles.length === 0 || busyAction === 'photos'}>
                    <ImagePlus size={16} aria-hidden="true" />
                    <span>{busyAction === 'photos' ? 'Uploading...' : `Upload (${resFiles.length})`}</span>
                  </button>
                </form>
              </section>
            </aside>
          )}
        </div>
      )}
    </div>
  );
}

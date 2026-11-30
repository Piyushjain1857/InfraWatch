import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ImagePlus } from 'lucide-react';
import { api, getApiErrorMessage } from '../../services/api.js';
import { useToast } from '../../context/ToastContext.jsx';
import { ComplaintDetailView } from '../../components/ComplaintDetailView.jsx';
import { ErrorBanner, LoadingSkeleton } from '../../components/FeedbackStates.jsx';

export function AdminComplaintDetailPage() {
  const { id } = useParams();
  const { addToast } = useToast();

  const [complaint, setComplaint] = useState(null);
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [status, setStatus] = useState('PENDING');
  const [statusRemark, setStatusRemark] = useState('');
  const [priority, setPriority] = useState('MEDIUM');
  const [departmentId, setDepartmentId] = useState('');
  const [remarkContent, setRemarkContent] = useState('');
  const [remarkPublic, setRemarkPublic] = useState(true);
  const [resFiles, setResFiles] = useState([]);
  const [busyAction, setBusyAction] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [compRes, deptRes] = await Promise.all([
        api.get(`/complaints/${id}`),
        api.get('/departments'),
      ]);
      const item = compRes.data?.data?.complaint;
      setComplaint(item);
      setStatus(item.status);
      setPriority(item.priority);
      setDepartmentId(item.departmentId || '');
      setDepartments(deptRes.data?.data?.departments || []);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Unable to load complaint details.'));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleStatusUpdate = async (e) => {
    e.preventDefault();
    if (status === 'RESOLVED' && statusRemark.trim().length < 5) {
      addToast('Resolution remark (at least 5 characters) is required before marking as Resolved.', {
        variant: 'error',
      });
      return;
    }

    setBusyAction('status');
    try {
      await api.patch(`/admin/complaints/${id}/status`, {
        status,
        remark: statusRemark.trim(),
      });
      setStatusRemark('');
      addToast('Complaint status updated and citizen notified.', { variant: 'success' });
      await loadData();
    } catch (err) {
      addToast(getApiErrorMessage(err, 'Status update failed.'), { variant: 'error' });
    } finally {
      setBusyAction('');
    }
  };

  const handlePriorityUpdate = async (e) => {
    e.preventDefault();
    setBusyAction('priority');
    try {
      await api.patch(`/admin/complaints/${id}/priority`, { priority });
      addToast('Complaint priority updated.', { variant: 'success' });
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
      await api.patch(`/admin/complaints/${id}/assign`, {
        departmentId: departmentId || null,
      });
      addToast('Department assignment saved.', { variant: 'success' });
      await loadData();
    } catch (err) {
      addToast(getApiErrorMessage(err, 'Department assignment failed.'), { variant: 'error' });
    } finally {
      setBusyAction('');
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
      addToast('Remark posted successfully.', { variant: 'success' });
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
      addToast('Resolution evidence photographs uploaded.', { variant: 'success' });
      await loadData();
    } catch (err) {
      addToast(getApiErrorMessage(err, 'Failed to upload resolution evidence.'), { variant: 'error' });
    } finally {
      setBusyAction('');
    }
  };

  return (
    <div style={{ maxWidth: '1200px', marginInline: 'auto' }}>
      <div style={{ marginBottom: '1rem' }}>
        <Link to="/admin/complaints" className="iw-btn iw-btn--ghost iw-btn--sm">
          <ArrowLeft size={16} aria-hidden="true" />
          <span>Back to All Complaints</span>
        </Link>
      </div>

      {error && <ErrorBanner message={error} onRetry={loadData} />}
      {loading && <LoadingSkeleton rows={5} height={74} />}

      {!loading && complaint && (
        <div className="iw-detail-split">
          <ComplaintDetailView complaint={complaint} isAdminView />

          <aside style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }} aria-label="Administrative actions">
            {/* Update Status */}
            <section className="iw-card">
              <h2 style={{ fontSize: '1rem', marginBottom: '0.75rem' }}>Update Status</h2>
              <form className="iw-form" onSubmit={handleStatusUpdate}>
                <div className="iw-field">
                  <label htmlFor="adm-det-status" className="iw-label">Status</label>
                  <select
                    id="adm-det-status"
                    className="iw-select"
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                  >
                    <option value="PENDING">Pending</option>
                    <option value="IN_PROGRESS">In Progress</option>
                    <option value="RESOLVED">Resolved</option>
                  </select>
                </div>
                <div className="iw-field">
                  <label htmlFor="adm-det-remark" className="iw-label">
                    Status / Resolution Remark {status === 'RESOLVED' && <span className="iw-required-mark">*</span>}
                  </label>
                  <textarea
                    id="adm-det-remark"
                    className="iw-textarea"
                    style={{ minHeight: '84px' }}
                    value={statusRemark}
                    onChange={(e) => setStatusRemark(e.target.value)}
                    required={status === 'RESOLVED'}
                    minLength={status === 'RESOLVED' ? 5 : 0}
                    placeholder={
                      status === 'RESOLVED'
                        ? 'Required: Summarize completed repair work...'
                        : 'Optional status update note...'
                    }
                  />
                </div>
                <button type="submit" className="iw-btn iw-btn--primary" disabled={busyAction === 'status'}>
                  {busyAction === 'status' ? 'Saving...' : 'Save Status'}
                </button>
              </form>
            </section>

            {/* Assign Department */}
            <section className="iw-card">
              <h2 style={{ fontSize: '1rem', marginBottom: '0.75rem' }}>Assign Department</h2>
              <form className="iw-form" onSubmit={handleAssignDepartment}>
                <div className="iw-field">
                  <label htmlFor="adm-det-dept" className="iw-label">Department</label>
                  <select
                    id="adm-det-dept"
                    className="iw-select"
                    value={departmentId}
                    onChange={(e) => setDepartmentId(e.target.value)}
                  >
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

            {/* Priority */}
            <section className="iw-card">
              <h2 style={{ fontSize: '1rem', marginBottom: '0.75rem' }}>Priority Level</h2>
              <form className="iw-form" onSubmit={handlePriorityUpdate}>
                <div className="iw-field">
                  <label htmlFor="adm-det-pri" className="iw-label">Priority</label>
                  <select
                    id="adm-det-pri"
                    className="iw-select"
                    value={priority}
                    onChange={(e) => setPriority(e.target.value)}
                  >
                    <option value="LOW">Low</option>
                    <option value="MEDIUM">Medium</option>
                    <option value="HIGH">High</option>
                    <option value="CRITICAL">Critical</option>
                  </select>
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
                  <textarea
                    id="adm-new-rem"
                    className="iw-textarea"
                    style={{ minHeight: '80px' }}
                    minLength={3}
                    value={remarkContent}
                    onChange={(e) => setRemarkContent(e.target.value)}
                    required
                  />
                </div>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem' }}>
                  <input
                    type="checkbox"
                    checked={remarkPublic}
                    onChange={(e) => setRemarkPublic(e.target.checked)}
                  />
                  <span>Visible to citizen</span>
                </label>
                <button type="submit" className="iw-btn iw-btn--secondary" disabled={busyAction === 'remark'}>
                  {busyAction === 'remark' ? 'Posting...' : 'Post Remark'}
                </button>
              </form>
            </section>

            {/* Resolution Evidence Upload */}
            <section className="iw-card">
              <h2 style={{ fontSize: '1rem', marginBottom: '0.75rem' }}>Resolution Evidence</h2>
              <form className="iw-form" onSubmit={handleUploadResolutionPhotos}>
                <div className="iw-field">
                  <label htmlFor="res-photos" className="iw-label">Upload Photos (JPEG/PNG/WebP)</label>
                  <input
                    id="res-photos"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    onChange={(e) => setResFiles(Array.from(e.target.files || []).slice(0, 5))}
                  />
                </div>
                <button
                  type="submit"
                  className="iw-btn iw-btn--accent"
                  disabled={resFiles.length === 0 || busyAction === 'photos'}
                >
                  <ImagePlus size={16} aria-hidden="true" />
                  <span>{busyAction === 'photos' ? 'Uploading...' : `Upload (${resFiles.length})`}</span>
                </button>
              </form>
            </section>
          </aside>
        </div>
      )}
    </div>
  );
}

import { useState } from 'react';
import { Bot, Languages, Star, ThumbsUp } from 'lucide-react';
import { api, buildImageUrl, getApiErrorMessage } from '../services/api.js';
import { LeafletMap } from './LeafletMap.jsx';
import { ModalDialog } from './ModalDialog.jsx';
import { formatDateTime, LifecycleBadge, PriorityBadge, SlaBadge, StatusBadge } from './StatusBadge.jsx';

export function ComplaintDetailView({ complaint, isAdminView = false }) {
  const [previewImg, setPreviewImg] = useState(null);
  const [translatedDesc, setTranslatedDesc] = useState('');
  const [translating, setTranslating] = useState(false);

  if (!complaint) return null;

  const citizenImages = (complaint.images || []).filter(
    (i) => i.imageType === 'CITIZEN_EVIDENCE' || i.imageType === 'SUPPORT_EVIDENCE'
  );
  const progressImages = (complaint.images || []).filter((i) => i.imageType === 'PROGRESS_EVIDENCE');
  const resolutionImages = (complaint.images || []).filter((i) => i.imageType === 'RESOLUTION_EVIDENCE');

  const priorityScore = complaint.priorityScore ?? 40;
  const scoreClass =
    priorityScore >= 76
      ? 'iw-score-fill iw-score-fill--critical'
      : priorityScore >= 51
        ? 'iw-score-fill iw-score-fill--high'
        : priorityScore >= 26
          ? 'iw-score-fill iw-score-fill--medium'
          : 'iw-score-fill iw-score-fill--low';

  const handleTranslateToHindi = async () => {
    if (translatedDesc) {
      setTranslatedDesc('');
      return;
    }
    setTranslating(true);
    try {
      const res = await api.post('/ai/translate', {
        text: complaint.description,
        targetLocale: 'hi',
        complaintId: complaint.id,
      });
      setTranslatedDesc(res.data?.data?.translatedText || '');
    } catch (err) {
      setTranslatedDesc(getApiErrorMessage(err, 'Translation unavailable right now.'));
    } finally {
      setTranslating(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <section className="iw-card">
        <div className="iw-card-header">
          <div>
            <div className="iw-mono" style={{ fontWeight: 700, color: 'var(--color-primary)', fontSize: '0.9rem' }}>
              {complaint.trackingId}
            </div>
            <h1 style={{ fontSize: '1.45rem', marginTop: '0.25rem' }}>{complaint.title}</h1>
          </div>
          <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <StatusBadge status={complaint.status} />
            {complaint.lifecycleStatus && <LifecycleBadge lifecycleStatus={complaint.lifecycleStatus} />}
            <PriorityBadge priority={complaint.priority} />
            <SlaBadge slaDueAt={complaint.slaDueAt} slaBreachedAt={complaint.slaBreachedAt} status={complaint.status} />
          </div>
        </div>

        <div className="iw-field-grid" style={{ marginBottom: '1.25rem' }}>
          <div>
            <div className="iw-muted" style={{ fontSize: '0.78rem', fontWeight: 600 }}>Category</div>
            <div>{complaint.category?.name}</div>
          </div>
          <div>
            <div className="iw-muted" style={{ fontSize: '0.78rem', fontWeight: 600 }}>Assigned Department</div>
            <div>{complaint.department?.name || 'Not assigned yet'}</div>
          </div>
          <div>
            <div className="iw-muted" style={{ fontSize: '0.78rem', fontWeight: 600 }}>Ward / Zone</div>
            <div>{complaint.ward ? `${complaint.ward.name} (${complaint.ward.code})` : complaint.locality}</div>
          </div>
          <div>
            <div className="iw-muted" style={{ fontSize: '0.78rem', fontWeight: 600 }}>Community Support</div>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontWeight: 600 }}>
              <ThumbsUp size={14} aria-hidden="true" />
              <span>{complaint.supportCount || 0} supporter(s)</span>
            </div>
          </div>
          <div>
            <div className="iw-muted" style={{ fontSize: '0.78rem', fontWeight: 600 }}>Submission Date</div>
            <div>{formatDateTime(complaint.createdAt)}</div>
          </div>
          <div>
            <div className="iw-muted" style={{ fontSize: '0.78rem', fontWeight: 600 }}>Resolution Date</div>
            <div>{complaint.resolvedAt ? formatDateTime(complaint.resolvedAt) : 'Pending resolution'}</div>
          </div>
          {isAdminView && complaint.citizen && (
            <>
              <div>
                <div className="iw-muted" style={{ fontSize: '0.78rem', fontWeight: 600 }}>Citizen Name</div>
                <div>{complaint.citizen.fullName}</div>
              </div>
              <div>
                <div className="iw-muted" style={{ fontSize: '0.78rem', fontWeight: 600 }}>Citizen Contact</div>
                <div>{complaint.citizen.email}{complaint.citizen.phone ? ` / ${complaint.citizen.phone}` : ''}</div>
              </div>
            </>
          )}
        </div>

        {/* Smart Priority Score Transparency */}
        <div
          style={{
            padding: '0.875rem',
            background: 'var(--color-bg)',
            borderRadius: 'var(--radius-md)',
            border: '1px solid var(--color-border)',
            marginBottom: '1.25rem',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
            <strong style={{ fontSize: '0.85rem' }}>Smart Priority Score: {priorityScore} / 100</strong>
            {complaint.aiRecommendedPriority && (
              <span className="iw-muted" style={{ fontSize: '0.78rem' }}>
                Recommended: {complaint.aiRecommendedPriority}
              </span>
            )}
          </div>
          <div className="iw-score-track" role="progressbar" aria-valuenow={priorityScore} aria-valuemin={0} aria-valuemax={100}>
            <div className={scoreClass} style={{ width: `${priorityScore}%` }} />
          </div>
          {complaint.priorityFactors?.reasons?.length > 0 && (
            <ul style={{ marginTop: '0.5rem', paddingInlineStart: '1.1rem', fontSize: '0.78rem', color: 'var(--color-text-secondary)' }}>
              {complaint.priorityFactors.reasons.map((r, idx) => (
                <li key={idx}>{r}</li>
              ))}
            </ul>
          )}
          {complaint.priorityOverrideReason && (
            <div className="iw-muted" style={{ fontSize: '0.78rem', marginTop: '0.35rem' }}>
              <strong>Admin Priority Justification:</strong> {complaint.priorityOverrideReason}
            </div>
          )}
        </div>

        <div style={{ marginBottom: '1.25rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', marginBottom: '0.375rem' }}>
            <h2 style={{ fontSize: '1rem' }}>Description</h2>
            <button
              type="button"
              className="iw-btn iw-btn--ghost iw-btn--sm"
              onClick={handleTranslateToHindi}
              disabled={translating}
            >
              <Languages size={14} aria-hidden="true" />
              <span>{translating ? 'Translating...' : translatedDesc ? 'Hide Hindi Translation' : 'Translate (EN/HI)'}</span>
            </button>
          </div>
          <p style={{ whiteSpace: 'pre-wrap', color: 'var(--color-text-secondary)' }}>{complaint.description}</p>
          {translatedDesc && (
            <div className="iw-alert iw-alert--info" style={{ marginTop: '0.625rem', flexDirection: 'column', gap: '0.25rem' }}>
              <strong style={{ fontSize: '0.76rem' }}>Translated View (Original preserved above)</strong>
              <p lang="hi" style={{ fontSize: '0.88rem' }}>{translatedDesc}</p>
            </div>
          )}
        </div>

        <div style={{ padding: '0.875rem', background: 'var(--color-bg)', borderRadius: 'var(--radius-md)', border: '1px solid var(--color-border)' }}>
          <h2 style={{ fontSize: '0.9375rem', marginBottom: '0.375rem' }}>Location Details</h2>
          <p style={{ fontSize: '0.9rem' }}>
            {complaint.address}, {complaint.locality}, {complaint.city}, {complaint.state}
            {complaint.postalCode ? ` (${complaint.postalCode})` : ''}
          </p>
          {complaint.landmark && (
            <p className="iw-muted" style={{ fontSize: '0.84rem', marginTop: '0.25rem' }}>
              Nearby Landmark: {complaint.landmark}
            </p>
          )}
          <p className="iw-mono iw-muted" style={{ fontSize: '0.8rem', marginTop: '0.25rem' }}>
            Coordinates: {complaint.latitude}, {complaint.longitude}
          </p>
        </div>
      </section>

      {/* AI Assessments */}
      {complaint.aiAnalyses?.length > 0 && (
        <section className="iw-card" aria-label="AI inspection and verification history">
          <h2 style={{ fontSize: '1.0625rem', marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <Bot size={18} aria-hidden="true" />
            <span>AI Diagnostics & Repair Assessments</span>
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.625rem' }}>
            {complaint.aiAnalyses.map((a) => (
              <div key={a.id} style={{ padding: '0.85rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--color-border)', background: 'var(--color-bg)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.35rem' }}>
                  <strong style={{ fontSize: '0.84rem' }}>{a.analysisType.replace(/_/g, ' ')} ({a.model})</strong>
                  <span className="iw-badge iw-badge--medium">{a.reviewStatus.replace(/_/g, ' ')}</span>
                </div>
                <p style={{ fontSize: '0.84rem', color: 'var(--color-text-secondary)' }}>
                  {a.structuredResult?.riskAssessment || a.structuredResult?.visibleChangeSummary || a.structuredResult?.description}
                </p>
                <div className="iw-muted" style={{ fontSize: '0.74rem', marginTop: '0.3rem' }}>
                  Confidence: {a.confidence ? `${Math.round(a.confidence * 100)}%` : '—'} &bull; Advisory only — requires human approval
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Location Map */}
      <section className="iw-card" aria-label="Complaint location map">
        <h2 style={{ fontSize: '1.0625rem', marginBottom: '0.75rem' }}>Location Map</h2>
        <LeafletMap
          mode="single"
          latitude={complaint.latitude}
          longitude={complaint.longitude}
          zoom={15}
          ariaLabel={`Map pin for ${complaint.trackingId}`}
        />
      </section>

      {/* Citizen & Support Uploaded Photos */}
      <section className="iw-card" aria-label="Submitted photographs">
        <h2 style={{ fontSize: '1.0625rem', marginBottom: '0.75rem' }}>
          Submitted & Evidence Photographs ({citizenImages.length})
        </h2>
        {citizenImages.length === 0 ? (
          <p className="iw-muted">No photographs were uploaded with this complaint.</p>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))', gap: '0.75rem' }}>
            {citizenImages.map((img, idx) => {
              const url = buildImageUrl(complaint.id, img.id);
              return (
                <button
                  key={img.id}
                  type="button"
                  onClick={() => setPreviewImg({ url, label: `Submitted Evidence ${idx + 1}` })}
                  style={{ padding: 0, border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)', overflow: 'hidden', cursor: 'pointer', background: 'var(--color-bg)' }}
                >
                  <img src={url} alt={`Citizen evidence ${idx + 1} for ${complaint.trackingId}`} style={{ width: '100%', height: '140px', objectFit: 'cover' }} />
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Progress & Resolution Photographs */}
      {(progressImages.length > 0 || resolutionImages.length > 0) && (
        <section className="iw-card" aria-label="Repair evidence photographs">
          <h2 style={{ fontSize: '1.0625rem', marginBottom: '0.75rem' }}>
            Repair Progress & Completion Photographs ({progressImages.length + resolutionImages.length})
          </h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))', gap: '0.75rem' }}>
            {[...progressImages, ...resolutionImages].map((img, idx) => {
              const url = buildImageUrl(complaint.id, img.id);
              const label = img.imageType === 'PROGRESS_EVIDENCE' ? `Progress Photo ${idx + 1}` : `After Repair ${idx + 1}`;
              return (
                <button
                  key={img.id}
                  type="button"
                  onClick={() => setPreviewImg({ url, label })}
                  style={{ padding: 0, border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)', overflow: 'hidden', cursor: 'pointer', background: 'var(--color-bg)' }}
                >
                  <img src={url} alt={label} style={{ width: '100%', height: '140px', objectFit: 'cover' }} />
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Administrative Remarks */}
      <section className="iw-card" aria-label="Administrative remarks">
        <h2 style={{ fontSize: '1.0625rem', marginBottom: '0.75rem' }}>
          Official Remarks ({complaint.remarks?.length || 0})
        </h2>
        {!complaint.remarks?.length ? (
          <p className="iw-muted">No official remarks posted yet.</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.625rem' }}>
            {complaint.remarks.map((rem) => (
              <div
                key={rem.id}
                style={{
                  padding: '0.875rem',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--color-border)',
                  backgroundColor: rem.isResolutionRemark ? 'var(--status-resolved-bg)' : 'var(--color-bg)',
                }}
              >
                <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '0.5rem', marginBottom: '0.25rem' }}>
                  <strong style={{ fontSize: '0.84rem' }}>
                    {rem.author?.fullName || 'Administrator'}
                  </strong>
                  <span className="iw-muted" style={{ fontSize: '0.78rem' }}>
                    {formatDateTime(rem.createdAt)}
                  </span>
                </div>
                <p style={{ fontSize: '0.9rem' }}>{rem.content}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Immutable Status Timeline */}
      <section className="iw-card" aria-label="Status timeline">
        <h2 style={{ fontSize: '1.0625rem', marginBottom: '0.875rem' }}>Status Timeline</h2>
        <ol style={{ listStyle: 'none', padding: 0, display: 'flex', flexDirection: 'column', gap: '0.875rem' }}>
          {complaint.statusHistory?.map((item) => (
            <li
              key={item.id}
              style={{ borderInlineStart: '3px solid var(--color-primary)', paddingInlineStart: '0.875rem' }}
            >
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
                {item.toLifecycleStatus ? (
                  <LifecycleBadge lifecycleStatus={item.toLifecycleStatus} />
                ) : (
                  <StatusBadge status={item.toStatus} />
                )}
                <span className="iw-muted" style={{ fontSize: '0.8125rem' }}>
                  {formatDateTime(item.createdAt)}
                </span>
                {item.changedBy && (
                  <span className="iw-muted" style={{ fontSize: '0.8125rem' }}>
                    &bull; Updated by {item.changedBy.fullName} ({item.changedBy.role.replace(/_/g, ' ')})
                  </span>
                )}
              </div>
              {item.note && <p style={{ fontSize: '0.875rem', marginTop: '0.25rem' }}>{item.note}</p>}
            </li>
          ))}
        </ol>
      </section>

      {complaint.feedback && (
        <section className="iw-card" aria-label="Citizen resolution feedback">
          <h2 style={{ fontSize: '1.0625rem', marginBottom: '0.5rem' }}>Citizen Feedback</h2>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem', color: 'var(--status-pending-fg)', fontWeight: 700, marginBottom: '0.375rem' }}>
            <Star size={16} fill="currentColor" aria-hidden="true" />
            <span>Rating: {complaint.feedback.rating} / 5</span>
          </div>
          {complaint.feedback.comment && <p style={{ fontSize: '0.9rem' }}>{complaint.feedback.comment}</p>}
        </section>
      )}

      <ModalDialog
        open={Boolean(previewImg)}
        onClose={() => setPreviewImg(null)}
        title={previewImg?.label || 'Photograph Preview'}
        wide
      >
        {previewImg && (
          <img src={previewImg.url} alt={previewImg.label} style={{ width: '100%', maxHeight: '70dvh', objectFit: 'contain' }} />
        )}
      </ModalDialog>
    </div>
  );
}

import { useState } from 'react';
import { Star } from 'lucide-react';
import { buildImageUrl } from '../services/api.js';
import { LeafletMap } from './LeafletMap.jsx';
import { ModalDialog } from './ModalDialog.jsx';
import { formatDateTime, PriorityBadge, StatusBadge } from './StatusBadge.jsx';

export function ComplaintDetailView({ complaint, isAdminView = false }) {
  const [previewImg, setPreviewImg] = useState(null);

  if (!complaint) return null;

  const citizenImages = (complaint.images || []).filter((i) => i.imageType === 'CITIZEN_EVIDENCE');
  const resolutionImages = (complaint.images || []).filter((i) => i.imageType === 'RESOLUTION_EVIDENCE');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <section className="iw-card">
        <div className="iw-card-header">
          <div>
            <div className="iw-mono" style={{ fontWeight: 700, color: 'var(--color-primary)', fontSize: '0.9rem' }}>
              {complaint.trackingId}
            </div>
            <h1 style={{ fontSize: '1.5rem', marginTop: '0.25rem' }}>{complaint.title}</h1>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <StatusBadge status={complaint.status} />
            <PriorityBadge priority={complaint.priority} />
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

        <div style={{ marginBottom: '1.25rem' }}>
          <h2 style={{ fontSize: '1rem', marginBottom: '0.375rem' }}>Description</h2>
          <p style={{ whiteSpace: 'pre-wrap', color: 'var(--color-text-secondary)' }}>{complaint.description}</p>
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

      {/* Citizen Uploaded Photos */}
      <section className="iw-card" aria-label="Submitted photographs">
        <h2 style={{ fontSize: '1.0625rem', marginBottom: '0.75rem' }}>
          Submitted Photographs ({citizenImages.length})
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
                  style={{
                    padding: 0,
                    border: '1px solid var(--color-border)',
                    borderRadius: 'var(--radius-md)',
                    overflow: 'hidden',
                    cursor: 'pointer',
                    background: 'var(--color-bg)',
                  }}
                >
                  <img
                    src={url}
                    alt={`Citizen evidence ${idx + 1} for ${complaint.trackingId}`}
                    style={{ width: '100%', height: '140px', objectFit: 'cover' }}
                  />
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Resolution Photographs */}
      {resolutionImages.length > 0 && (
        <section className="iw-card" aria-label="Resolution evidence photographs">
          <h2 style={{ fontSize: '1.0625rem', marginBottom: '0.75rem' }}>
            Resolution Evidence Photographs ({resolutionImages.length})
          </h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))', gap: '0.75rem' }}>
            {resolutionImages.map((img, idx) => {
              const url = buildImageUrl(complaint.id, img.id);
              return (
                <button
                  key={img.id}
                  type="button"
                  onClick={() => setPreviewImg({ url, label: `Resolution Evidence ${idx + 1}` })}
                  style={{
                    padding: 0,
                    border: '1px solid var(--color-border)',
                    borderRadius: 'var(--radius-md)',
                    overflow: 'hidden',
                    cursor: 'pointer',
                    background: 'var(--color-bg)',
                  }}
                >
                  <img
                    src={url}
                    alt={`Resolution evidence ${idx + 1} for ${complaint.trackingId}`}
                    style={{ width: '100%', height: '140px', objectFit: 'cover' }}
                  />
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Administrative Remarks */}
      <section className="iw-card" aria-label="Administrative remarks">
        <h2 style={{ fontSize: '1.0625rem', marginBottom: '0.75rem' }}>
          Administrative Remarks ({complaint.remarks?.length || 0})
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
                    {rem.author?.fullName || 'Administrator'}{' '}
                    {!rem.isPublic && isAdminView && (
                      <span className="iw-badge iw-badge--medium" style={{ marginInlineStart: '0.35rem' }}>
                        Internal Note
                      </span>
                    )}
                    {rem.isResolutionRemark && (
                      <span className="iw-badge iw-badge--resolved" style={{ marginInlineStart: '0.35rem' }}>
                        Resolution Remark
                      </span>
                    )}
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
              style={{
                borderInlineStart: '3px solid var(--color-primary)',
                paddingInlineStart: '0.875rem',
              }}
            >
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
                <StatusBadge status={item.toStatus} />
                <span className="iw-muted" style={{ fontSize: '0.8125rem' }}>
                  {formatDateTime(item.createdAt)}
                </span>
                {item.changedBy && (
                  <span className="iw-muted" style={{ fontSize: '0.8125rem' }}>
                    &bull; Updated by {item.changedBy.fullName} ({item.changedBy.role.replace('_', ' ')})
                  </span>
                )}
              </div>
              {item.note && <p style={{ fontSize: '0.875rem', marginTop: '0.25rem' }}>{item.note}</p>}
            </li>
          ))}
        </ol>
      </section>

      {/* Citizen Feedback (read-only display if already submitted) */}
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
          <img
            src={previewImg.url}
            alt={previewImg.label}
            style={{ width: '100%', maxHeight: '70dvh', objectFit: 'contain' }}
          />
        )}
      </ModalDialog>
    </div>
  );
}

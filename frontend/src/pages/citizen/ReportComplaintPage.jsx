import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Copy, Crosshair, ImagePlus, Trash2 } from 'lucide-react';
import { api, getApiErrorMessage } from '../../services/api.js';
import { useToast } from '../../context/ToastContext.jsx';
import { LeafletMap } from '../../components/LeafletMap.jsx';
import { ErrorBanner } from '../../components/FeedbackStates.jsx';

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_FILE_SIZE = 5 * 1024 * 1024;
const MAX_FILES = 5;

export function ReportComplaintPage() {
  const { addToast } = useToast();
  const [categories, setCategories] = useState([]);
  const [submittedComplaint, setSubmittedComplaint] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [locating, setLocating] = useState(false);

  const [form, setForm] = useState({
    title: '',
    categoryId: '',
    description: '',
    state: '',
    city: '',
    locality: '',
    address: '',
    landmark: '',
    postalCode: '',
    latitude: '28.613900',
    longitude: '77.209000',
  });

  const [photos, setPhotos] = useState([]); // { id, file, previewUrl }
  const photosRef = useRef([]);
  photosRef.current = photos;

  useEffect(() => {
    api
      .get('/categories')
      .then((res) => {
        const list = res.data?.data?.categories || [];
        setCategories(list);
        if (list.length > 0) {
          setForm((prev) => (prev.categoryId ? prev : { ...prev, categoryId: list[0].id }));
        }
      })
      .catch(() => {});

    return () => {
      for (const p of photosRef.current) {
        URL.revokeObjectURL(p.previewUrl);
      }
    };
  }, []);

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      addToast('Geolocation is not supported by your browser.', { variant: 'warning' });
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setForm((prev) => ({
          ...prev,
          latitude: pos.coords.latitude.toFixed(6),
          longitude: pos.coords.longitude.toFixed(6),
        }));
        setLocating(false);
        addToast('Current coordinates captured. You may fine-tune the marker on the map.', { variant: 'success' });
      },
      (geoErr) => {
        setLocating(false);
        addToast(geoErr.message || 'Location permission was denied. Please select coordinates on the map.', {
          variant: 'warning',
        });
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleFileChange = (e) => {
    const selected = Array.from(e.target.files || []);
    e.target.value = '';
    if (selected.length === 0) return;

    const remainingSlots = MAX_FILES - photos.length;
    if (remainingSlots <= 0) {
      addToast(`Maximum ${MAX_FILES} photographs allowed per complaint.`, { variant: 'warning' });
      return;
    }

    const accepted = [];
    for (const file of selected.slice(0, remainingSlots)) {
      if (!ALLOWED_TYPES.has(file.type)) {
        addToast(`${file.name}: Only JPEG, PNG, and WebP photographs are allowed.`, { variant: 'error' });
        continue;
      }
      if (file.size > MAX_FILE_SIZE) {
        addToast(`${file.name}: Exceeds maximum size of 5 MB.`, { variant: 'error' });
        continue;
      }
      accepted.push({
        id: `${file.name}-${Date.now()}-${Math.random()}`,
        file,
        previewUrl: URL.createObjectURL(file),
      });
    }

    if (selected.length > remainingSlots) {
      addToast(`Only ${remainingSlots} more photograph(s) could be added (max ${MAX_FILES}).`, {
        variant: 'warning',
      });
    }

    if (accepted.length > 0) {
      setPhotos((prev) => [...prev, ...accepted]);
    }
  };

  const removePhoto = (photoId) => {
    setPhotos((prev) => {
      const target = prev.find((p) => p.id === photoId);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((p) => p.id !== photoId);
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const lat = Number(form.latitude);
    const lng = Number(form.longitude);
    if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) {
      setError('Latitude must be between -90 and 90, and Longitude between -180 and 180.');
      return;
    }

    const payload = new FormData();
    Object.entries(form).forEach(([k, v]) => {
      if (v !== '' && v !== null && v !== undefined) {
        payload.append(k, String(v).trim());
      }
    });
    photos.forEach((p) => {
      payload.append('images', p.file);
    });

    setSubmitting(true);
    try {
      const res = await api.post('/complaints', payload, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const created = res.data?.data?.complaint;
      setSubmittedComplaint(created);
      photos.forEach((p) => URL.revokeObjectURL(p.previewUrl));
      setPhotos([]);
      addToast(`Complaint ${created?.trackingId} submitted successfully.`, { variant: 'success' });
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to submit complaint. Please review your fields.'));
    } finally {
      setSubmitting(false);
    }
  };

  if (submittedComplaint) {
    return (
      <div className="iw-card" style={{ maxWidth: '680px', marginInline: 'auto', padding: '2rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem', color: 'var(--status-resolved-fg)' }}>
          <CheckCircle2 size={28} aria-hidden="true" />
          <h1 style={{ fontSize: '1.5rem' }}>Complaint Registered</h1>
        </div>
        <p className="iw-muted" style={{ marginBottom: '1.25rem' }}>
          Your infrastructure complaint has been logged in PostgreSQL and routed for administrative review. Save your tracking ID below for status lookup.
        </p>

        <div
          style={{
            padding: '1rem 1.25rem',
            backgroundColor: 'var(--color-bg)',
            border: '1px solid var(--color-border-strong)',
            borderRadius: 'var(--radius-md)',
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '0.75rem',
            marginBottom: '1.5rem',
          }}
        >
          <div>
            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--color-text-secondary)', textTransform: 'uppercase' }}>
              Unique Tracking ID
            </div>
            <div className="iw-mono" style={{ fontSize: '1.375rem', fontWeight: 700, color: 'var(--color-primary)' }}>
              {submittedComplaint.trackingId}
            </div>
          </div>
          <button
            type="button"
            className="iw-btn iw-btn--secondary iw-btn--sm"
            onClick={() => {
              navigator.clipboard?.writeText(submittedComplaint.trackingId);
              addToast('Tracking ID copied to clipboard.', { variant: 'info' });
            }}
          >
            <Copy size={15} aria-hidden="true" />
            <span>Copy ID</span>
          </button>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem' }}>
          <Link to={`/citizen/complaints/${submittedComplaint.id}`} className="iw-btn iw-btn--primary">
            View Complaint Details
          </Link>
          <button
            type="button"
            className="iw-btn iw-btn--secondary"
            onClick={() => {
              setSubmittedComplaint(null);
              setForm((prev) => ({
                ...prev,
                title: '',
                description: '',
                locality: '',
                address: '',
                landmark: '',
                postalCode: '',
              }));
            }}
          >
            Report Another Issue
          </button>
        </div>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: '920px', marginInline: 'auto' }}>
      <div style={{ marginBottom: '1.25rem' }}>
        <h1>Report an Infrastructure Issue</h1>
        <p className="iw-muted">
          Provide accurate details, map coordinates, and supporting photographs to accelerate municipal resolution.
        </p>
      </div>

      {error && (
        <div style={{ marginBottom: '1.25rem' }}>
          <ErrorBanner message={error} />
        </div>
      )}

      <form className="iw-form" onSubmit={handleSubmit}>
        {/* Section 1: Issue Information */}
        <section className="iw-card" aria-labelledby="sec-issue">
          <h2 id="sec-issue" style={{ fontSize: '1.125rem', marginBottom: '1rem' }}>
            1. Issue Information
          </h2>
          <div className="iw-form">
            <div className="iw-field">
              <label htmlFor="comp-title" className="iw-label">
                Complaint Title <span className="iw-required-mark" aria-hidden="true">*</span>
              </label>
              <span id="comp-title-hint" className="iw-hint">Concise summary (5–160 characters), e.g., "Deep pothole near Elm Street intersection"</span>
              <input
                id="comp-title"
                name="title"
                type="text"
                className="iw-input"
                minLength={5}
                maxLength={160}
                aria-describedby="comp-title-hint"
                value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                required
              />
            </div>

            <div className="iw-field">
              <label htmlFor="comp-category" className="iw-label">
                Infrastructure Category <span className="iw-required-mark" aria-hidden="true">*</span>
              </label>
              <select
                id="comp-category"
                name="categoryId"
                className="iw-select"
                value={form.categoryId}
                onChange={(e) => setForm((f) => ({ ...f, categoryId: e.target.value }))}
                required
              >
                <option value="">Select category...</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="iw-field">
              <label htmlFor="comp-desc" className="iw-label">
                Detailed Description <span className="iw-required-mark" aria-hidden="true">*</span>
              </label>
              <span id="comp-desc-hint" className="iw-hint">
                Describe severity, safety hazards, and how long the issue has persisted (min 15 characters).
              </span>
              <textarea
                id="comp-desc"
                name="description"
                className="iw-textarea"
                minLength={15}
                maxLength={4000}
                aria-describedby="comp-desc-hint"
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                required
              />
            </div>
          </div>
        </section>

        {/* Section 2: Location & Interactive Map */}
        <section className="iw-card" aria-labelledby="sec-location">
          <div className="iw-card-header">
            <h2 id="sec-location" style={{ fontSize: '1.125rem' }}>
              2. Location & Map Pin
            </h2>
            <button
              type="button"
              className="iw-btn iw-btn--secondary iw-btn--sm"
              onClick={handleUseCurrentLocation}
              disabled={locating}
            >
              <Crosshair size={16} aria-hidden="true" />
              <span>{locating ? 'Locating...' : 'Use Current Location'}</span>
            </button>
          </div>

          <div className="iw-form">
            <p className="iw-hint">
              Click anywhere on the map or drag the blue pin to adjust exact coordinates.
            </p>
            <LeafletMap
              mode="picker"
              latitude={Number(form.latitude)}
              longitude={Number(form.longitude)}
              onLocationChange={({ latitude, longitude }) =>
                setForm((f) => ({ ...f, latitude: String(latitude), longitude: String(longitude) }))
              }
              ariaLabel="Select complaint location on map"
            />

            <div className="iw-field-grid">
              <div className="iw-field">
                <label htmlFor="comp-lat" className="iw-label">
                  Latitude <span className="iw-required-mark" aria-hidden="true">*</span>
                </label>
                <input
                  id="comp-lat"
                  name="latitude"
                  type="number"
                  step="any"
                  min={-90}
                  max={90}
                  className="iw-input iw-mono"
                  value={form.latitude}
                  onChange={(e) => setForm((f) => ({ ...f, latitude: e.target.value }))}
                  required
                />
              </div>
              <div className="iw-field">
                <label htmlFor="comp-lng" className="iw-label">
                  Longitude <span className="iw-required-mark" aria-hidden="true">*</span>
                </label>
                <input
                  id="comp-lng"
                  name="longitude"
                  type="number"
                  step="any"
                  min={-180}
                  max={180}
                  className="iw-input iw-mono"
                  value={form.longitude}
                  onChange={(e) => setForm((f) => ({ ...f, longitude: e.target.value }))}
                  required
                />
              </div>
            </div>

            <div className="iw-field-grid">
              <div className="iw-field">
                <label htmlFor="comp-state" className="iw-label">
                  State / Province <span className="iw-required-mark" aria-hidden="true">*</span>
                </label>
                <input
                  id="comp-state"
                  name="state"
                  type="text"
                  className="iw-input"
                  autoComplete="address-level1"
                  value={form.state}
                  onChange={(e) => setForm((f) => ({ ...f, state: e.target.value }))}
                  required
                />
              </div>
              <div className="iw-field">
                <label htmlFor="comp-city" className="iw-label">
                  City <span className="iw-required-mark" aria-hidden="true">*</span>
                </label>
                <input
                  id="comp-city"
                  name="city"
                  type="text"
                  className="iw-input"
                  autoComplete="address-level2"
                  value={form.city}
                  onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))}
                  required
                />
              </div>
              <div className="iw-field">
                <label htmlFor="comp-locality" className="iw-label">
                  Locality / Ward <span className="iw-required-mark" aria-hidden="true">*</span>
                </label>
                <input
                  id="comp-locality"
                  name="locality"
                  type="text"
                  className="iw-input"
                  value={form.locality}
                  onChange={(e) => setForm((f) => ({ ...f, locality: e.target.value }))}
                  required
                />
              </div>
            </div>

            <div className="iw-field">
              <label htmlFor="comp-address" className="iw-label">
                Complete Street Address <span className="iw-required-mark" aria-hidden="true">*</span>
              </label>
              <textarea
                id="comp-address"
                name="address"
                className="iw-textarea"
                style={{ minHeight: '76px' }}
                autoComplete="street-address"
                value={form.address}
                onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
                required
              />
            </div>

            <div className="iw-field-grid">
              <div className="iw-field">
                <label htmlFor="comp-landmark" className="iw-label">Nearby Landmark</label>
                <input
                  id="comp-landmark"
                  name="landmark"
                  type="text"
                  className="iw-input"
                  value={form.landmark}
                  onChange={(e) => setForm((f) => ({ ...f, landmark: e.target.value }))}
                />
              </div>
              <div className="iw-field">
                <label htmlFor="comp-postal" className="iw-label">Postal Code</label>
                <input
                  id="comp-postal"
                  name="postalCode"
                  type="text"
                  className="iw-input"
                  autoComplete="postal-code"
                  value={form.postalCode}
                  onChange={(e) => setForm((f) => ({ ...f, postalCode: e.target.value }))}
                />
              </div>
            </div>
          </div>
        </section>

        {/* Section 3: Photographs */}
        <section className="iw-card" aria-labelledby="sec-photos">
          <h2 id="sec-photos" style={{ fontSize: '1.125rem', marginBottom: '0.5rem' }}>
            3. Photographic Evidence (Optional)
          </h2>
          <p className="iw-hint" style={{ marginBottom: '1rem' }}>
            Upload up to 5 photographs (JPEG, PNG, or WebP, max 5 MB each). Metadata is automatically stripped on upload.
          </p>

          <div style={{ marginBottom: '1rem' }}>
            <label htmlFor="comp-photos" className="iw-btn iw-btn--secondary" style={{ cursor: 'pointer' }}>
              <ImagePlus size={18} aria-hidden="true" />
              <span>Select Photographs ({photos.length}/{MAX_FILES})</span>
            </label>
            <input
              id="comp-photos"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              className="visually-hidden"
              onChange={handleFileChange}
              disabled={photos.length >= MAX_FILES}
            />
          </div>

          {photos.length > 0 && (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))',
                gap: '0.875rem',
              }}
            >
              {photos.map((photo) => (
                <div
                  key={photo.id}
                  style={{
                    border: '1px solid var(--color-border)',
                    borderRadius: 'var(--radius-md)',
                    overflow: 'hidden',
                    background: 'var(--color-bg)',
                  }}
                >
                  <img
                    src={photo.previewUrl}
                    alt={`Preview of ${photo.file.name}`}
                    style={{ width: '100%', height: '120px', objectFit: 'cover' }}
                  />
                  <div style={{ padding: '0.5rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.25rem' }}>
                    <span style={{ fontSize: '0.75rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {photo.file.name}
                    </span>
                    <button
                      type="button"
                      className="iw-btn iw-btn--ghost iw-btn--sm"
                      aria-label={`Remove ${photo.file.name}`}
                      onClick={() => removePhoto(photo.id)}
                      style={{ color: 'var(--status-critical-fg)', minHeight: '28px', padding: '0.25rem' }}
                    >
                      <Trash2 size={14} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
          <Link to="/citizen" className="iw-btn iw-btn--secondary">
            Cancel
          </Link>
          <button type="submit" className="iw-btn iw-btn--primary" disabled={submitting}>
            {submitting ? 'Submitting Complaint...' : 'Submit Infrastructure Complaint'}
          </button>
        </div>
      </form>
    </div>
  );
}

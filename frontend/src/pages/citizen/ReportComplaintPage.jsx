import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Copy,
  Crosshair,
  ImagePlus,
  Mic,
  Save,
  Search,
  ThumbsUp,
  Trash2,
} from 'lucide-react';
import { api, getApiErrorMessage } from '../../services/api.js';
import { useToast } from '../../context/ToastContext.jsx';
import { LeafletMap } from '../../components/LeafletMap.jsx';
import { ErrorBanner } from '../../components/FeedbackStates.jsx';
import { StatusBadge } from '../../components/StatusBadge.jsx';
import { saveOfflineDraft } from '../../utils/offlineDrafts.js';

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_FILE_SIZE = 5 * 1024 * 1024;
const MAX_FILES = 5;

export function ReportComplaintPage() {
  const { addToast } = useToast();
  const [searchParams] = useSearchParams();
  const [categories, setCategories] = useState([]);
  const [submittedComplaint, setSubmittedComplaint] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [locating, setLocating] = useState(false);

  // AI & Duplicate detection state
  const [analyzingAi, setAnalyzingAi] = useState(false);
  const [aiResult, setAiResult] = useState(null);
  const [aiAnalysisId, setAiAnalysisId] = useState('');
  const [checkingDupes, setCheckingDupes] = useState(false);
  const [duplicateCandidates, setDuplicateCandidates] = useState([]);
  const [duplicatesChecked, setDuplicatesChecked] = useState(false);
  const [listeningVoice, setListeningVoice] = useState(false);

  const [form, setForm] = useState({
    title: '',
    categoryId: '',
    description: '',
    state: '',
    city: '',
    locality: '',
    address: searchParams.get('address') || '',
    landmark: '',
    postalCode: '',
    assetId: searchParams.get('assetId') || '',
    latitude: searchParams.get('lat') || '28.613900',
    longitude: searchParams.get('lng') || '77.209000',
  });

  const [photos, setPhotos] = useState([]);
  const photosRef = useRef([]);

  useEffect(() => {
    photosRef.current = photos;
  }, [photos]);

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
        addToast('Current coordinates captured.', { variant: 'success' });
      },
      (geoErr) => {
        setLocating(false);
        addToast(geoErr.message || 'Location permission was denied. Please adjust pin on the map.', {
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

  const handleAnalyzeWithAi = async () => {
    if (photos.length === 0) {
      addToast('Select at least one photograph first for Gemini AI damage analysis.', { variant: 'warning' });
      return;
    }
    setAnalyzingAi(true);
    try {
      const fd = new FormData();
      fd.append('image', photos[0].file);
      const selectedCat = categories.find((c) => c.id === form.categoryId);
      if (selectedCat) fd.append('categoryHint', selectedCat.name);
      if (form.description) fd.append('notes', form.description);

      const res = await api.post('/ai/analyze-damage', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const payload = res.data?.data || {};
      const analysis = payload.analysis;
      setAiResult(analysis);
      setAiAnalysisId(payload.analysisId || '');

      // Pre-fill editable fields without locking user changes
      setForm((prev) => ({
        ...prev,
        title: prev.title || analysis?.suggestedTitle || prev.title,
        description: prev.description || analysis?.description || prev.description,
        categoryId: payload.matchedCategoryId || prev.categoryId,
      }));
      addToast('AI damage assessment ready. Review and edit fields as needed.', { variant: 'success' });
    } catch (err) {
      addToast(getApiErrorMessage(err, 'AI image analysis is temporarily unavailable.'), { variant: 'warning' });
    } finally {
      setAnalyzingAi(false);
    }
  };

  const handleVoiceEntry = () => {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      addToast('Voice-to-text is not supported in this browser.', { variant: 'warning' });
      return;
    }
    const recognition = new SpeechRec();
    recognition.lang = 'en-US';
    recognition.interimResults = false;
    setListeningVoice(true);
    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        setForm((prev) => ({
          ...prev,
          description: prev.description ? `${prev.description} ${transcript}` : transcript,
        }));
      }
    };
    recognition.onerror = () => setListeningVoice(false);
    recognition.onend = () => setListeningVoice(false);
    recognition.start();
  };

  const handleCheckDuplicates = async () => {
    setCheckingDupes(true);
    try {
      const res = await api.post('/complaints/check-duplicates', {
        latitude: Number(form.latitude),
        longitude: Number(form.longitude),
        categoryId: form.categoryId || undefined,
        title: form.title,
        description: form.description,
      });
      const candidates = res.data?.data?.candidates || [];
      setDuplicateCandidates(candidates);
      setDuplicatesChecked(true);
      if (candidates.length === 0) {
        addToast('No similar nearby complaints found within threshold.', { variant: 'info' });
      }
    } catch (err) {
      addToast(getApiErrorMessage(err, 'Unable to check nearby duplicates right now.'), { variant: 'warning' });
    } finally {
      setCheckingDupes(false);
    }
  };

  const handleSupportExisting = async (targetId, trackingId) => {
    try {
      const fd = new FormData();
      fd.append('comment', 'Confirmed same infrastructure issue from nearby resident.');
      photos.slice(0, 2).forEach((p) => fd.append('images', p.file));
      await api.post(`/complaints/${targetId}/support`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      addToast(`Endorsed existing report ${trackingId}. Priority score updated!`, { variant: 'success' });
      setDuplicateCandidates((prev) => prev.map((c) => (c.id === targetId ? { ...c, supported: true, supportCount: c.supportCount + 1 } : c)));
    } catch (err) {
      addToast(getApiErrorMessage(err, 'Could not endorse this complaint.'), { variant: 'error' });
    }
  };

  const handleSaveOfflineDraft = async () => {
    try {
      await saveOfflineDraft({ form, photos });
      window.dispatchEvent(new CustomEvent('iw:drafts-updated'));
      addToast('Draft saved securely to local IndexedDB for offline sync.', { variant: 'success' });
    } catch {
      addToast('Could not save offline draft in this browser.', { variant: 'error' });
    }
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

    if (!navigator.onLine) {
      await handleSaveOfflineDraft();
      return;
    }

    const payload = new FormData();
    Object.entries(form).forEach(([k, v]) => {
      if (v !== '' && v !== null && v !== undefined) {
        payload.append(k, String(v).trim());
      }
    });
    if (aiAnalysisId) {
      payload.append('aiAnalysisId', aiAnalysisId);
    }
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
          Your report has been logged with Smart Priority Score <strong>{submittedComplaint.priorityScore}/100</strong> and routed for administrative verification.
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
              setAiResult(null);
              setAiAnalysisId('');
              setDuplicateCandidates([]);
              setDuplicatesChecked(false);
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
    <div style={{ maxWidth: '940px', marginInline: 'auto' }}>
      <div style={{ marginBottom: '1.25rem' }}>
        <h1>Report an Infrastructure Issue</h1>
        <p className="iw-muted">
          Upload photos for Gemini AI assistance, verify location pins, and check nearby duplicates before submitting.
        </p>
      </div>

      {error && (
        <div style={{ marginBottom: '1.25rem' }}>
          <ErrorBanner message={error} />
        </div>
      )}

      <form className="iw-form" onSubmit={handleSubmit}>
        {/* Section 1: Photos + Gemini AI Analysis */}
        <section className="iw-card" aria-labelledby="sec-photos">
          <div className="iw-card-header">
            <h2 id="sec-photos" style={{ fontSize: '1.125rem' }}>
              1. Photographic Evidence & AI Damage Diagnostics
            </h2>
            <button
              type="button"
              className="iw-btn iw-btn--accent iw-btn--sm"
              onClick={handleAnalyzeWithAi}
              disabled={analyzingAi || photos.length === 0}
            >
              <Bot size={16} aria-hidden="true" />
              <span>{analyzingAi ? 'Analyzing Photo...' : 'Analyze Photo with Gemini AI'}</span>
            </button>
          </div>

          <p className="iw-hint" style={{ marginBottom: '0.875rem' }}>
            Upload up to 5 JPEG, PNG, or WebP photos (max 5 MB each). EXIF/GPS metadata is stripped on the server.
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
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: '0.875rem', marginBottom: '1rem' }}>
              {photos.map((photo) => (
                <div key={photo.id} style={{ border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)', overflow: 'hidden', background: 'var(--color-bg)' }}>
                  <img src={photo.previewUrl} alt={`Preview of ${photo.file.name}`} style={{ width: '100%', height: '120px', objectFit: 'cover' }} />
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

          {aiResult && (
            <div className="iw-alert iw-alert--info" style={{ flexDirection: 'column', gap: '0.5rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', flexWrap: 'wrap', gap: '0.5rem' }}>
                <strong>
                  Gemini Assessment: {aiResult.category} &bull; Severity {aiResult.severity} (Confidence {Math.round((aiResult.confidence || 0) * 100)}%)
                </strong>
                <span className="iw-badge iw-badge--medium">Recommended Dept: {aiResult.suggestedDepartment}</span>
              </div>
              <p style={{ fontSize: '0.84rem' }}>
                <strong>Risk:</strong> {aiResult.riskAssessment} &bull; <strong>Suggested Action:</strong> {aiResult.recommendedAction}
              </p>
              <p className="iw-muted" style={{ fontSize: '0.76rem' }}>
                {aiResult.disclaimer} You can freely edit all fields below before submitting.
              </p>
            </div>
          )}
        </section>

        {/* Section 2: Issue Information */}
        <section className="iw-card" aria-labelledby="sec-issue">
          <div className="iw-card-header">
            <h2 id="sec-issue" style={{ fontSize: '1.125rem' }}>2. Issue Information</h2>
            <button
              type="button"
              className="iw-btn iw-btn--secondary iw-btn--sm"
              onClick={handleVoiceEntry}
              disabled={listeningVoice}
            >
              <Mic size={15} aria-hidden="true" />
              <span>{listeningVoice ? 'Listening...' : 'Voice-to-Text Description'}</span>
            </button>
          </div>
          <div className="iw-form">
            <div className="iw-field">
              <label htmlFor="comp-title" className="iw-label">
                Complaint Title <span className="iw-required-mark" aria-hidden="true">*</span>
              </label>
              <span id="comp-title-hint" className="iw-hint">Concise summary (5–160 characters)</span>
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
                  <option key={cat.id} value={cat.id}>{cat.name}</option>
                ))}
              </select>
            </div>

            <div className="iw-field">
              <label htmlFor="comp-desc" className="iw-label">
                Detailed Description <span className="iw-required-mark" aria-hidden="true">*</span>
              </label>
              <span id="comp-desc-hint" className="iw-hint">
                Describe severity, safety hazards, and duration (min 15 characters).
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

        {/* Section 3: Location & Duplicate Check */}
        <section className="iw-card" aria-labelledby="sec-location">
          <div className="iw-card-header">
            <h2 id="sec-location" style={{ fontSize: '1.125rem' }}>3. Location Pin & Duplicate Check</h2>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="iw-btn iw-btn--secondary iw-btn--sm"
                onClick={handleUseCurrentLocation}
                disabled={locating}
              >
                <Crosshair size={15} aria-hidden="true" />
                <span>{locating ? 'Locating...' : 'Use GPS Location'}</span>
              </button>
              <button
                type="button"
                className="iw-btn iw-btn--secondary iw-btn--sm"
                onClick={handleCheckDuplicates}
                disabled={checkingDupes}
              >
                <Search size={15} aria-hidden="true" />
                <span>{checkingDupes ? 'Checking...' : 'Check Nearby Duplicates'}</span>
              </button>
            </div>
          </div>

          <div className="iw-form">
            {duplicatesChecked && duplicateCandidates.length > 0 && (
              <div className="iw-alert iw-alert--warning" style={{ flexDirection: 'column', gap: '0.625rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <AlertTriangle size={18} aria-hidden="true" />
                  <strong>Possible Nearby Duplicates Detected ({duplicateCandidates.length})</strong>
                </div>
                <p style={{ fontSize: '0.84rem' }}>
                  You can endorse an existing report with your evidence instead of submitting a duplicate, or continue submitting a separate report below.
                </p>
                {duplicateCandidates.map((cand) => (
                  <div
                    key={cand.id}
                    style={{
                      width: '100%',
                      padding: '0.75rem',
                      background: 'var(--color-surface)',
                      border: '1px solid var(--color-border-strong)',
                      borderRadius: 'var(--radius-md)',
                      display: 'flex',
                      flexWrap: 'wrap',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '0.75rem',
                    }}
                  >
                    <div>
                      <div className="iw-mono" style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--color-primary)' }}>
                        {cand.trackingId} &bull; {Math.round(cand.distanceMeters)}m away &bull; {Math.round(cand.similarityScore * 100)}% match
                      </div>
                      <div style={{ fontWeight: 600 }}>{cand.title}</div>
                      <div className="iw-muted" style={{ fontSize: '0.78rem' }}>
                        {cand.reasons?.join(' • ')}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                      <StatusBadge status={cand.status} />
                      <button
                        type="button"
                        className="iw-btn iw-btn--primary iw-btn--sm"
                        disabled={cand.supported}
                        onClick={() => handleSupportExisting(cand.id, cand.trackingId)}
                      >
                        <ThumbsUp size={14} aria-hidden="true" />
                        <span>{cand.supported ? 'Supported' : `Support (${cand.supportCount})`}</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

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
                <label htmlFor="comp-lat" className="iw-label">Latitude <span className="iw-required-mark" aria-hidden="true">*</span></label>
                <input id="comp-lat" name="latitude" type="number" step="any" min={-90} max={90} className="iw-input iw-mono" value={form.latitude} onChange={(e) => setForm((f) => ({ ...f, latitude: e.target.value }))} required />
              </div>
              <div className="iw-field">
                <label htmlFor="comp-lng" className="iw-label">Longitude <span className="iw-required-mark" aria-hidden="true">*</span></label>
                <input id="comp-lng" name="longitude" type="number" step="any" min={-180} max={180} className="iw-input iw-mono" value={form.longitude} onChange={(e) => setForm((f) => ({ ...f, longitude: e.target.value }))} required />
              </div>
            </div>

            <div className="iw-field-grid">
              <div className="iw-field">
                <label htmlFor="comp-state" className="iw-label">State / Province <span className="iw-required-mark" aria-hidden="true">*</span></label>
                <input id="comp-state" name="state" type="text" className="iw-input" autoComplete="address-level1" value={form.state} onChange={(e) => setForm((f) => ({ ...f, state: e.target.value }))} required />
              </div>
              <div className="iw-field">
                <label htmlFor="comp-city" className="iw-label">City <span className="iw-required-mark" aria-hidden="true">*</span></label>
                <input id="comp-city" name="city" type="text" className="iw-input" autoComplete="address-level2" value={form.city} onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))} required />
              </div>
              <div className="iw-field">
                <label htmlFor="comp-locality" className="iw-label">Locality / Ward <span className="iw-required-mark" aria-hidden="true">*</span></label>
                <input id="comp-locality" name="locality" type="text" className="iw-input" value={form.locality} onChange={(e) => setForm((f) => ({ ...f, locality: e.target.value }))} required />
              </div>
            </div>

            <div className="iw-field">
              <label htmlFor="comp-address" className="iw-label">Complete Street Address <span className="iw-required-mark" aria-hidden="true">*</span></label>
              <textarea id="comp-address" name="address" className="iw-textarea" style={{ minHeight: '72px' }} autoComplete="street-address" value={form.address} onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))} required />
            </div>

            <div className="iw-field-grid">
              <div className="iw-field">
                <label htmlFor="comp-landmark" className="iw-label">Nearby Landmark</label>
                <input id="comp-landmark" name="landmark" type="text" className="iw-input" value={form.landmark} onChange={(e) => setForm((f) => ({ ...f, landmark: e.target.value }))} />
              </div>
              <div className="iw-field">
                <label htmlFor="comp-postal" className="iw-label">Postal Code</label>
                <input id="comp-postal" name="postalCode" type="text" className="iw-input" autoComplete="postal-code" value={form.postalCode} onChange={(e) => setForm((f) => ({ ...f, postalCode: e.target.value }))} />
              </div>
            </div>
          </div>
        </section>

        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '0.75rem' }}>
          <button type="button" className="iw-btn iw-btn--secondary" onClick={handleSaveOfflineDraft}>
            <Save size={16} aria-hidden="true" />
            <span>Save Offline Draft</span>
          </button>
          <div style={{ display: 'flex', gap: '0.75rem' }}>
            <Link to="/citizen" className="iw-btn iw-btn--secondary">Cancel</Link>
            <button type="submit" className="iw-btn iw-btn--primary" disabled={submitting}>
              {submitting ? 'Submitting Complaint...' : 'Submit Infrastructure Complaint'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

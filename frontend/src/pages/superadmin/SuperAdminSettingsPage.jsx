import { useEffect, useState } from 'react';
import { api, getApiErrorMessage } from '../../services/api.js';
import { useToast } from '../../context/ToastContext.jsx';
import { ErrorBanner, LoadingSkeleton } from '../../components/FeedbackStates.jsx';

export function SuperAdminSettingsPage() {
  const { addToast } = useToast();
  const [settings, setSettings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const loadSettings = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/super-admin/settings');
      setSettings(res.data?.data?.settings || []);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load platform settings.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSettings();
  }, []);

  const updateValue = (key, value) => {
    setSettings((prev) => prev.map((s) => (s.key === key ? { ...s, value } : s)));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.patch('/super-admin/settings', {
        settings: settings.map((s) => ({
          key: s.key,
          value: s.value,
        })),
      });
      addToast('Platform configuration & feature flags saved.', { variant: 'success' });
      await loadSettings();
    } catch (err) {
      addToast(getApiErrorMessage(err, 'Unable to save settings.'), { variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const featureFlags = settings.filter((s) => s.key.startsWith('feature_'));
  const generalSettings = settings.filter((s) => !s.key.startsWith('feature_'));

  return (
    <div style={{ maxWidth: '860px', marginInline: 'auto' }}>
      <div style={{ marginBottom: '1.25rem' }}>
        <h1>Platform Settings &amp; Feature Flags</h1>
        <p className="iw-muted">
          Configure global operational thresholds and runtime module toggles across InfraWatch AI.
        </p>
      </div>

      {error && <ErrorBanner message={error} onRetry={loadSettings} />}
      {loading ? (
        <LoadingSkeleton rows={5} height={58} />
      ) : (
        <form className="iw-form" onSubmit={handleSave} style={{ gap: '1.25rem' }}>
          {featureFlags.length > 0 && (
            <section className="iw-card">
              <h2 style={{ fontSize: '1.05rem', marginBottom: '0.35rem' }}>Feature Flags</h2>
              <p className="iw-hint" style={{ marginBottom: '0.9rem' }}>
                Master environment switches (such as <code>AI_ENABLED</code>) override database toggles when disabled on the server.
              </p>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: '0.75rem' }}>
                {featureFlags.map((flag) => (
                  <label
                    key={flag.key}
                    htmlFor={`set-${flag.key}`}
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: '0.6rem',
                      padding: '0.75rem',
                      border: '1px solid var(--color-border)',
                      borderRadius: 'var(--radius-md)',
                      cursor: 'pointer',
                    }}
                  >
                    <input
                      id={`set-${flag.key}`}
                      type="checkbox"
                      checked={flag.value === 'true'}
                      onChange={(e) => updateValue(flag.key, e.target.checked ? 'true' : 'false')}
                      style={{ marginTop: '0.2rem' }}
                    />
                    <div>
                      <div className="iw-mono" style={{ fontSize: '0.82rem', fontWeight: 700 }}>{flag.key}</div>
                      {flag.description && <div className="iw-muted" style={{ fontSize: '0.78rem' }}>{flag.description}</div>}
                    </div>
                  </label>
                ))}
              </div>
            </section>
          )}

          <section className="iw-card" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <h2 style={{ fontSize: '1.05rem', margin: 0 }}>Operational Parameters</h2>
            {generalSettings.map((item) => (
              <div key={item.key} className="iw-field">
                <label htmlFor={`set-${item.key}`} className="iw-label iw-mono">
                  {item.key}
                </label>
                {item.description && <span className="iw-hint">{item.description}</span>}
                <input
                  id={`set-${item.key}`}
                  type="text"
                  className="iw-input"
                  value={item.value}
                  onChange={(e) => updateValue(item.key, e.target.value)}
                  required
                />
              </div>
            ))}
            <div>
              <button type="submit" className="iw-btn iw-btn--primary" disabled={saving}>
                {saving ? 'Saving Configuration...' : 'Save Platform Configuration'}
              </button>
            </div>
          </section>
        </form>
      )}
    </div>
  );
}

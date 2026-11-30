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
      addToast('Platform configuration saved.', { variant: 'success' });
      await loadSettings();
    } catch (err) {
      addToast(getApiErrorMessage(err, 'Unable to save settings.'), { variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ maxWidth: '780px', marginInline: 'auto' }}>
      <div style={{ marginBottom: '1.25rem' }}>
        <h1>Platform Settings</h1>
        <p className="iw-muted">Configure global operational parameters for InfraWatch.</p>
      </div>

      {error && <ErrorBanner message={error} onRetry={loadSettings} />}
      {loading ? (
        <LoadingSkeleton rows={5} height={58} />
      ) : (
        <form className="iw-card iw-form" onSubmit={handleSave}>
          {settings.map((item) => (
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
              {saving ? 'Saving Settings...' : 'Save Platform Settings'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

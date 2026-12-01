import { useCallback, useEffect, useState } from 'react';
import { RefreshCw, WifiOff } from 'lucide-react';
import { api, getApiErrorMessage } from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useI18n } from '../utils/i18n.jsx';
import { deleteOfflineDraft, listOfflineDrafts } from '../utils/offlineDrafts.js';

export function NetworkDraftBanner() {
  const { isAuthenticated } = useAuth();
  const { addToast } = useToast();
  const { t } = useI18n();
  const [online, setOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [drafts, setDrafts] = useState([]);
  const [syncing, setSyncing] = useState(false);

  const refreshDrafts = useCallback(async () => {
    if (!isAuthenticated) {
      setDrafts([]);
      return;
    }
    const items = await listOfflineDrafts();
    setDrafts(items);
  }, [isAuthenticated]);

  useEffect(() => {
    refreshDrafts();
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    const onDraftChanged = () => refreshDrafts();

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('iw:drafts-updated', onDraftChanged);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('iw:drafts-updated', onDraftChanged);
    };
  }, [refreshDrafts]);

  const handleSyncDrafts = async () => {
    if (!online || drafts.length === 0 || syncing) return;
    setSyncing(true);
    let syncedCount = 0;

    for (const draft of drafts) {
      try {
        const payload = new FormData();
        Object.entries(draft.form || {}).forEach(([k, v]) => {
          if (v !== '' && v !== null && v !== undefined) {
            payload.append(k, String(v).trim());
          }
        });
        for (const p of draft.photos || []) {
          if (p.blob) {
            payload.append('images', p.blob, p.name || 'draft-photo.jpg');
          }
        }
        await api.post('/complaints', payload, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        await deleteOfflineDraft(draft.localId);
        syncedCount += 1;
      } catch (err) {
        addToast(getApiErrorMessage(err, 'Failed to synchronize an offline draft.'), { variant: 'error' });
      }
    }

    await refreshDrafts();
    window.dispatchEvent(new CustomEvent('iw:drafts-updated'));
    setSyncing(false);

    if (syncedCount > 0) {
      addToast(`Synchronized ${syncedCount} offline complaint draft(s).`, { variant: 'success' });
    }
  };

  if (online && drafts.length === 0) return null;

  return (
    <div style={{ marginBottom: '1rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }} className="iw-no-print">
      {!online && (
        <div className="iw-alert iw-alert--warning" role="status">
          <WifiOff size={18} aria-hidden="true" />
          <span>{t('offlineBanner')}</span>
        </div>
      )}
      {online && drafts.length > 0 && (
        <div className="iw-alert iw-alert--info" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <span>
            <strong>{drafts.length}</strong> {t('onlineSyncReady')}
          </span>
          <button
            type="button"
            className="iw-btn iw-btn--primary iw-btn--sm"
            onClick={handleSyncDrafts}
            disabled={syncing}
          >
            <RefreshCw size={14} aria-hidden="true" />
            <span>{syncing ? 'Syncing...' : t('syncNow')}</span>
          </button>
        </div>
      )}
    </div>
  );
}

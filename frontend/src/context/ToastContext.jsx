import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { X, CheckCircle2, AlertTriangle, Info } from 'lucide-react';

const ToastContext = createContext(null);

function ToastItem({ toast, onDismiss }) {
  const ref = useRef(null);
  const timerRef = useRef(null);
  const pausedRef = useRef(false);

  const startTimer = useCallback(() => {
    if (toast.persistent) return;
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      if (!pausedRef.current) {
        onDismiss(toast.id);
      }
    }, 5500);
  }, [onDismiss, toast.id, toast.persistent]);

  useEffect(() => {
    const el = ref.current;
    if (el && typeof el.showPopover === 'function') {
      try {
        el.showPopover();
      } catch {
        // Fallback rendered in fixed region
      }
    }
    startTimer();
    return () => clearTimeout(timerRef.current);
  }, [startTimer]);

  const Icon =
    toast.variant === 'success'
      ? CheckCircle2
      : toast.variant === 'error' || toast.variant === 'warning'
      ? AlertTriangle
      : Info;

  return (
    <div
      ref={ref}
      popover="manual"
      className={`iw-toast iw-toast--${toast.variant || 'info'}`}
      onMouseEnter={() => {
        pausedRef.current = true;
        clearTimeout(timerRef.current);
      }}
      onMouseLeave={() => {
        pausedRef.current = false;
        startTimer();
      }}
      onFocus={() => {
        pausedRef.current = true;
        clearTimeout(timerRef.current);
      }}
      onBlur={() => {
        pausedRef.current = false;
        startTimer();
      }}
    >
      <div style={{ display: 'flex', gap: '0.625rem', alignItems: 'flex-start' }}>
        <Icon size={18} aria-hidden="true" style={{ flexShrink: 0, marginTop: '2px' }} />
        <div>
          {toast.title && <div style={{ fontWeight: 700, fontSize: '0.875rem' }}>{toast.title}</div>}
          <div style={{ fontSize: '0.84rem', color: 'var(--color-text-secondary)' }}>{toast.message}</div>
        </div>
      </div>
      <button
        type="button"
        className="iw-btn iw-btn--ghost iw-btn--sm"
        aria-label="Close notification"
        onClick={() => onDismiss(toast.id)}
        style={{ padding: '0.25rem', minHeight: '28px', minWidth: '28px' }}
      >
        <X size={16} aria-hidden="true" />
      </button>
    </div>
  );
}

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const [announcement, setAnnouncement] = useState('');

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback((message, options = {}) => {
    // Suppress background toasts if a modal dialog is actively open
    if (document.querySelector('dialog[open]')) {
      return null;
    }
    const id = crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random());
    const toast = {
      id,
      message,
      title: options.title || '',
      variant: options.variant || 'info',
      persistent: Boolean(options.persistent),
    };
    setToasts((prev) => [...prev.slice(-3), toast]);
    setAnnouncement(`${toast.title ? `${toast.title}: ` : ''}${toast.message}`);
    return id;
  }, []);

  return (
    <ToastContext.Provider value={{ addToast, dismissToast }}>
      {children}
      <div className="visually-hidden" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>
      <div role="region" aria-label="Notifications" className="iw-toast-region">
        {toasts.map((t) => (
          <ToastItem key={t.id} toast={t} onDismiss={dismissToast} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}

import { AlertTriangle, Inbox } from 'lucide-react';

export function EmptyState({ title, description, action = null, icon: Icon = Inbox }) {
  return (
    <div className="iw-empty">
      <div className="iw-empty-icon">
        <Icon size={22} aria-hidden="true" />
      </div>
      <h3 style={{ marginBottom: '0.375rem' }}>{title}</h3>
      {description && (
        <p className="iw-muted" style={{ maxWidth: '420px', marginInline: 'auto', marginBottom: action ? '1rem' : 0 }}>
          {description}
        </p>
      )}
      {action}
    </div>
  );
}

export function ErrorBanner({ message, onRetry = null }) {
  if (!message) return null;
  return (
    <div className="iw-alert iw-alert--error" role="alert" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem' }}>
        <AlertTriangle size={18} aria-hidden="true" />
        <span>{message}</span>
      </div>
      {onRetry && (
        <button type="button" className="iw-btn iw-btn--secondary iw-btn--sm" onClick={onRetry}>
          Retry
        </button>
      )}
    </div>
  );
}

export function LoadingSkeleton({ rows = 4, height = 44 }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.625rem' }} aria-busy="true" aria-label="Loading content">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="iw-skeleton" style={{ height: `${height}px`, width: '100%' }} />
      ))}
    </div>
  );
}

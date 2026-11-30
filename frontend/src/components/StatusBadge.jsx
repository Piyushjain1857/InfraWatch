import {
  Clock,
  RefreshCw,
  CheckCircle2,
  AlertOctagon,
  ArrowUp,
  Minus,
  ArrowDown,
} from 'lucide-react';

const STATUS_META = {
  PENDING: { label: 'Pending', className: 'iw-badge iw-badge--pending', Icon: Clock },
  IN_PROGRESS: { label: 'In Progress', className: 'iw-badge iw-badge--in-progress', Icon: RefreshCw },
  RESOLVED: { label: 'Resolved', className: 'iw-badge iw-badge--resolved', Icon: CheckCircle2 },
};

const PRIORITY_META = {
  CRITICAL: { label: 'Critical', className: 'iw-badge iw-badge--critical', Icon: AlertOctagon },
  HIGH: { label: 'High', className: 'iw-badge iw-badge--high', Icon: ArrowUp },
  MEDIUM: { label: 'Medium', className: 'iw-badge iw-badge--medium', Icon: Minus },
  LOW: { label: 'Low', className: 'iw-badge iw-badge--low', Icon: ArrowDown },
};

export function StatusBadge({ status }) {
  const meta = STATUS_META[status] || STATUS_META.PENDING;
  const Icon = meta.Icon;
  return (
    <span className={meta.className}>
      <Icon size={13} aria-hidden="true" />
      <span>{meta.label}</span>
    </span>
  );
}

export function PriorityBadge({ priority }) {
  const meta = PRIORITY_META[priority] || PRIORITY_META.MEDIUM;
  const Icon = meta.Icon;
  return (
    <span className={meta.className}>
      <Icon size={13} aria-hidden="true" />
      <span>{meta.label}</span>
    </span>
  );
}

export function formatDateTime(value) {
  if (!value) return '—';
  return new Date(value).toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDate(value) {
  if (!value) return '—';
  return new Date(value).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

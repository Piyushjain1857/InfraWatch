import { useEffect, useState } from 'react';
import {
  Clock,
  RefreshCw,
  CheckCircle2,
  AlertOctagon,
  ArrowUp,
  Minus,
  ArrowDown,
  ShieldAlert,
  Wrench,
  Eye,
  XCircle,
  Copy,
  RotateCcw,
} from 'lucide-react';

const STATUS_META = {
  PENDING: { label: 'Pending', className: 'iw-badge iw-badge--pending', Icon: Clock },
  IN_PROGRESS: { label: 'In Progress', className: 'iw-badge iw-badge--in-progress', Icon: RefreshCw },
  RESOLVED: { label: 'Resolved', className: 'iw-badge iw-badge--resolved', Icon: CheckCircle2 },
};

const LIFECYCLE_META = {
  SUBMITTED: { label: 'Submitted', className: 'iw-badge iw-badge--pending', Icon: Clock },
  UNDER_REVIEW: { label: 'Under Review', className: 'iw-badge iw-badge--pending', Icon: Eye },
  VERIFIED: { label: 'Verified', className: 'iw-badge iw-badge--in-progress', Icon: CheckCircle2 },
  ASSIGNED: { label: 'Assigned', className: 'iw-badge iw-badge--in-progress', Icon: Wrench },
  IN_PROGRESS: { label: 'In Progress', className: 'iw-badge iw-badge--in-progress', Icon: RefreshCw },
  REPAIR_COMPLETED: { label: 'Repair Completed', className: 'iw-badge iw-badge--in-progress', Icon: Wrench },
  QUALITY_VERIFICATION: { label: 'Quality Check', className: 'iw-badge iw-badge--pending', Icon: Eye },
  RESOLVED: { label: 'Resolved', className: 'iw-badge iw-badge--resolved', Icon: CheckCircle2 },
  REOPENED: { label: 'Reopened', className: 'iw-badge iw-badge--critical', Icon: RotateCcw },
  DUPLICATE: { label: 'Duplicate', className: 'iw-badge iw-badge--medium', Icon: Copy },
  REJECTED: { label: 'Rejected', className: 'iw-badge iw-badge--critical', Icon: XCircle },
  CANCELLED: { label: 'Cancelled', className: 'iw-badge iw-badge--low', Icon: XCircle },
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

export function LifecycleBadge({ lifecycleStatus }) {
  if (!lifecycleStatus) return null;
  const meta = LIFECYCLE_META[lifecycleStatus] || {
    label: String(lifecycleStatus).replace(/_/g, ' '),
    className: 'iw-badge iw-badge--medium',
    Icon: Clock,
  };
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

export function SlaBadge({ slaDueAt, slaBreachedAt, status }) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(timer);
  }, []);

  if (!slaDueAt || status === 'RESOLVED') return null;
  const due = new Date(slaDueAt).getTime();
  const diffHours = Math.round((due - now) / 3600000);

  if (slaBreachedAt || diffHours < 0) {
    return (
      <span className="iw-badge iw-badge--critical">
        <ShieldAlert size={13} aria-hidden="true" />
        <span>SLA Overdue ({Math.abs(diffHours)}h)</span>
      </span>
    );
  }
  if (diffHours <= 4) {
    return (
      <span className="iw-badge iw-badge--high">
        <Clock size={13} aria-hidden="true" />
        <span>SLA Due in {Math.max(1, diffHours)}h</span>
      </span>
    );
  }
  return (
    <span className="iw-badge iw-badge--medium">
      <Clock size={13} aria-hidden="true" />
      <span>SLA {diffHours}h left</span>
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

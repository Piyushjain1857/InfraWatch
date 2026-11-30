import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileSearch,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  Star,
  Wrench,
} from 'lucide-react';
import { api, getApiErrorMessage } from '../../services/api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { CategoryIcon } from '../../components/CategoryIcon.jsx';
import { formatDate, StatusBadge } from '../../components/StatusBadge.jsx';
import { ErrorBanner, LoadingSkeleton } from '../../components/FeedbackStates.jsx';

const HOW_IT_WORKS = [
  {
    step: '01',
    title: 'Report the Issue',
    desc: 'Submit a structured report with category, exact map coordinates, address, and up to 5 validated photographs.',
    icon: MapPin,
  },
  {
    step: '02',
    title: 'Verify & Dispatch',
    desc: 'Authorities triage the priority level and assign the ticket to the responsible municipal engineering department.',
    icon: ClipboardCheck,
  },
  {
    step: '03',
    title: 'Field Resolution',
    desc: 'Inspectors update progress milestones, publish official remarks, and upload resolution evidence photographs.',
    icon: Wrench,
  },
  {
    step: '04',
    title: 'Track & Rate',
    desc: 'Citizens receive live notifications at every transition and submit resolution quality feedback after closure.',
    icon: CheckCircle2,
  },
];

const BENEFITS = [
  {
    title: 'Geospatial Precision',
    desc: 'Every report captures verified latitude and longitude so field crews locate defects without guesswork.',
  },
  {
    title: 'Immutable Audit Trail',
    desc: 'Every status update, priority escalation, and department assignment is permanently timestamped and attributed.',
  },
  {
    title: 'Real-Time Transparency',
    desc: 'Public tracking IDs and live aggregate metrics keep neighborhoods informed while protecting citizen privacy.',
  },
  {
    title: 'Department Accountability',
    desc: 'Workload and resolution-time analytics highlight bottlenecks across Road, Water, Electricity, and Sanitation teams.',
  },
];

const FAQS = [
  {
    q: 'How do I report an infrastructure issue?',
    a: 'Create a free citizen account (or sign in), open "Report an Issue", select a category, pin the exact location on the map, attach up to 5 JPEG/PNG/WebP photos, and submit. You will immediately receive a unique tracking ID such as INF-2026-000001.',
  },
  {
    q: 'Can I track a complaint without signing in?',
    a: 'Yes. Visit the Track Complaint page and enter your tracking ID to view anonymized status updates, assigned department, and public official remarks.',
  },
  {
    q: 'Is my personal information visible on public pages?',
    a: 'No. Public statistics, recently resolved showcase cards, and the public issue map strip all personal citizen identifiers (names, emails, phone numbers, and exact residential street addresses).',
  },
  {
    q: 'What photo formats and sizes are accepted?',
    a: 'InfraWatch accepts up to 5 photographs per complaint in JPEG, PNG, or WebP format (maximum 5 MB each). All uploaded photos are signature-verified and stripped of metadata on the server.',
  },
];

export function LandingPage() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadStats = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/public/stats');
      setData(res.data?.data);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Unable to load platform statistics right now.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStats();
  }, []);

  const reportHref = user
    ? user.role === 'CITIZEN'
      ? '/citizen/report'
      : '/admin/complaints'
    : '/register';

  const stats = data?.stats || {
    totalComplaints: 0,
    pendingComplaints: 0,
    inProgressComplaints: 0,
    resolvedComplaints: 0,
    resolutionRate: 0,
    avgResolutionHours: 0,
    activeDepartmentsCount: 0,
  };

  const settings = data?.settings || {};

  return (
    <div>
      {/* Hero Section */}
      <section
        style={{
          backgroundColor: 'var(--color-surface)',
          borderBlockEnd: '1px solid var(--color-border)',
          paddingBlock: 'clamp(2.5rem, 6vw, 4.75rem)',
        }}
      >
        <div className="iw-container">
          <div style={{ maxWidth: '760px' }}>
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.5rem',
                padding: '0.25rem 0.75rem',
                borderRadius: 'var(--radius-sm)',
                backgroundColor: 'var(--color-accent-soft)',
                color: 'var(--color-accent-hover)',
                border: '1px solid #99f6e4',
                fontSize: '0.8125rem',
                fontWeight: 600,
                marginBottom: '1.25rem',
              }}
            >
              <ShieldCheck size={15} aria-hidden="true" />
              <span>Civic Infrastructure Monitoring Platform</span>
            </div>

            <h1 style={{ marginBottom: '1rem', color: 'var(--color-primary)' }}>
              Report. Monitor. Resolve.
            </h1>
            <p
              style={{
                fontSize: '1.0625rem',
                color: 'var(--color-text-secondary)',
                marginBottom: '1.75rem',
                maxWidth: '640px',
              }}
            >
              InfraWatch connects residents directly with municipal engineering departments. Submit verified reports with
              geotagged locations and photographs, monitor real-time dispatch, and verify resolution progress.
            </p>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.875rem' }}>
              <Link to={reportHref} className="iw-btn iw-btn--primary">
                <span>Report an Issue</span>
                <ArrowRight size={17} aria-hidden="true" />
              </Link>
              <Link to="/track" className="iw-btn iw-btn--secondary">
                <FileSearch size={17} aria-hidden="true" />
                <span>Track Your Complaint</span>
              </Link>
              <Link to="/issues-map" className="iw-btn iw-btn--ghost">
                <MapPin size={17} aria-hidden="true" />
                <span>Explore Public Issue Map</span>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Live Aggregate Statistics */}
      <section style={{ paddingBlock: '3rem' }} aria-labelledby="stats-heading">
        <div className="iw-container">
          <div style={{ marginBottom: '1.5rem' }}>
            <h2 id="stats-heading">Live Platform Metrics</h2>
            <p className="iw-muted">Real-time aggregate figures queried directly from the municipal database.</p>
          </div>

          {error && <ErrorBanner message={error} onRetry={loadStats} />}

          {loading ? (
            <LoadingSkeleton rows={2} height={92} />
          ) : (
            <div className="iw-kpi-grid" style={{ marginBottom: 0 }}>
              <div className="iw-kpi-card">
                <div>
                  <div className="iw-kpi-label">Total Issues Reported</div>
                  <div className="iw-kpi-value">{stats.totalComplaints}</div>
                  <div className="iw-kpi-sub">Across {stats.activeDepartmentsCount} active departments</div>
                </div>
              </div>
              <div className="iw-kpi-card">
                <div>
                  <div className="iw-kpi-label">Pending Review</div>
                  <div className="iw-kpi-value">{stats.pendingComplaints}</div>
                  <div className="iw-kpi-sub">Awaiting departmental triage</div>
                </div>
              </div>
              <div className="iw-kpi-card">
                <div>
                  <div className="iw-kpi-label">In Progress</div>
                  <div className="iw-kpi-value">{stats.inProgressComplaints}</div>
                  <div className="iw-kpi-sub">Dispatched to field crews</div>
                </div>
              </div>
              <div className="iw-kpi-card">
                <div>
                  <div className="iw-kpi-label">Issues Resolved</div>
                  <div className="iw-kpi-value" style={{ color: 'var(--status-resolved-fg)' }}>
                    {stats.resolvedComplaints}
                  </div>
                  <div className="iw-kpi-sub">
                    {stats.resolutionRate}% resolution rate &bull; Avg {stats.avgResolutionHours}h
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Infrastructure Categories */}
      <section
        style={{
          paddingBlock: '3rem',
          backgroundColor: 'var(--color-surface)',
          borderBlock: '1px solid var(--color-border)',
        }}
        aria-labelledby="categories-heading"
      >
        <div className="iw-container">
          <div style={{ marginBottom: '1.5rem' }}>
            <h2 id="categories-heading">Infrastructure Categories</h2>
            <p className="iw-muted">
              Select the matching municipal category when filing a report for automatic triage routing.
            </p>
          </div>

          {loading ? (
            <LoadingSkeleton rows={3} height={72} />
          ) : (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(255px, 1fr))',
                gap: '1rem',
              }}
            >
              {(data?.categories || []).map((cat) => (
                <div key={cat.id} className="iw-card" style={{ display: 'flex', gap: '0.875rem', alignItems: 'flex-start' }}>
                  <div
                    style={{
                      width: '40px',
                      height: '40px',
                      borderRadius: 'var(--radius-md)',
                      backgroundColor: 'var(--color-primary-soft)',
                      color: 'var(--color-primary)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <CategoryIcon name={cat.iconName} size={20} />
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <h3 style={{ fontSize: '0.96rem', marginBottom: '0.25rem' }}>{cat.name}</h3>
                    <p style={{ fontSize: '0.82rem', color: 'var(--color-text-secondary)', marginBottom: '0.375rem' }}>
                      {cat.description}
                    </p>
                    <span className="iw-muted" style={{ fontSize: '0.75rem', fontWeight: 600 }}>
                      {cat.complaintCount} logged reports
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* How the Platform Works */}
      <section style={{ paddingBlock: '3rem' }} aria-labelledby="how-heading">
        <div className="iw-container">
          <div style={{ marginBottom: '1.5rem' }}>
            <h2 id="how-heading">How InfraWatch Works</h2>
            <p className="iw-muted">A structured workflow from citizen observation to verified municipal repair.</p>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))',
              gap: '1rem',
            }}
          >
            {HOW_IT_WORKS.map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.step} className="iw-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                    <span className="iw-mono" style={{ fontWeight: 700, color: 'var(--color-accent)' }}>
                      STEP {item.step}
                    </span>
                    <Icon size={18} color="var(--color-primary)" aria-hidden="true" />
                  </div>
                  <h3 style={{ marginBottom: '0.375rem' }}>{item.title}</h3>
                  <p style={{ fontSize: '0.875rem', color: 'var(--color-text-secondary)' }}>{item.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Recently Resolved Issues (Anonymized) */}
      <section
        style={{
          paddingBlock: '3rem',
          backgroundColor: 'var(--color-surface)',
          borderBlock: '1px solid var(--color-border)',
        }}
        aria-labelledby="resolved-heading"
      >
        <div className="iw-container">
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', marginBottom: '1.5rem' }}>
            <div>
              <h2 id="resolved-heading">Recently Resolved Issues</h2>
              <p className="iw-muted">Verified completions published with all personal citizen details removed.</p>
            </div>
            <Link to="/track" className="iw-btn iw-btn--secondary iw-btn--sm">
              Track Specific ID
            </Link>
          </div>

          {loading ? (
            <LoadingSkeleton rows={2} height={84} />
          ) : !data?.recentResolved?.length ? (
            <div className="iw-card">
              <p className="iw-muted">
                No resolved complaints have been logged yet. Submit an issue or track active progress to see completed resolutions here.
              </p>
            </div>
          ) : (
            <div className="iw-grid-3">
              {data.recentResolved.map((item) => (
                <article key={item.id} className="iw-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', marginBottom: '0.625rem' }}>
                    <span className="iw-mono" style={{ fontWeight: 700, color: 'var(--color-primary)', fontSize: '0.8125rem' }}>
                      {item.trackingId}
                    </span>
                    <StatusBadge status={item.status} />
                  </div>
                  <h3 style={{ fontSize: '1rem', marginBottom: '0.375rem' }}>{item.title}</h3>
                  <p style={{ fontSize: '0.84rem', color: 'var(--color-text-secondary)', marginBottom: '0.75rem' }}>
                    {item.category?.name} &bull; {item.city}, {item.state}
                  </p>
                  <div style={{ fontSize: '0.78rem', color: 'var(--color-text-muted)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBlockStart: '1px solid var(--color-border)', paddingTop: '0.625rem' }}>
                    <span>{item.department?.name || 'Municipal Crew'}</span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                      <Clock size={12} aria-hidden="true" />
                      {formatDate(item.resolvedAt)}
                    </span>
                  </div>
                  {item.feedback?.rating && (
                    <div style={{ marginTop: '0.5rem', display: 'inline-flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.78rem', color: 'var(--status-pending-fg)', fontWeight: 600 }}>
                      <Star size={13} fill="currentColor" aria-hidden="true" />
                      <span>Citizen Rating: {item.feedback.rating}/5</span>
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Platform Benefits */}
      <section style={{ paddingBlock: '3rem' }} aria-labelledby="benefits-heading">
        <div className="iw-container">
          <div style={{ marginBottom: '1.5rem' }}>
            <h2 id="benefits-heading">Why Cities Choose InfraWatch</h2>
            <p className="iw-muted">Built for operational accountability, security, and civic trust.</p>
          </div>
          <div className="iw-grid-2">
            {BENEFITS.map((b) => (
              <div key={b.title} className="iw-card">
                <h3 style={{ marginBottom: '0.375rem', color: 'var(--color-primary)' }}>{b.title}</h3>
                <p style={{ color: 'var(--color-text-secondary)', fontSize: '0.9rem' }}>{b.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ Section */}
      <section
        style={{
          paddingBlock: '3rem',
          backgroundColor: 'var(--color-surface)',
          borderBlock: '1px solid var(--color-border)',
        }}
        aria-labelledby="faq-heading"
      >
        <div className="iw-container" style={{ maxWidth: '880px' }}>
          <h2 id="faq-heading" style={{ marginBottom: '1.25rem' }}>
            Frequently Asked Questions
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {FAQS.map((faq) => (
              <details
                key={faq.q}
                className="iw-card"
                style={{ padding: '1rem 1.25rem' }}
              >
                <summary style={{ fontWeight: 600, cursor: 'pointer', listStylePosition: 'inside' }}>
                  {faq.q}
                </summary>
                <p style={{ marginTop: '0.75rem', color: 'var(--color-text-secondary)', fontSize: '0.9rem' }}>
                  {faq.a}
                </p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* Contact Section */}
      <section style={{ paddingBlock: '3rem' }} aria-labelledby="contact-heading">
        <div className="iw-container">
          <div className="iw-card" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '1.5rem' }}>
            <div style={{ maxWidth: '520px' }}>
              <h2 id="contact-heading" style={{ marginBottom: '0.5rem' }}>Civic Support Desk</h2>
              <p className="iw-muted">
                Need assistance with an urgent municipal hazard or platform inquiry? Reach the civic coordination desk directly.
              </p>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1.25rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Mail size={18} color="var(--color-primary)" aria-hidden="true" />
                <a href={`mailto:${settings.support_email || 'support@infrawatch.gov'}`} style={{ fontWeight: 600 }}>
                  {settings.support_email || 'support@infrawatch.gov'}
                </a>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Phone size={18} color="var(--color-primary)" aria-hidden="true" />
                <span style={{ fontWeight: 600 }}>
                  {settings.support_phone || '+1 (800) 555-0194'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileSearch,
  Layers,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  Star,
  Wrench,
} from 'lucide-react';
import { api, getApiErrorMessage } from '../../services/api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useI18n } from '../../utils/i18n.jsx';
import { CategoryIcon } from '../../components/CategoryIcon.jsx';
import { formatDate, StatusBadge } from '../../components/StatusBadge.jsx';
import { ErrorBanner, LoadingSkeleton } from '../../components/FeedbackStates.jsx';
import { getHomeRouteForRole } from '../../components/ProtectedRoute.jsx';

const HOW_IT_WORKS = [
  {
    step: '01',
    title: 'Capture & AI Assist',
    desc: 'Upload an infrastructure photo. Server-side Gemini multimodal analysis suggests category, severity, and risk while allowing full citizen review.',
    icon: Bot,
  },
  {
    step: '02',
    title: 'PostGIS Duplicate Check',
    desc: 'Nearby reports within configurable geographic distance are surfaced so residents can endorse existing issues or submit distinct reports.',
    icon: MapPin,
  },
  {
    step: '03',
    title: 'Smart Priority & Field Dispatch',
    desc: 'A transparent 0–100 priority score and SLA policy route work orders to mobile field crews with step-by-step verification.',
    icon: Wrench,
  },
  {
    step: '04',
    title: 'Before/After Verification',
    desc: 'Supervisors review before-and-after repair evidence before closing complaints, and citizens confirm satisfaction.',
    icon: CheckCircle2,
  },
];

const CAPABILITIES = [
  {
    title: 'AI Infrastructure Damage Detection',
    desc: 'Multimodal image analysis detects potholes, road cracks, streetlight outages, drainage blockages, and structural wear with human-in-the-loop safety gates.',
  },
  {
    title: 'PostGIS Geospatial Intelligence',
    desc: 'Radius queries, ward boundaries, cluster heatmaps, and infrastructure asset layers identify recurring geographic hotspots.',
  },
  {
    title: 'SLA & Automated Escalation',
    desc: 'Configurable resolution targets per priority and category trigger BullMQ/Redis deadline monitoring and escalation alerts.',
  },
  {
    title: 'Asset Registry & QR Reporting',
    desc: 'Registered municipal assets carry unique QR tags that open direct public issue reporting pages linked to maintenance history.',
  },
  {
    title: 'Six-Role Operational Governance',
    desc: 'Dedicated portals and permissions for Citizens, Field Workers, Department Managers, Admins, Auditors, and Super Admins.',
  },
  {
    title: 'PWA Offline Drafts & Multilingual',
    desc: 'Installable Progressive Web App with IndexedDB offline complaint drafts, English/Hindi interface switching, and WCAG 2.2 AA design.',
  },
];

const FAQS = [
  {
    q: 'How does InfraWatch AI analyze infrastructure photos?',
    a: 'When you upload a photograph while reporting an issue, our backend sends the sanitized image to the Google Gemini API to suggest category, severity, risk notes, and title. You can freely edit every field, and human staff review all critical safety classifications.',
  },
  {
    q: 'Can AI automatically close repairs or certify structural safety?',
    a: 'No. InfraWatch AI only provides advisory estimates and visual comparisons. Authorized human supervisors must review evidence and verify every repair before final resolution.',
  },
  {
    q: 'How does duplicate detection protect civic operations?',
    a: 'PostGIS spatial queries inspect nearby complaints of similar category and description. If a match exists, you can support the existing ticket (+1) and add photos instead of duplicating municipal dispatch.',
  },
  {
    q: 'Is my personal information visible on public transparency pages?',
    a: 'No. Public maps generalize coordinates and public tracking endpoints omit citizen names, emails, phone numbers, and exact street addresses.',
  },
];

export function LandingPage() {
  const { user } = useAuth();
  const { t } = useI18n();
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
      : getHomeRouteForRole(user.role)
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
          paddingBlock: 'clamp(2.5rem, 6vw, 4.5rem)',
        }}
      >
        <div className="iw-container">
          <div className="iw-grid-2" style={{ alignItems: 'center', gap: '2rem' }}>
            <div>
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  padding: '0.25rem 0.75rem',
                  borderRadius: 'var(--radius-sm)',
                  backgroundColor: 'var(--color-accent-soft)',
                  color: 'var(--color-accent)',
                  border: '1px solid var(--color-border-strong)',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  marginBottom: '1.125rem',
                }}
              >
                <ShieldCheck size={15} aria-hidden="true" />
                <span>{t('heroBadge')}</span>
              </div>

              <h1 style={{ marginBottom: '0.875rem', color: 'var(--color-primary)' }}>
                {t('heroHeadline')}
              </h1>
              <p
                style={{
                  fontSize: '1.03rem',
                  color: 'var(--color-text-secondary)',
                  marginBottom: '1.75rem',
                  maxWidth: '600px',
                }}
              >
                {t('heroSub')}
              </p>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem' }}>
                <Link to={reportHref} className="iw-btn iw-btn--primary">
                  <span>{t('ctaReport')}</span>
                  <ArrowRight size={17} aria-hidden="true" />
                </Link>
                <Link to="/track" className="iw-btn iw-btn--secondary">
                  <FileSearch size={17} aria-hidden="true" />
                  <span>Track Your Complaint</span>
                </Link>
                <Link to="/transparency" className="iw-btn iw-btn--ghost">
                  <Layers size={17} aria-hidden="true" />
                  <span>{t('ctaTransparency')}</span>
                </Link>
              </div>
            </div>

            {/* Interactive City Infrastructure Overview Panel */}
            <aside className="iw-card" aria-label="City infrastructure snapshot" style={{ background: 'var(--color-bg)' }}>
              <div className="iw-card-header" style={{ marginBottom: '0.875rem' }}>
                <div>
                  <div className="iw-mono" style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--color-accent)' }}>
                    LIVE TELEMETRY
                  </div>
                  <h2 style={{ fontSize: '1.0625rem' }}>Municipal Operations Snapshot</h2>
                </div>
                <Link to="/issues-map" className="iw-btn iw-btn--secondary iw-btn--sm">
                  <MapPin size={14} aria-hidden="true" />
                  <span>Open Map</span>
                </Link>
              </div>
              <div className="iw-grid-2" style={{ gap: '0.75rem' }}>
                <div className="iw-card" style={{ padding: '0.875rem' }}>
                  <div className="iw-kpi-label">Active Departments</div>
                  <div className="iw-kpi-value">{stats.activeDepartmentsCount}</div>
                </div>
                <div className="iw-card" style={{ padding: '0.875rem' }}>
                  <div className="iw-kpi-label">Resolution Rate</div>
                  <div className="iw-kpi-value" style={{ color: 'var(--status-resolved-fg)' }}>
                    {stats.resolutionRate}%
                  </div>
                </div>
                <div className="iw-card" style={{ padding: '0.875rem' }}>
                  <div className="iw-kpi-label">In Progress</div>
                  <div className="iw-kpi-value">{stats.inProgressComplaints}</div>
                </div>
                <div className="iw-card" style={{ padding: '0.875rem' }}>
                  <div className="iw-kpi-label">Avg Resolution</div>
                  <div className="iw-kpi-value">{stats.avgResolutionHours}h</div>
                </div>
              </div>
            </aside>
          </div>
        </div>
      </section>

      {/* Live Aggregate Statistics */}
      <section style={{ paddingBlock: '3rem' }} aria-labelledby="stats-heading">
        <div className="iw-container">
          <div style={{ marginBottom: '1.5rem' }}>
            <h2 id="stats-heading">Live Platform Metrics</h2>
            <p className="iw-muted">Actual aggregate figures queried directly from PostgreSQL without fabricated counters.</p>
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
                  <div className="iw-kpi-sub">Submitted, under review, or verified</div>
                </div>
              </div>
              <div className="iw-kpi-card">
                <div>
                  <div className="iw-kpi-label">Active Field Work</div>
                  <div className="iw-kpi-value">{stats.inProgressComplaints}</div>
                  <div className="iw-kpi-sub">Assigned & repair in progress</div>
                </div>
              </div>
              <div className="iw-kpi-card">
                <div>
                  <div className="iw-kpi-label">Verified Resolutions</div>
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

      {/* How InfraWatch AI Works */}
      <section
        style={{
          paddingBlock: '3rem',
          backgroundColor: 'var(--color-surface)',
          borderBlock: '1px solid var(--color-border)',
        }}
        aria-labelledby="how-heading"
      >
        <div className="iw-container">
          <div style={{ marginBottom: '1.5rem' }}>
            <h2 id="how-heading">How InfraWatch AI Works</h2>
            <p className="iw-muted">End-to-end intelligence from citizen photo capture to verified field completion.</p>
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

      {/* Infrastructure Categories */}
      <section style={{ paddingBlock: '3rem' }} aria-labelledby="categories-heading">
        <div className="iw-container">
          <div style={{ marginBottom: '1.5rem' }}>
            <h2 id="categories-heading">Infrastructure Categories</h2>
            <p className="iw-muted">
              Supported municipal asset and defect classifications mapped to specialized departments.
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

      {/* Recently Resolved Issues */}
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
              <h2 id="resolved-heading">Verified Repair Showcases</h2>
              <p className="iw-muted">Anonymized recent resolutions with citizen personal details stripped.</p>
            </div>
            <Link to="/transparency" className="iw-btn iw-btn--secondary iw-btn--sm">
              Open Transparency Portal
            </Link>
          </div>

          {loading ? (
            <LoadingSkeleton rows={2} height={84} />
          ) : !data?.recentResolved?.length ? (
            <div className="iw-card">
              <p className="iw-muted">
                No verified resolutions logged yet. Submit a report or run the development demo seed to showcase completed workflows.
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

      {/* Platform Capabilities */}
      <section style={{ paddingBlock: '3rem' }} aria-labelledby="cap-heading">
        <div className="iw-container">
          <div style={{ marginBottom: '1.5rem' }}>
            <h2 id="cap-heading">Platform Capabilities</h2>
            <p className="iw-muted">Architected for reliability, defense-in-depth security, and civic accountability.</p>
          </div>
          <div className="iw-grid-3">
            {CAPABILITIES.map((b) => (
              <div key={b.title} className="iw-card">
                <h3 style={{ marginBottom: '0.375rem', color: 'var(--color-primary)', fontSize: '1rem' }}>{b.title}</h3>
                <p style={{ color: 'var(--color-text-secondary)', fontSize: '0.875rem' }}>{b.desc}</p>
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
              <details key={faq.q} className="iw-card" style={{ padding: '1rem 1.25rem' }}>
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
              <h2 id="contact-heading" style={{ marginBottom: '0.5rem' }}>Civic Operations Desk</h2>
              <p className="iw-muted">
                Need assistance with an urgent hazard or municipal onboarding? Contact the InfraWatch coordination team directly.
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

import { useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { Globe, Landmark, Menu, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useI18n } from '../utils/i18n.jsx';
import { getHomeRouteForRole } from '../components/ProtectedRoute.jsx';

export function PublicLayout() {
  const { user, logout } = useAuth();
  const { locale, setLocale, t } = useI18n();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100dvh' }}>
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <header className="iw-public-header">
        <div className="iw-container iw-public-header-inner">
          <Link
            to="/"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.625rem', textDecoration: 'none' }}
          >
            <span
              style={{
                width: '36px',
                height: '36px',
                borderRadius: 'var(--radius-md)',
                backgroundColor: 'var(--color-sidebar-bg)',
                color: '#ffffff',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Landmark size={20} aria-hidden="true" />
            </span>
            <span>
              <strong style={{ display: 'block', fontSize: '1.05rem', color: 'var(--color-text)', lineHeight: 1.1 }}>
                {t('brandName')}
              </strong>
              <span style={{ fontSize: '0.72rem', color: 'var(--color-text-secondary)' }}>
                {t('tagline')}
              </span>
            </span>
          </Link>

          <nav aria-label="Primary">
            <button
              type="button"
              className="iw-btn iw-btn--secondary iw-btn--sm iw-mobile-nav-toggle"
              aria-expanded={mobileMenuOpen}
              aria-controls="public-mobile-nav"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
            >
              {mobileMenuOpen ? <X size={18} aria-hidden="true" /> : <Menu size={18} aria-hidden="true" />}
              <span>Menu</span>
            </button>

            <ul className="iw-public-nav-list iw-public-nav-desktop">
              <li>
                <NavLink to="/" end className="iw-public-nav-link">{t('navHome')}</NavLink>
              </li>
              <li>
                <NavLink to="/transparency" className="iw-public-nav-link">{t('navTransparency')}</NavLink>
              </li>
              <li>
                <NavLink to="/track" className="iw-public-nav-link">{t('navTrack')}</NavLink>
              </li>
              <li>
                <NavLink to="/issues-map" className="iw-public-nav-link">{t('navMap')}</NavLink>
              </li>
              <li>
                <button
                  type="button"
                  className="iw-btn iw-btn--ghost iw-btn--sm"
                  aria-label="Toggle language between English and Hindi"
                  onClick={() => setLocale(locale === 'en' ? 'hi' : 'en')}
                >
                  <Globe size={15} aria-hidden="true" />
                  <span>{locale === 'en' ? 'हिन्दी' : 'EN'}</span>
                </button>
              </li>
              {user ? (
                <>
                  <li>
                    <Link to={getHomeRouteForRole(user.role)} className="iw-btn iw-btn--primary iw-btn--sm">
                      {t('navDashboard')}
                    </Link>
                  </li>
                  <li>
                    <button type="button" className="iw-btn iw-btn--ghost iw-btn--sm" onClick={logout}>
                      {t('navLogout')}
                    </button>
                  </li>
                </>
              ) : (
                <>
                  <li>
                    <NavLink to="/login" className="iw-public-nav-link">{t('navSignIn')}</NavLink>
                  </li>
                  <li>
                    <Link to="/register" className="iw-btn iw-btn--primary iw-btn--sm">
                      {t('navReportIssue')}
                    </Link>
                  </li>
                </>
              )}
            </ul>
          </nav>
        </div>

        {mobileMenuOpen && (
          <nav
            id="public-mobile-nav"
            aria-label="Mobile navigation"
            style={{
              borderBlockStart: '1px solid var(--color-border)',
              padding: '0.75rem 1.25rem',
              background: 'var(--color-surface)',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.375rem',
            }}
          >
            <NavLink to="/" end className="iw-public-nav-link" onClick={() => setMobileMenuOpen(false)}>
              {t('navHome')}
            </NavLink>
            <NavLink to="/transparency" className="iw-public-nav-link" onClick={() => setMobileMenuOpen(false)}>
              {t('navTransparency')}
            </NavLink>
            <NavLink to="/track" className="iw-public-nav-link" onClick={() => setMobileMenuOpen(false)}>
              {t('navTrack')}
            </NavLink>
            <NavLink to="/issues-map" className="iw-public-nav-link" onClick={() => setMobileMenuOpen(false)}>
              {t('navMap')}
            </NavLink>
            <button
              type="button"
              className="iw-btn iw-btn--secondary iw-btn--sm"
              onClick={() => setLocale(locale === 'en' ? 'hi' : 'en')}
            >
              <Globe size={15} aria-hidden="true" />
              <span>{locale === 'en' ? 'Switch to हिन्दी' : 'Switch to English'}</span>
            </button>
            {user ? (
              <>
                <Link to={getHomeRouteForRole(user.role)} className="iw-btn iw-btn--primary" onClick={() => setMobileMenuOpen(false)}>
                  {t('navDashboard')}
                </Link>
                <button
                  type="button"
                  className="iw-btn iw-btn--secondary"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    logout();
                  }}
                >
                  {t('navLogout')}
                </button>
              </>
            ) : (
              <>
                <NavLink to="/login" className="iw-public-nav-link" onClick={() => setMobileMenuOpen(false)}>
                  {t('navSignIn')}
                </NavLink>
                <Link to="/register" className="iw-btn iw-btn--primary" onClick={() => setMobileMenuOpen(false)}>
                  {t('navReportIssue')}
                </Link>
              </>
            )}
          </nav>
        )}
      </header>

      <main id="main-content" style={{ flex: 1 }} tabIndex={-1}>
        <Outlet />
      </main>

      <footer
        style={{
          backgroundColor: 'var(--color-sidebar-bg)',
          color: '#e2e8f0',
          paddingBlock: '2.5rem',
          borderBlockStart: '1px solid var(--color-sidebar-border)',
        }}
      >
        <div className="iw-container">
          <div className="iw-grid-3" style={{ gap: '2rem', marginBottom: '2rem' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.625rem', color: '#ffffff' }}>
                <Landmark size={20} aria-hidden="true" />
                <strong>InfraWatch AI</strong>
              </div>
              <p style={{ fontSize: '0.875rem', color: '#cbd5e1', maxWidth: '320px' }}>
                Smarter Infrastructure. Safer Cities. AI-assisted civic diagnostics, PostGIS intelligence, and accountable municipal engineering operations.
              </p>
            </div>
            <div>
              <h3 style={{ color: '#ffffff', fontSize: '0.9375rem', marginBottom: '0.625rem' }}>Platform</h3>
              <ul style={{ listStyle: 'none', padding: 0, display: 'flex', flexDirection: 'column', gap: '0.375rem', fontSize: '0.875rem' }}>
                <li><Link to="/transparency" style={{ color: '#cbd5e1' }}>Public Transparency Portal</Link></li>
                <li><Link to="/track" style={{ color: '#cbd5e1' }}>Track Your Complaint</Link></li>
                <li><Link to="/issues-map" style={{ color: '#cbd5e1' }}>Public Infrastructure Map</Link></li>
                <li><Link to="/register" style={{ color: '#cbd5e1' }}>Citizen Registration</Link></li>
                <li><Link to="/login" style={{ color: '#cbd5e1' }}>Operations & Field Sign In</Link></li>
              </ul>
            </div>
            <div>
              <h3 style={{ color: '#ffffff', fontSize: '0.9375rem', marginBottom: '0.625rem' }}>Governance & Privacy</h3>
              <p style={{ fontSize: '0.875rem', color: '#cbd5e1' }}>
                Public views generalize GPS coordinates and omit personal citizen data. AI assessments remain advisory and require human verification for safety-critical actions.
              </p>
            </div>
          </div>
          <div style={{ borderBlockStart: '1px solid rgba(255,255,255,0.14)', paddingTop: '1.25rem', fontSize: '0.8125rem', color: '#94a3b8', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '0.75rem' }}>
            <span>&copy; {new Date().getUTCFullYear()} InfraWatch AI Platform.</span>
            <span>Map data &copy; OpenStreetMap contributors</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

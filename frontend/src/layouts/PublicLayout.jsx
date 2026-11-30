import { useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { Landmark, Menu, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { getHomeRouteForRole } from '../components/ProtectedRoute.jsx';

export function PublicLayout() {
  const { user, logout } = useAuth();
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
                backgroundColor: 'var(--color-primary)',
                color: '#ffffff',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Landmark size={20} aria-hidden="true" />
            </span>
            <span>
              <strong style={{ display: 'block', fontSize: '1.0625rem', color: 'var(--color-text)', lineHeight: 1.1 }}>
                InfraWatch
              </strong>
              <span style={{ fontSize: '0.72rem', color: 'var(--color-text-secondary)' }}>
                Report. Monitor. Resolve.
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
                <NavLink to="/" end className="iw-public-nav-link">
                  Home
                </NavLink>
              </li>
              <li>
                <NavLink to="/track" className="iw-public-nav-link">
                  Track Complaint
                </NavLink>
              </li>
              <li>
                <NavLink to="/issues-map" className="iw-public-nav-link">
                  Public Issue Map
                </NavLink>
              </li>
              {user ? (
                <>
                  <li>
                    <Link to={getHomeRouteForRole(user.role)} className="iw-btn iw-btn--primary iw-btn--sm">
                      Dashboard
                    </Link>
                  </li>
                  <li>
                    <button type="button" className="iw-btn iw-btn--ghost iw-btn--sm" onClick={logout}>
                      Logout
                    </button>
                  </li>
                </>
              ) : (
                <>
                  <li>
                    <NavLink to="/login" className="iw-public-nav-link">
                      Sign In
                    </NavLink>
                  </li>
                  <li>
                    <Link to="/register" className="iw-btn iw-btn--primary iw-btn--sm">
                      Report an Issue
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
              Home
            </NavLink>
            <NavLink to="/track" className="iw-public-nav-link" onClick={() => setMobileMenuOpen(false)}>
              Track Complaint
            </NavLink>
            <NavLink to="/issues-map" className="iw-public-nav-link" onClick={() => setMobileMenuOpen(false)}>
              Public Issue Map
            </NavLink>
            {user ? (
              <>
                <Link
                  to={getHomeRouteForRole(user.role)}
                  className="iw-btn iw-btn--primary"
                  onClick={() => setMobileMenuOpen(false)}
                >
                  Go to Dashboard
                </Link>
                <button
                  type="button"
                  className="iw-btn iw-btn--secondary"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    logout();
                  }}
                >
                  Logout
                </button>
              </>
            ) : (
              <>
                <NavLink to="/login" className="iw-public-nav-link" onClick={() => setMobileMenuOpen(false)}>
                  Sign In
                </NavLink>
                <Link to="/register" className="iw-btn iw-btn--primary" onClick={() => setMobileMenuOpen(false)}>
                  Create Account & Report Issue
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
          backgroundColor: 'var(--color-primary)',
          color: '#e2e8f0',
          paddingBlock: '2.5rem',
          borderBlockStart: '1px solid #152b47',
        }}
      >
        <div className="iw-container">
          <div className="iw-grid-3" style={{ gap: '2rem', marginBottom: '2rem' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.625rem', color: '#ffffff' }}>
                <Landmark size={20} aria-hidden="true" />
                <strong>InfraWatch</strong>
              </div>
              <p style={{ fontSize: '0.875rem', color: '#cbd5e1', maxWidth: '300px' }}>
                Report. Monitor. Resolve. Transparent civic infrastructure reporting connecting citizens with municipal departments.
              </p>
            </div>
            <div>
              <h3 style={{ color: '#ffffff', fontSize: '0.9375rem', marginBottom: '0.625rem' }}>Platform</h3>
              <ul style={{ listStyle: 'none', padding: 0, display: 'flex', flexDirection: 'column', gap: '0.375rem', fontSize: '0.875rem' }}>
                <li><Link to="/track" style={{ color: '#cbd5e1' }}>Track Your Complaint</Link></li>
                <li><Link to="/issues-map" style={{ color: '#cbd5e1' }}>Public Infrastructure Map</Link></li>
                <li><Link to="/register" style={{ color: '#cbd5e1' }}>Register Citizen Account</Link></li>
                <li><Link to="/login" style={{ color: '#cbd5e1' }}>Authority & Citizen Sign In</Link></li>
              </ul>
            </div>
            <div>
              <h3 style={{ color: '#ffffff', fontSize: '0.9375rem', marginBottom: '0.625rem' }}>Civic Standards</h3>
              <p style={{ fontSize: '0.875rem', color: '#cbd5e1' }}>
                All public reports are processed under municipal SLAs with immutable status audit trails and citizen privacy protection.
              </p>
            </div>
          </div>
          <div style={{ borderBlockStart: '1px solid rgba(255,255,255,0.14)', paddingTop: '1.25rem', fontSize: '0.8125rem', color: '#94a3b8', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '0.75rem' }}>
            <span>&copy; {new Date().getUTCFullYear()} InfraWatch Civic Monitoring Platform.</span>
            <span>Map data &copy; OpenStreetMap contributors</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

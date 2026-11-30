import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Landmark } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { getApiErrorMessage } from '../../services/api.js';
import { getHomeRouteForRole } from '../../components/ProtectedRoute.jsx';
import { ErrorBanner } from '../../components/FeedbackStates.jsx';

export function LoginPage() {
  const { login } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const user = await login({ email: email.trim(), password });
      addToast(`Welcome back, ${user.fullName}.`, { variant: 'success' });
      const requestedPath = location.state?.from?.pathname;
      const home = getHomeRouteForRole(user.role);
      if (requestedPath && requestedPath.startsWith(home === '/admin' ? '/admin' : '/citizen')) {
        navigate(requestedPath, { replace: true });
      } else {
        navigate(home, { replace: true });
      }
    } catch (err) {
      setError(getApiErrorMessage(err, 'Invalid email or password.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="iw-container" style={{ paddingBlock: '3rem', maxWidth: '460px' }}>
      <div className="iw-card" style={{ padding: '2rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem', marginBottom: '1rem' }}>
          <Landmark size={22} color="var(--color-primary)" aria-hidden="true" />
          <h1 style={{ fontSize: '1.5rem' }}>Sign In to InfraWatch</h1>
        </div>
        <p className="iw-muted" style={{ marginBottom: '1.5rem' }}>
          Access your citizen or municipal administration workspace.
        </p>

        {error && (
          <div style={{ marginBottom: '1rem' }}>
            <ErrorBanner message={error} />
          </div>
        )}

        <form className="iw-form" onSubmit={handleSubmit}>
          <div className="iw-field">
            <label htmlFor="login-email" className="iw-label">
              Email Address <span className="iw-required-mark" aria-hidden="true">*</span>
            </label>
            <input
              id="login-email"
              name="email"
              type="email"
              className="iw-input"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          <div className="iw-field">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <label htmlFor="login-password" className="iw-label">
                Password <span className="iw-required-mark" aria-hidden="true">*</span>
              </label>
              <Link to="/forgot-password" style={{ fontSize: '0.8125rem' }}>
                Forgot password?
              </Link>
            </div>
            <div className="iw-password-wrap">
              <input
                id="login-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                className="iw-input"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
              <button
                type="button"
                className="iw-password-toggle"
                aria-pressed={showPassword}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword((prev) => !prev)}
              >
                {showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
              </button>
            </div>
          </div>

          <button type="submit" className="iw-btn iw-btn--primary" disabled={submitting}>
            {submitting ? 'Signing In...' : 'Sign In'}
          </button>
        </form>

        <p className="iw-muted" style={{ marginTop: '1.25rem', fontSize: '0.875rem', textAlign: 'center' }}>
          New citizen resident? <Link to="/register" style={{ fontWeight: 600 }}>Create a Citizen Account</Link>
        </p>
      </div>
    </div>
  );
}

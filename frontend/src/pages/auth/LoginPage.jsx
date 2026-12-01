import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Landmark, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { getApiErrorMessage } from '../../services/api.js';
import { getHomeRouteForRole } from '../../components/ProtectedRoute.jsx';
import { ErrorBanner } from '../../components/FeedbackStates.jsx';

export function LoginPage() {
  const { login, verifyMfaLogin } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [mfaChallengeToken, setMfaChallengeToken] = useState('');
  const [mfaCode, setMfaCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const completeNavigation = (user) => {
    addToast(`Welcome back, ${user.fullName}.`, { variant: 'success' });
    const requestedPath = location.state?.from?.pathname;
    const home = getHomeRouteForRole(user.role);
    if (requestedPath && requestedPath.startsWith(home)) {
      navigate(requestedPath, { replace: true });
    } else {
      navigate(home, { replace: true });
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const result = await login({ email: email.trim(), password });
      if (result?.mfaRequired) {
        setMfaChallengeToken(result.mfaChallengeToken);
        return;
      }
      completeNavigation(result);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Invalid email or password.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleMfaSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const user = await verifyMfaLogin({ mfaChallengeToken, code: mfaCode.trim() });
      completeNavigation(user);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Invalid authenticator or backup code.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="iw-container" style={{ paddingBlock: '3rem', maxWidth: '460px' }}>
      <div className="iw-card" style={{ padding: '2rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem', marginBottom: '1rem' }}>
          <Landmark size={22} color="var(--color-primary)" aria-hidden="true" />
          <h1 style={{ fontSize: '1.5rem' }}>Sign In to InfraWatch AI</h1>
        </div>
        <p className="iw-muted" style={{ marginBottom: '1.5rem' }}>
          Access citizen reporting, field work orders, or municipal command operations.
        </p>

        {error && (
          <div style={{ marginBottom: '1rem' }}>
            <ErrorBanner message={error} />
          </div>
        )}

        {!mfaChallengeToken ? (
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
        ) : (
          <form className="iw-form" onSubmit={handleMfaSubmit}>
            <div className="iw-alert iw-alert--info">
              <ShieldCheck size={18} aria-hidden="true" />
              <span>Enter the 6-digit code from your authenticator app or a recovery backup code.</span>
            </div>
            <div className="iw-field">
              <label htmlFor="login-mfa" className="iw-label">Verification Code</label>
              <input
                id="login-mfa"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                className="iw-input iw-mono"
                value={mfaCode}
                onChange={(e) => setMfaCode(e.target.value)}
                required
              />
            </div>
            <div style={{ display: 'flex', gap: '0.625rem' }}>
              <button type="submit" className="iw-btn iw-btn--primary" disabled={submitting}>
                {submitting ? 'Verifying...' : 'Verify & Sign In'}
              </button>
              <button
                type="button"
                className="iw-btn iw-btn--secondary"
                onClick={() => {
                  setMfaChallengeToken('');
                  setMfaCode('');
                }}
              >
                Back
              </button>
            </div>
          </form>
        )}

        <p className="iw-muted" style={{ marginTop: '1.25rem', fontSize: '0.875rem', textAlign: 'center' }}>
          New citizen resident? <Link to="/register" style={{ fontWeight: 600 }}>Create a Citizen Account</Link>
        </p>
      </div>
    </div>
  );
}

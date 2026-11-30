import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Landmark } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { getApiErrorMessage } from '../../services/api.js';
import { ErrorBanner } from '../../components/FeedbackStates.jsx';

export function RegisterPage() {
  const { register } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (form.password !== form.confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      await register({
        fullName: form.fullName.trim(),
        email: form.email.trim(),
        phone: form.phone.trim() || undefined,
        password: form.password,
      });
      addToast('Account created successfully. Welcome to InfraWatch!', { variant: 'success' });
      navigate('/citizen', { replace: true });
    } catch (err) {
      setError(getApiErrorMessage(err, 'Registration failed. Check your details and try again.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="iw-container" style={{ paddingBlock: '3rem', maxWidth: '520px' }}>
      <div className="iw-card" style={{ padding: '2rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem', marginBottom: '0.75rem' }}>
          <Landmark size={22} color="var(--color-primary)" aria-hidden="true" />
          <h1 style={{ fontSize: '1.5rem' }}>Citizen Registration</h1>
        </div>
        <p className="iw-muted" style={{ marginBottom: '1.5rem' }}>
          Register an InfraWatch citizen account to report infrastructure issues and receive live progress updates.
        </p>

        {error && (
          <div style={{ marginBottom: '1rem' }}>
            <ErrorBanner message={error} />
          </div>
        )}

        <form className="iw-form" onSubmit={handleSubmit}>
          <div className="iw-field">
            <label htmlFor="reg-name" className="iw-label">
              Full Name <span className="iw-required-mark" aria-hidden="true">*</span>
            </label>
            <input
              id="reg-name"
              name="fullName"
              type="text"
              className="iw-input"
              autoComplete="name"
              minLength={2}
              maxLength={120}
              value={form.fullName}
              onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))}
              required
            />
          </div>

          <div className="iw-field">
            <label htmlFor="reg-email" className="iw-label">
              Email Address <span className="iw-required-mark" aria-hidden="true">*</span>
            </label>
            <span id="reg-email-hint" className="iw-hint">Format: you@example.com</span>
            <input
              id="reg-email"
              name="email"
              type="email"
              className="iw-input"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              aria-describedby="reg-email-hint"
              value={form.email}
              onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
              required
            />
          </div>

          <div className="iw-field">
            <label htmlFor="reg-phone" className="iw-label">
              Phone Number (Optional)
            </label>
            <input
              id="reg-phone"
              name="phone"
              type="tel"
              className="iw-input"
              autoComplete="tel"
              value={form.phone}
              onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
            />
          </div>

          <div className="iw-field">
            <label htmlFor="reg-password" className="iw-label">
              Password <span className="iw-required-mark" aria-hidden="true">*</span>
            </label>
            <span id="reg-pass-hint" className="iw-hint">
              Minimum 8 characters with uppercase, lowercase, number, and special character.
            </span>
            <div className="iw-password-wrap">
              <input
                id="reg-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                className="iw-input"
                autoComplete="new-password"
                minLength={8}
                pattern="(?=.*\d)(?=.*[a-z])(?=.*[A-Z])(?=.*[^\w\s]).{8,}"
                aria-describedby="reg-pass-hint"
                value={form.password}
                onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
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

          <div className="iw-field">
            <label htmlFor="reg-confirm" className="iw-label">
              Confirm Password <span className="iw-required-mark" aria-hidden="true">*</span>
            </label>
            <input
              id="reg-confirm"
              name="confirmPassword"
              type={showPassword ? 'text' : 'password'}
              className="iw-input"
              autoComplete="new-password"
              value={form.confirmPassword}
              onChange={(e) => setForm((f) => ({ ...f, confirmPassword: e.target.value }))}
              required
            />
          </div>

          <button type="submit" className="iw-btn iw-btn--primary" disabled={submitting}>
            {submitting ? 'Creating Account...' : 'Create Citizen Account'}
          </button>
        </form>

        <p className="iw-muted" style={{ marginTop: '1.25rem', fontSize: '0.875rem', textAlign: 'center' }}>
          Already registered? <Link to="/login" style={{ fontWeight: 600 }}>Sign In</Link>
        </p>
      </div>
    </div>
  );
}

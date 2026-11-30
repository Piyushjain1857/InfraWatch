import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api, getApiErrorMessage } from '../../services/api.js';
import { useToast } from '../../context/ToastContext.jsx';
import { ErrorBanner } from '../../components/FeedbackStates.jsx';

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { addToast } = useToast();
  const [token, setToken] = useState(searchParams.get('token') || '');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      await api.post('/auth/reset-password', { token: token.trim(), newPassword });
      addToast('Password reset successful. Please sign in.', { variant: 'success' });
      navigate('/login', { replace: true });
    } catch (err) {
      setError(getApiErrorMessage(err, 'Unable to reset password. The token may have expired.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="iw-container" style={{ paddingBlock: '3rem', maxWidth: '480px' }}>
      <div className="iw-card" style={{ padding: '2rem' }}>
        <h1 style={{ fontSize: '1.5rem', marginBottom: '0.5rem' }}>Choose a New Password</h1>
        <p className="iw-muted" style={{ marginBottom: '1.5rem' }}>
          Enter your reset token and choose a strong new password.
        </p>

        {error && (
          <div style={{ marginBottom: '1rem' }}>
            <ErrorBanner message={error} />
          </div>
        )}

        <form className="iw-form" onSubmit={handleSubmit}>
          <div className="iw-field">
            <label htmlFor="reset-token" className="iw-label">
              Reset Token <span className="iw-required-mark" aria-hidden="true">*</span>
            </label>
            <input
              id="reset-token"
              name="token"
              type="text"
              className="iw-input iw-mono"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              required
            />
          </div>

          <div className="iw-field">
            <label htmlFor="reset-new-password" className="iw-label">
              New Password <span className="iw-required-mark" aria-hidden="true">*</span>
            </label>
            <span id="reset-pass-hint" className="iw-hint">
              Minimum 8 characters with uppercase, lowercase, number, and special character.
            </span>
            <input
              id="reset-new-password"
              name="newPassword"
              type="password"
              className="iw-input"
              autoComplete="new-password"
              aria-describedby="reset-pass-hint"
              minLength={8}
              pattern="(?=.*\d)(?=.*[a-z])(?=.*[A-Z])(?=.*[^\w\s]).{8,}"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
            />
          </div>

          <div className="iw-field">
            <label htmlFor="reset-confirm-password" className="iw-label">
              Confirm New Password <span className="iw-required-mark" aria-hidden="true">*</span>
            </label>
            <input
              id="reset-confirm-password"
              name="confirmPassword"
              type="password"
              className="iw-input"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
            />
          </div>

          <button type="submit" className="iw-btn iw-btn--primary" disabled={submitting}>
            {submitting ? 'Updating...' : 'Reset Password'}
          </button>
        </form>

        <p style={{ marginTop: '1.25rem', fontSize: '0.875rem', textAlign: 'center' }}>
          <Link to="/login">Back to Sign In</Link>
        </p>
      </div>
    </div>
  );
}

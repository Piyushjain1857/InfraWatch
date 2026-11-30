import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api, getApiErrorMessage } from '../../services/api.js';
import { ErrorBanner } from '../../components/FeedbackStates.jsx';

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await api.post('/auth/forgot-password', { email: email.trim() });
      setSubmitted(true);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Unable to process password reset request.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="iw-container" style={{ paddingBlock: '3rem', maxWidth: '460px' }}>
      <div className="iw-card" style={{ padding: '2rem' }}>
        <h1 style={{ fontSize: '1.5rem', marginBottom: '0.5rem' }}>Reset Your Password</h1>
        <p className="iw-muted" style={{ marginBottom: '1.5rem' }}>
          Enter your registered email address and we will send password reset instructions if an account exists.
        </p>

        {error && (
          <div style={{ marginBottom: '1rem' }}>
            <ErrorBanner message={error} />
          </div>
        )}

        {submitted ? (
          <div className="iw-alert iw-alert--success">
            <span>
              If an account with that email exists, password reset instructions have been sent. Check your inbox or contact your administrator.
            </span>
          </div>
        ) : (
          <form className="iw-form" onSubmit={handleSubmit}>
            <div className="iw-field">
              <label htmlFor="fp-email" className="iw-label">
                Email Address <span className="iw-required-mark" aria-hidden="true">*</span>
              </label>
              <input
                id="fp-email"
                name="email"
                type="email"
                className="iw-input"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <button type="submit" className="iw-btn iw-btn--primary" disabled={submitting}>
              {submitting ? 'Sending...' : 'Send Reset Instructions'}
            </button>
          </form>
        )}

        <p style={{ marginTop: '1.25rem', fontSize: '0.875rem', textAlign: 'center' }}>
          <Link to="/login">Return to Sign In</Link>
        </p>
      </div>
    </div>
  );
}

import { useState } from 'react';
import { api, getApiErrorMessage } from '../../services/api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { ErrorBanner } from '../../components/FeedbackStates.jsx';
import { formatDateTime } from '../../components/StatusBadge.jsx';

export function ChangePasswordCard() {
  const { addToast } = useToast();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (newPassword !== confirmPassword) {
      setError('New passwords do not match.');
      return;
    }

    setSaving(true);
    try {
      await api.post('/auth/change-password', { currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      addToast('Password changed and active sessions rotated.', { variant: 'success' });
    } catch (err) {
      setError(getApiErrorMessage(err, 'Unable to update password.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="iw-card" aria-labelledby="change-pwd-heading">
      <h2 id="change-pwd-heading" style={{ fontSize: '1.125rem', marginBottom: '0.375rem' }}>
        Change Password
      </h2>
      <p className="iw-muted" style={{ marginBottom: '1rem', fontSize: '0.875rem' }}>
        Changing your password revokes other refresh sessions across devices.
      </p>
      {error && (
        <div style={{ marginBottom: '1rem' }}>
          <ErrorBanner message={error} />
        </div>
      )}
      <form className="iw-form" onSubmit={handleSubmit}>
        <div className="iw-field">
          <label htmlFor="cp-current" className="iw-label">Current Password</label>
          <input
            id="cp-current"
            type="password"
            className="iw-input"
            autoComplete="current-password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            required
          />
        </div>
        <div className="iw-field">
          <label htmlFor="cp-new" className="iw-label">New Password</label>
          <span id="cp-hint" className="iw-hint">
            Minimum 8 characters with uppercase, lowercase, number, and special character.
          </span>
          <input
            id="cp-new"
            type="password"
            className="iw-input"
            autoComplete="new-password"
            aria-describedby="cp-hint"
            minLength={8}
            pattern="(?=.*\d)(?=.*[a-z])(?=.*[A-Z])(?=.*[^\w\s]).{8,}"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            required
          />
        </div>
        <div className="iw-field">
          <label htmlFor="cp-confirm" className="iw-label">Confirm New Password</label>
          <input
            id="cp-confirm"
            type="password"
            className="iw-input"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            required
          />
        </div>
        <div>
          <button type="submit" className="iw-btn iw-btn--primary" disabled={saving}>
            {saving ? 'Updating Password...' : 'Update Password'}
          </button>
        </div>
      </form>
    </section>
  );
}

export function ProfilePage({ includeSecurity = false }) {
  const { user, setUser } = useAuth();
  const { addToast } = useToast();
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSave = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const res = await api.patch('/profile', {
        fullName: fullName.trim(),
        phone: phone.trim() || null,
      });
      setUser(res.data?.data?.user);
      addToast('Profile updated successfully.', { variant: 'success' });
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to update profile.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ maxWidth: '760px', marginInline: 'auto', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div>
        <h1>My Profile</h1>
        <p className="iw-muted">Manage your account contact details and inspect session metadata.</p>
      </div>

      <section className="iw-card">
        <div className="iw-field-grid" style={{ marginBottom: '1.25rem', paddingBottom: '1rem', borderBlockEnd: '1px solid var(--color-border)' }}>
          <div>
            <div className="iw-muted" style={{ fontSize: '0.78rem', fontWeight: 600 }}>Email Address</div>
            <div>{user?.email}</div>
          </div>
          <div>
            <div className="iw-muted" style={{ fontSize: '0.78rem', fontWeight: 600 }}>Account Role</div>
            <div>{user?.role?.replace('_', ' ')}</div>
          </div>
          {user?.department && (
            <div>
              <div className="iw-muted" style={{ fontSize: '0.78rem', fontWeight: 600 }}>Department</div>
              <div>{user.department.name}</div>
            </div>
          )}
          <div>
            <div className="iw-muted" style={{ fontSize: '0.78rem', fontWeight: 600 }}>Member Since</div>
            <div>{formatDateTime(user?.createdAt)}</div>
          </div>
        </div>

        {error && (
          <div style={{ marginBottom: '1rem' }}>
            <ErrorBanner message={error} />
          </div>
        )}

        <form className="iw-form" onSubmit={handleSave}>
          <div className="iw-field-grid">
            <div className="iw-field">
              <label htmlFor="prof-name" className="iw-label">Full Name</label>
              <input
                id="prof-name"
                type="text"
                className="iw-input"
                minLength={2}
                maxLength={120}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
              />
            </div>
            <div className="iw-field">
              <label htmlFor="prof-phone" className="iw-label">Phone Number</label>
              <input
                id="prof-phone"
                type="tel"
                className="iw-input"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>
          </div>
          <div>
            <button type="submit" className="iw-btn iw-btn--primary" disabled={saving}>
              {saving ? 'Saving...' : 'Save Profile Changes'}
            </button>
          </div>
        </form>
      </section>

      {includeSecurity && <ChangePasswordCard />}
    </div>
  );
}

export function SettingsPage() {
  const { user } = useAuth();
  return (
    <div style={{ maxWidth: '760px', marginInline: 'auto', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div>
        <h1>Account Settings</h1>
        <p className="iw-muted">Manage password security and session credentials.</p>
      </div>
      <div className="iw-card">
        <h2 style={{ fontSize: '1.0625rem', marginBottom: '0.375rem' }}>Session Security</h2>
        <p className="iw-muted" style={{ fontSize: '0.875rem' }}>
          Signed in as <strong>{user?.email}</strong> using HttpOnly rotating session cookies and CSRF protection.
          Last login: {formatDateTime(user?.lastLoginAt)}.
        </p>
      </div>
      <ChangePasswordCard />
    </div>
  );
}

import { useCallback, useEffect, useState } from 'react';
import { Monitor, Moon, ShieldCheck, Sun, Trash2 } from 'lucide-react';
import { api, getApiErrorMessage } from '../../services/api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useI18n } from '../../utils/i18n.jsx';
import { applyColorScheme, getStoredColorScheme } from '../../utils/theme.js';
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
        Changing your password revokes other active sessions across devices.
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

export function AppearanceAndMfaCard() {
  const { user, refreshUser } = useAuth();
  const { addToast } = useToast();
  const { locale, setLocale } = useI18n();
  const [scheme, setScheme] = useState(getStoredColorScheme);
  const [mfaSetupData, setMfaSetupData] = useState(null);
  const [mfaVerifyCode, setMfaVerifyCode] = useState('');
  const [backupCodes, setBackupCodes] = useState([]);
  const [disablePwd, setDisablePwd] = useState('');
  const [disableCode, setDisableCode] = useState('');
  const [sessions, setSessions] = useState([]);
  const [busy, setBusy] = useState(false);

  const loadSessions = useCallback(async () => {
    try {
      const res = await api.get('/auth/sessions');
      setSessions(res.data?.data?.sessions || []);
    } catch {
      // Ignore silent failure
    }
  }, []);

  useEffect(() => {
    loadSessions();
  }, [loadSessions]);

  const handleThemeChange = (next) => {
    setScheme(next);
    applyColorScheme(next);
  };

  const handleInitMfa = async () => {
    setBusy(true);
    try {
      const res = await api.post('/auth/mfa/setup');
      setMfaSetupData(res.data?.data || null);
      setBackupCodes([]);
    } catch (err) {
      addToast(getApiErrorMessage(err), { variant: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const handleEnableMfa = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await api.post('/auth/mfa/enable', { code: mfaVerifyCode.trim() });
      setBackupCodes(res.data?.data?.backupCodes || []);
      setMfaSetupData(null);
      setMfaVerifyCode('');
      await refreshUser();
      addToast('TOTP multi-factor authentication enabled.', { variant: 'success' });
    } catch (err) {
      addToast(getApiErrorMessage(err, 'Invalid verification code.'), { variant: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const handleDisableMfa = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post('/auth/mfa/disable', { currentPassword: disablePwd, code: disableCode.trim() });
      setDisablePwd('');
      setDisableCode('');
      await refreshUser();
      addToast('MFA disabled for your account.', { variant: 'info' });
    } catch (err) {
      addToast(getApiErrorMessage(err, 'Unable to disable MFA.'), { variant: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const handleRevokeSession = async (id) => {
    try {
      await api.delete(`/auth/sessions/${id}`);
      addToast('Session terminated.', { variant: 'info' });
      loadSessions();
    } catch (err) {
      addToast(getApiErrorMessage(err), { variant: 'error' });
    }
  };

  return (
    <>
      <section className="iw-card" aria-labelledby="appearance-heading">
        <h2 id="appearance-heading" style={{ fontSize: '1.125rem', marginBottom: '0.75rem' }}>
          Theme & Language Preferences
        </h2>
        <div className="iw-field-grid">
          <div className="iw-field">
            <span className="iw-label">Color Scheme</span>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
              {[
                { key: 'system', label: 'System', Icon: Monitor },
                { key: 'light', label: 'Light', Icon: Sun },
                { key: 'dark', label: 'Dark', Icon: Moon },
              ].map(({ key, label, Icon }) => (
                <button
                  key={key}
                  type="button"
                  className={scheme === key ? 'iw-btn iw-btn--primary iw-btn--sm' : 'iw-btn iw-btn--secondary iw-btn--sm'}
                  aria-pressed={scheme === key}
                  onClick={() => handleThemeChange(key)}
                >
                  <Icon size={14} aria-hidden="true" />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="iw-field">
            <span className="iw-label">Interface Language</span>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button
                type="button"
                className={locale === 'en' ? 'iw-btn iw-btn--primary iw-btn--sm' : 'iw-btn iw-btn--secondary iw-btn--sm'}
                onClick={() => setLocale('en')}
              >
                English
              </button>
              <button
                type="button"
                className={locale === 'hi' ? 'iw-btn iw-btn--primary iw-btn--sm' : 'iw-btn iw-btn--secondary iw-btn--sm'}
                onClick={() => setLocale('hi')}
              >
                हिन्दी (Hindi)
              </button>
            </div>
          </div>
        </div>
      </section>

      <section className="iw-card" aria-labelledby="mfa-heading">
        <div className="iw-card-header">
          <h2 id="mfa-heading" style={{ fontSize: '1.125rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <ShieldCheck size={18} aria-hidden="true" />
            <span>Multi-Factor Authentication (TOTP)</span>
          </h2>
          <span className={user?.mfaEnabled ? 'iw-badge iw-badge--resolved' : 'iw-badge iw-badge--medium'}>
            {user?.mfaEnabled ? 'Enabled' : 'Disabled'}
          </span>
        </div>

        {!user?.mfaEnabled && !mfaSetupData && (
          <div>
            <p className="iw-muted" style={{ marginBottom: '0.875rem', fontSize: '0.875rem' }}>
              Protect your account with an authenticator app (Google Authenticator, Authy, 1Password).
            </p>
            <button type="button" className="iw-btn iw-btn--primary iw-btn--sm" onClick={handleInitMfa} disabled={busy}>
              Set Up Authenticator App
            </button>
          </div>
        )}

        {mfaSetupData && (
          <form className="iw-form" onSubmit={handleEnableMfa}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1.25rem', alignItems: 'center' }}>
              <img src={mfaSetupData.qrDataUrl} alt="TOTP MFA QR Code" style={{ width: '160px', height: '160px', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)' }} />
              <div style={{ flex: 1, minWidth: '220px' }}>
                <p style={{ fontSize: '0.875rem', marginBottom: '0.5rem' }}>
                  Scan this QR code in your authenticator app or enter secret manually:
                </p>
                <div className="iw-mono" style={{ padding: '0.5rem', background: 'var(--color-bg)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', fontSize: '0.8rem', marginBottom: '0.75rem' }}>
                  {mfaSetupData.secret}
                </div>
                <div className="iw-field">
                  <label htmlFor="mfa-enable-code" className="iw-label">Enter 6-Digit Code</label>
                  <input
                    id="mfa-enable-code"
                    type="text"
                    inputMode="numeric"
                    className="iw-input iw-mono"
                    value={mfaVerifyCode}
                    onChange={(e) => setMfaVerifyCode(e.target.value)}
                    required
                  />
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button type="submit" className="iw-btn iw-btn--primary iw-btn--sm" disabled={busy}>Verify & Enable MFA</button>
              <button type="button" className="iw-btn iw-btn--secondary iw-btn--sm" onClick={() => setMfaSetupData(null)}>Cancel</button>
            </div>
          </form>
        )}

        {backupCodes.length > 0 && (
          <div className="iw-alert iw-alert--warning" style={{ marginTop: '0.875rem', flexDirection: 'column', gap: '0.4rem' }}>
            <strong>Save your single-use recovery backup codes now (shown once):</strong>
            <div className="iw-mono" style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
              {backupCodes.map((c) => (
                <span key={c} style={{ padding: '0.2rem 0.45rem', background: 'var(--color-surface)', borderRadius: '4px', border: '1px solid var(--color-border)' }}>
                  {c}
                </span>
              ))}
            </div>
          </div>
        )}

        {user?.mfaEnabled && (
          <form className="iw-form" onSubmit={handleDisableMfa}>
            <p className="iw-muted" style={{ fontSize: '0.85rem' }}>
              To disable TOTP MFA, confirm your password and a valid authenticator or backup code.
            </p>
            <div className="iw-field-grid">
              <div className="iw-field">
                <label htmlFor="mfa-dis-pwd" className="iw-label">Current Password</label>
                <input id="mfa-dis-pwd" type="password" className="iw-input" value={disablePwd} onChange={(e) => setDisablePwd(e.target.value)} required />
              </div>
              <div className="iw-field">
                <label htmlFor="mfa-dis-code" className="iw-label">Authenticator / Backup Code</label>
                <input id="mfa-dis-code" type="text" className="iw-input iw-mono" value={disableCode} onChange={(e) => setDisableCode(e.target.value)} required />
              </div>
            </div>
            <div>
              <button type="submit" className="iw-btn iw-btn--danger iw-btn--sm" disabled={busy}>Disable MFA</button>
            </div>
          </form>
        )}
      </section>

      <section className="iw-card" aria-labelledby="sessions-heading">
        <h2 id="sessions-heading" style={{ fontSize: '1.125rem', marginBottom: '0.75rem' }}>Active Sessions</h2>
        <div className="iw-table-region">
          <table className="iw-table">
            <thead>
              <tr>
                <th scope="col">Device</th>
                <th scope="col">IP Address</th>
                <th scope="col">MFA</th>
                <th scope="col">Last Active</th>
                <th scope="col">Action</th>
              </tr>
            </thead>
            <tbody>
              {sessions.map((s) => (
                <tr key={s.id}>
                  <td>{s.deviceInfo || 'Browser'} {s.isCurrent && <span className="iw-badge iw-badge--resolved">Current</span>}</td>
                  <td className="iw-mono">{s.ipAddress || '—'}</td>
                  <td>{s.mfaVerified ? 'Verified' : 'Standard'}</td>
                  <td>{formatDateTime(s.lastActiveAt)}</td>
                  <td>
                    <button
                      type="button"
                      className="iw-btn iw-btn--ghost iw-btn--sm"
                      onClick={() => handleRevokeSession(s.id)}
                      aria-label="Revoke session"
                    >
                      <Trash2 size={14} aria-hidden="true" />
                      <span>Revoke</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

export function ProfilePage({ includeSecurity = false }) {
  const { user, setUser } = useAuth();
  const { addToast } = useToast();
  const { locale } = useI18n();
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
        preferredLocale: locale,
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
    <div style={{ maxWidth: '820px', marginInline: 'auto', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div>
        <h1>My Profile & Security</h1>
        <p className="iw-muted">Manage contact information, theme/language preferences, MFA, and active sessions.</p>
      </div>

      <section className="iw-card">
        <div className="iw-field-grid" style={{ marginBottom: '1.25rem', paddingBottom: '1rem', borderBlockEnd: '1px solid var(--color-border)' }}>
          <div>
            <div className="iw-muted" style={{ fontSize: '0.78rem', fontWeight: 600 }}>Email Address</div>
            <div>{user?.email}</div>
          </div>
          <div>
            <div className="iw-muted" style={{ fontSize: '0.78rem', fontWeight: 600 }}>Account Role</div>
            <div>{user?.role?.replace(/_/g, ' ')}</div>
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

      <AppearanceAndMfaCard />
      {includeSecurity && <ChangePasswordCard />}
    </div>
  );
}

export function SettingsPage() {
  return (
    <div style={{ maxWidth: '820px', marginInline: 'auto', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div>
        <h1>Account Preferences & Security</h1>
        <p className="iw-muted">Configure color theme, language, multi-factor authentication, and password rotation.</p>
      </div>
      <AppearanceAndMfaCard />
      <ChangePasswordCard />
    </div>
  );
}

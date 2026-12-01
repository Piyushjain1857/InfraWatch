import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api, ensureCsrfToken, setCsrfToken } from '../services/api.js';
import { clearAllOfflineDrafts } from '../utils/offlineDrafts.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadSession = useCallback(async () => {
    try {
      await ensureCsrfToken().catch(() => {});
      const res = await api.get('/auth/me');
      setUser(res.data?.data?.user || null);
    } catch {
      try {
        const refreshed = await api.post('/auth/refresh');
        setUser(refreshed.data?.data?.user || null);
      } catch {
        setUser(null);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSession();
  }, [loadSession]);

  const login = useCallback(async (credentials) => {
    await ensureCsrfToken();
    const res = await api.post('/auth/login', credentials);
    const data = res.data?.data || {};
    if (data.mfaRequired) {
      return {
        mfaRequired: true,
        mfaChallengeToken: data.mfaChallengeToken,
      };
    }
    const loggedInUser = data.user;
    if (data.csrfToken) {
      setCsrfToken(data.csrfToken);
    }
    setUser(loggedInUser);
    return loggedInUser;
  }, []);

  const verifyMfaLogin = useCallback(async ({ mfaChallengeToken, code }) => {
    await ensureCsrfToken();
    const res = await api.post('/auth/mfa/verify-login', { mfaChallengeToken, code });
    const data = res.data?.data || {};
    if (data.csrfToken) {
      setCsrfToken(data.csrfToken);
    }
    setUser(data.user);
    return data.user;
  }, []);

  const register = useCallback(async (payload) => {
    await ensureCsrfToken();
    const res = await api.post('/auth/register', payload);
    const createdUser = res.data?.data?.user;
    if (res.data?.data?.csrfToken) {
      setCsrfToken(res.data.data.csrfToken);
    }
    setUser(createdUser);
    return createdUser;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } finally {
      setUser(null);
      queryClient.clear();
      await clearAllOfflineDrafts();
      if (typeof navigator !== 'undefined' && navigator.serviceWorker?.controller) {
        navigator.serviceWorker.controller.postMessage({ type: 'CLEAR_CACHE' });
      }
    }
  }, [queryClient]);

  const refreshUser = useCallback(async () => {
    const res = await api.get('/auth/me');
    const current = res.data?.data?.user || null;
    setUser(current);
    return current;
  }, []);

  const role = user?.role;
  const value = {
    user,
    loading,
    isAuthenticated: Boolean(user),
    isCitizen: role === 'CITIZEN',
    isFieldWorker: role === 'FIELD_WORKER',
    isDepartmentManager: role === 'DEPARTMENT_MANAGER',
    isAuditor: role === 'AUDITOR',
    isAdmin: ['ADMIN', 'SUPER_ADMIN', 'DEPARTMENT_MANAGER'].includes(role),
    isSuperAdmin: role === 'SUPER_ADMIN',
    login,
    verifyMfaLogin,
    register,
    logout,
    refreshUser,
    setUser,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}

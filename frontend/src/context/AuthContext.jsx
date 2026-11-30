import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, ensureCsrfToken, setCsrfToken } from '../services/api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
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
    const loggedInUser = res.data?.data?.user;
    if (res.data?.data?.csrfToken) {
      setCsrfToken(res.data.data.csrfToken);
    }
    setUser(loggedInUser);
    return loggedInUser;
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
    }
  }, []);

  const refreshUser = useCallback(async () => {
    const res = await api.get('/auth/me');
    const current = res.data?.data?.user || null;
    setUser(current);
    return current;
  }, []);

  const value = {
    user,
    loading,
    isAuthenticated: Boolean(user),
    isCitizen: user?.role === 'CITIZEN',
    isAdmin: user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN',
    isSuperAdmin: user?.role === 'SUPER_ADMIN',
    login,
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

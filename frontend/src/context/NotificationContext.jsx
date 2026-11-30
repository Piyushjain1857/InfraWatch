import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, API_BASE_URL } from '../services/api.js';
import { useAuth } from './AuthContext.jsx';
import { useToast } from './ToastContext.jsx';

const NotificationContext = createContext(null);

export function NotificationProvider({ children }) {
  const { isAuthenticated } = useAuth();
  const { addToast } = useToast();
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);

  const fetchNotifications = useCallback(async () => {
    if (!isAuthenticated) {
      setNotifications([]);
      setUnreadCount(0);
      return;
    }
    setLoading(true);
    try {
      const res = await api.get('/notifications', { params: { page: 1, limit: 20 } });
      setNotifications(res.data?.data?.notifications || []);
      setUnreadCount(res.data?.data?.unreadCount ?? 0);
    } catch {
      // Ignore silent background fetch failures
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated) {
      setNotifications([]);
      setUnreadCount(0);
      return undefined;
    }

    fetchNotifications();

    // Real-time Server-Sent Events subscription
    let eventSource = null;
    if (typeof EventSource !== 'undefined') {
      try {
        eventSource = new EventSource(`${API_BASE_URL}/notifications/stream`, {
          withCredentials: true,
        });
        eventSource.addEventListener('notification', (event) => {
          try {
            const incoming = JSON.parse(event.data);
            setNotifications((prev) => [incoming, ...prev.filter((n) => n.id !== incoming.id)].slice(0, 30));
            setUnreadCount((c) => c + 1);
            addToast(incoming.message, {
              title: incoming.title,
              variant: incoming.type === 'CRITICAL_ALERT' ? 'warning' : 'info',
            });
          } catch {
            // Ignore malformed SSE payload
          }
        });
      } catch {
        // Fallback to polling below
      }
    }

    const pollInterval = setInterval(fetchNotifications, 30000);
    return () => {
      clearInterval(pollInterval);
      if (eventSource) eventSource.close();
    };
  }, [isAuthenticated, fetchNotifications, addToast]);

  const markAsRead = useCallback(async (id) => {
    const res = await api.patch(`/notifications/${id}/read`);
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, isRead: true, readAt: new Date().toISOString() } : n))
    );
    setUnreadCount(res.data?.data?.unreadCount ?? 0);
  }, []);

  const markAllAsRead = useCallback(async () => {
    await api.patch('/notifications/read-all');
    setNotifications((prev) =>
      prev.map((n) => ({ ...n, isRead: true, readAt: n.readAt || new Date().toISOString() }))
    );
    setUnreadCount(0);
  }, []);

  return (
    <NotificationContext.Provider
      value={{
        notifications,
        unreadCount,
        loading,
        fetchNotifications,
        markAsRead,
        markAllAsRead,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications() {
  const ctx = useContext(NotificationContext);
  if (!ctx) throw new Error('useNotifications must be used within NotificationProvider');
  return ctx;
}

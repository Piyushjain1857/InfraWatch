import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { useQueryClient } from '@tanstack/react-query';
import { api, API_BASE_URL } from '../services/api.js';
import { useAuth } from './AuthContext.jsx';
import { useToast } from './ToastContext.jsx';

const NotificationContext = createContext(null);

function getSocketOrigin() {
  try {
    return new URL(API_BASE_URL).origin;
  } catch {
    return window.location.origin;
  }
}

export function NotificationProvider({ children }) {
  const { isAuthenticated } = useAuth();
  const { addToast } = useToast();
  const queryClient = useQueryClient();
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [socketConnected, setSocketConnected] = useState(false);
  const socketRef = useRef(null);

  const fetchNotifications = useCallback(async () => {
    if (!isAuthenticated) {
      setNotifications([]);
      setUnreadCount(0);
      return;
    }
    setLoading(true);
    try {
      const res = await api.get('/notifications', { params: { page: 1, limit: 25 } });
      setNotifications(res.data?.data?.notifications || []);
      setUnreadCount(res.data?.data?.unreadCount ?? 0);
    } catch {
      // Ignore transient network errors
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated) {
      setNotifications([]);
      setUnreadCount(0);
      setSocketConnected(false);
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
      return undefined;
    }

    fetchNotifications();

    const handleIncomingNotification = (incoming) => {
      setNotifications((prev) => [incoming, ...prev.filter((n) => n.id !== incoming.id)].slice(0, 35));
      setUnreadCount((c) => c + 1);
      addToast(incoming.message, {
        title: incoming.title,
        variant:
          incoming.type === 'CRITICAL_ALERT' || incoming.type === 'SLA_BREACHED'
            ? 'error'
            : incoming.type === 'SLA_WARNING'
              ? 'warning'
              : 'info',
      });
    };

    // Primary Socket.IO real-time connection
    const socket = io(getSocketOrigin(), {
      withCredentials: true,
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 8,
      reconnectionDelay: 1500,
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      setSocketConnected(true);
      fetchNotifications();
    });
    socket.on('disconnect', () => setSocketConnected(false));
    socket.on('notification:new', handleIncomingNotification);
    socket.on('complaint:created', () => {
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['complaints'] });
    });
    socket.on('complaint:updated', () => {
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['complaints'] });
    });
    socket.on('workorder:assigned', () => {
      queryClient.invalidateQueries({ queryKey: ['work-orders'] });
    });
    socket.on('workorder:updated', () => {
      queryClient.invalidateQueries({ queryKey: ['work-orders'] });
    });
    socket.on('sla:alert', (alert) => {
      addToast(alert.reason || `SLA alert for ${alert.trackingId}`, {
        title: `SLA Alert (Level ${alert.level})`,
        variant: alert.level >= 2 ? 'error' : 'warning',
      });
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
    });
    socket.on('dashboard:metrics_updated', () => {
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
    });

    const pollInterval = setInterval(fetchNotifications, 45000);
    return () => {
      clearInterval(pollInterval);
      socket.disconnect();
      socketRef.current = null;
      setSocketConnected(false);
    };
  }, [isAuthenticated, fetchNotifications, addToast, queryClient]);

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

  const subscribeComplaint = useCallback((complaintId) => {
    if (socketRef.current && complaintId) {
      socketRef.current.emit('complaint:subscribe', complaintId);
      return () => socketRef.current?.emit('complaint:unsubscribe', complaintId);
    }
    return () => {};
  }, []);

  return (
    <NotificationContext.Provider
      value={{
        notifications,
        unreadCount,
        loading,
        socketConnected,
        fetchNotifications,
        markAsRead,
        markAllAsRead,
        subscribeComplaint,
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

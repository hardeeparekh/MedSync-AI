import React, { createContext, useContext, useState, useEffect } from 'react';
import socketService from '../services/socketService';
import { getToken } from '../services/session.js';

const SocketContext = createContext();

export const useSocket = () => {
  const context = useContext(SocketContext);
  if (!context) {
    throw new Error('useSocket must be used within a SocketProvider');
  }
  return context;
};

export const SocketProvider = ({ children }) => {
  const [notifications, setNotifications] = useState([]);
  const [connected, setConnected] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  // The login token, watched so the connection follows sign-in and sign-out.
  // The user signs in after the site has loaded, without a page reload.
  const [token, setToken] = useState(() => getToken());

  useEffect(() => {
    const check = () => setToken(getToken());
    const interval = setInterval(check, 1000);
    window.addEventListener('storage', check); // sign-in or sign-out in another tab
    return () => {
      clearInterval(interval);
      window.removeEventListener('storage', check);
    };
  }, []);

  useEffect(() => {
    // ── JWT guard ────────────────────────────────────────────────────────
    // Don't attempt a socket connection without a valid token —
    // this is what caused the WebSocket auth errors.
    if (!token) {
      setConnected(false);
      setNotifications([]);
      setUnreadCount(0);
      return;
    }
    // ────────────────────────────────────────────────────────────────────

    // Connect to WebSocket server (token is read inside socketService.connect)
    socketService.connect();

    // Listen for connection status changes
    const checkConnection = () => {
      setConnected(socketService.isConnected());
    };

    // Set up notification listener
    const unsubscribe = socketService.onNotification((notification) => {
      setNotifications(prev => [notification, ...prev]);
      setUnreadCount(prev => prev + 1);
      
      // Show browser notification if permission granted
      if ('Notification' in window && Notification.permission === 'granted') {
        new Notification(notification.title, {
          body: notification.message,
          icon: '/favicon.ico',
          badge: '/favicon.ico',
          tag: notification.id,
        });
      }
    });

    // Check connection status periodically
    const interval = setInterval(checkConnection, 1000);

    // Load existing notifications
    setNotifications(socketService.getNotifications());

    return () => {
      clearInterval(interval);
      unsubscribe();
      socketService.disconnect();
    };
  }, [token]); // connects on sign-in, disconnects on sign-out

  // Request notification permission on mount
  useEffect(() => {
    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission().then(permission => {
        console.log('Notification permission:', permission);
      });
    }
  }, []);

  const markAllAsRead = () => {
    setUnreadCount(0);
  };

  const clearAllNotifications = () => {
    socketService.clearNotifications();
    setNotifications([]);
    setUnreadCount(0);
  };

  const removeNotification = (notificationId) => {
    socketService.removeNotification(notificationId);
    setNotifications(prev => prev.filter(n => n.id !== notificationId));
    if (unreadCount > 0) {
      setUnreadCount(prev => Math.max(0, prev - 1));
    }
  };

  const value = {
    notifications,
    connected,
    unreadCount,
    markAllAsRead,
    clearAllNotifications,
    removeNotification,
    socketService
  };

  return (
    <SocketContext.Provider value={value}>
      {children}
    </SocketContext.Provider>
  );
};
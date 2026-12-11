import React, { useState, useEffect } from 'react';
import { X, Bell, Clock, Pill, AlertCircle, Sparkles } from 'lucide-react';
import { useMedicine } from '../context/medicationContext.jsx';

// Reminder types that are about one dose and can be snoozed
const DOSE_REMINDER_TYPES = ['before', 'onTime', 'after', 'snooze'];
const SNOOZE_MINUTES = 10;

const NotificationToast = ({ notification, onRemove }) => {
  const { snoozeDose } = useMedicine();
  const [isVisible, setIsVisible] = useState(false);
  const [isExiting, setIsExiting] = useState(false);
  const [snoozeState, setSnoozeState] = useState('idle'); // idle | busy | done | failed
  const [snoozeMessage, setSnoozeMessage] = useState('');

  // A dose reminder names its medicine and dose, so it can be snoozed
  const canSnooze =
    DOSE_REMINDER_TYPES.includes(notification.type) &&
    Boolean(notification.medicineId) &&
    Boolean(notification.doseTime);

  const handleSnooze = async () => {
    setSnoozeState('busy');
    try {
      const result = await snoozeDose(notification.medicineId, notification.doseTime, SNOOZE_MINUTES);
      if (result?.ok) {
        setSnoozeState('done');
        setSnoozeMessage(`Snoozed. You will be reminded again in ${SNOOZE_MINUTES} minutes.`);
        setTimeout(() => handleClose(), 2000);
      } else {
        setSnoozeState('failed');
        setSnoozeMessage(
          result?.offline
            ? 'You are offline. The reminder was not snoozed.'
            : result?.data?.message || 'Could not snooze the reminder.'
        );
      }
    } catch (error) {
      console.error('Error snoozing the reminder:', error);
      setSnoozeState('failed');
      setSnoozeMessage('Could not reach the server.');
    }
  };

  useEffect(() => {
    // Slide in animation
    const timer = setTimeout(() => setIsVisible(true), 100);
    
    // Auto-hide: after 5 seconds, or 20 for a reminder that can be snoozed
    const hideTimer = setTimeout(() => {
      handleClose();
    }, canSnooze ? 20000 : 5000);

    return () => {
      clearTimeout(timer);
      clearTimeout(hideTimer);
    };
  }, []);

  const handleClose = () => {
    setIsExiting(true);
    setTimeout(() => {
      onRemove(notification.id);
    }, 300);
  };

  const getIcon = () => {
    switch (notification.type) {
      case 'before':
        return <Clock className="w-5 h-5 text-cyan-400" />;
      case 'onTime':
        return <Bell className="w-5 h-5 text-orange-400" />;
      case 'after':
        return <AlertCircle className="w-5 h-5 text-red-400" />;
      case 'snooze':
        return <Clock className="w-5 h-5 text-violet-400" />;
      case 'test':
        return <Sparkles className="w-5 h-5 text-purple-400" />;
      default:
        return <Pill className="w-5 h-5 text-blue-400" />;
    }
  };

  const getColorClasses = () => {
    switch (notification.type) {
      case 'before':
        return 'border-cyan-500/50 bg-cyan-500/10';
      case 'onTime':
        return 'border-orange-500/50 bg-orange-500/10';
      case 'after':
        return 'border-red-500/50 bg-red-500/10';
      case 'snooze':
        return 'border-violet-500/50 bg-violet-500/10';
      case 'test':
        return 'border-purple-500/50 bg-purple-500/10';
      default:
        return 'border-blue-500/50 bg-blue-500/10';
    }
  };

  return (
    <div
      className={`
        fixed top-4 right-4 z-50 w-80 max-w-sm
        transform transition-all duration-300 ease-out
        ${isVisible && !isExiting ? 'translate-x-0 opacity-100' : 'translate-x-full opacity-0'}
      `}
    >
      <div
        className={`
          rounded-xl border backdrop-blur-xl p-4 shadow-2xl
          ${getColorClasses()}
        `}
      >
        <div className="flex items-start space-x-3">
          {/* Icon */}
          <div className="flex-shrink-0 mt-0.5">
            {getIcon()}
          </div>

          {/* Content */}
          <div className="flex-1 min-w-0">
            <h4 className="text-sm font-semibold text-white mb-1">
              {notification.title}
            </h4>
            <p className="text-sm text-slate-300 leading-relaxed">
              {notification.message}
            </p>
            <p className="text-xs text-slate-400 mt-2">
              {new Date(notification.timestamp).toLocaleTimeString()}
            </p>

            {/* Snooze: get this reminder again in a few minutes */}
            {canSnooze && snoozeState !== 'done' && (
              <button
                type="button"
                onClick={handleSnooze}
                disabled={snoozeState === 'busy'}
                className="mt-2 px-3 py-1 rounded-lg text-xs font-medium bg-white/10 border border-white/20 text-white hover:bg-white/20 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {snoozeState === 'busy' ? 'Snoozing...' : `Snooze ${SNOOZE_MINUTES} min`}
              </button>
            )}
            {snoozeMessage && (
              <p role="status" className={`text-xs mt-2 ${snoozeState === 'failed' ? 'text-red-300' : 'text-emerald-300'}`}>
                {snoozeMessage}
              </p>
            )}
          </div>

          {/* Close button */}
          <button
            onClick={handleClose}
            className="flex-shrink-0 text-slate-400 hover:text-white transition-colors p-1 hover:bg-white/10 rounded-lg"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};

const NotificationContainer = ({ notifications, onRemoveNotification }) => {
  // Only show the most recent 3 notifications as toasts
  const recentNotifications = notifications.slice(0, 3);

  return (
    <div className="fixed top-0 right-0 z-50 pointer-events-none">
      <div className="space-y-2 p-4">
        {recentNotifications.map((notification, index) => (
          <div 
            key={`${notification.id || 'notif'}-${notification.timestamp || index}-${index}`} 
            className="pointer-events-auto"
            style={{ 
              zIndex: 1000 - index,
              transform: `translateY(${index * 4}px)`,
            }}
          >
            <NotificationToast
              notification={notification}
              onRemove={onRemoveNotification}
            />
          </div>
        ))}
      </div>
    </div>
  );
};

export default NotificationContainer;
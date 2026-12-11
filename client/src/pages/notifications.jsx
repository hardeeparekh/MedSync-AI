import React, { useState, useEffect } from 'react';
import { useNotification } from '../context/notificationContext';
import { useMedicine } from '../context/medicationContext';
import { markNotificationsSeen } from '../services/session.js';
import { 
  Bell, Clock, CheckCircle, AlertCircle, Sparkles, Pill, 
  Calendar, ArrowLeft, Filter, Trash2, RefreshCw, Menu
} from 'lucide-react';

export default function NotificationsPage() {
  const { notifications, fetchTodayNotifications, sendNotification } = useNotification();
  const { todayMedication, medicineStatus } = useMedicine();
  const [filteredNotifications, setFilteredNotifications] = useState([]);
  const [activeFilter, setActiveFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(false);


  
  useEffect(() => {
    // The user is looking at the list: the dot on the dashboard bell goes off.
    markNotificationsSeen();
    loadNotifications();
    console.log("notification message",notifications)
  }, []);

  useEffect(() => {
    filterNotifications();
  }, [notifications, activeFilter]);

  const loadNotifications = async () => {
    setLoading(true);
    try {
      await fetchTodayNotifications();
    } catch (error) {
      console.error('Error loading notifications:', error);
    } finally {
      setLoading(false);
    }
  };

  const filterNotifications = () => {
    if (activeFilter === 'all') {
      setFilteredNotifications(notifications);
    } else {
      const filtered = notifications.filter(notif => notif.type === activeFilter);
      setFilteredNotifications(filtered);
    }
  };

  const handleRefresh = async () => {
    await loadNotifications();
  };

  const getNotificationIcon = (type) => {
    switch (type) {
      case 'before':
        return <Clock className="w-5 h-5 text-sky-600" />;
      case 'onTime':
        return <Bell className="w-5 h-5 text-teal-600" />;
      case 'after':
        return <AlertCircle className="w-5 h-5 text-red-600" />;
      case 'test':
        return <Sparkles className="w-5 h-5 text-violet-600" />;
      case 'refill':
        return <Pill className="w-5 h-5 text-amber-600" />;
      case 'snooze':
        return <Clock className="w-5 h-5 text-violet-600" />;
      default:
        return <Bell className="w-5 h-5 text-slate-500" />;
    }
  };

  const getNotificationColor = (type) => {
    switch (type) {
      case 'before':
        return 'bg-sky-50';
      case 'onTime':
        return 'bg-teal-50';
      case 'after':
        return 'bg-red-50';
      case 'test':
        return 'bg-violet-50';
      case 'refill':
        return 'bg-amber-50';
      case 'snooze':
        return 'bg-violet-50';
      default:
        return 'bg-slate-100';
    }
  };

  const getNotificationBadge = (type) => {
    switch (type) {
      case 'before':
        return { text: 'Upcoming', color: 'bg-sky-50 text-sky-700 border-sky-200' };
      case 'onTime':
        return { text: 'Take Now', color: 'bg-teal-50 text-teal-700 border-teal-200' };
      case 'after':
        return { text: 'Missed', color: 'bg-red-50 text-red-700 border-red-200' };
      case 'test':
        return { text: 'Test', color: 'bg-violet-50 text-violet-700 border-violet-200' };
      case 'refill':
        return { text: 'Refill', color: 'bg-amber-50 text-amber-700 border-amber-200' };
      case 'snooze':
        return { text: 'Snoozed', color: 'bg-violet-50 text-violet-700 border-violet-200' };
      default:
        return { text: 'Info', color: 'bg-slate-100 text-slate-600 border-slate-200' };
    }
  };

  const formatTime = (timeString) => {
    const date = new Date(timeString);
    return date.toLocaleTimeString('en-US', { 
      hour: '2-digit', 
      minute: '2-digit',
      hour12: true 
    });
  };

  const formatDate = (timeString) => {
    const date = new Date(timeString);
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    if (date.toDateString() === today.toDateString()) {
      return 'Today';
    } else if (date.toDateString() === yesterday.toDateString()) {
      return 'Yesterday';
    } else {
      return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    }
  };

  const getTypeStats = () => {
    return {
      all: notifications.length,
      before: notifications.filter(n => n.type === 'before').length,
      onTime: notifications.filter(n => n.type === 'onTime').length,
      after: notifications.filter(n => n.type === 'after').length,
      snooze: notifications.filter(n => n.type === 'snooze').length
    };
  };

  const stats = getTypeStats();

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      
      {/* Sidebar */}
      <aside className={`fixed top-0 left-0 h-full w-64 bg-white border-r border-slate-200 z-50 transform transition-transform ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'} lg:translate-x-0`}>
        <div className="p-6 space-y-8">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-teal-600 text-white flex items-center justify-center shadow-sm">
              <Pill className="w-6 h-6" />
            </div>
            <span className="text-lg font-semibold text-slate-900">
              MedRemind
            </span>
          </div>

          <nav className="space-y-2">
            <button onClick={() => window.location.href = '/dashboard'} className="w-full flex items-center space-x-3 px-4 py-2.5 rounded-xl text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors">
              <Calendar className="w-5 h-5" />
              <span>Dashboard</span>
            </button>
            <button onClick={() => window.location.href = '/medications'} className="w-full flex items-center space-x-3 px-4 py-2.5 rounded-xl text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors">
              <Pill className="w-5 h-5" />
              <span>Medications</span>
            </button>
            <button className="w-full flex items-center space-x-3 px-4 py-2.5 rounded-xl bg-teal-50 text-teal-700 font-medium">
              <Bell className="w-5 h-5" />
              <span>Notifications</span>
            </button>
          </nav>
        </div>
      </aside>

      {/* Main Content */}
      <div className="lg:ml-64 p-6 lg:p-8 space-y-6 relative z-10">
        
        {/* Header */}
        <header className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div className="flex items-center space-x-4">
            <button onClick={() => setSidebarOpen(!sidebarOpen)} className="lg:hidden p-2 text-slate-600 hover:bg-slate-100 rounded-xl">
              <Menu className="w-6 h-6" />
            </button>
            <button onClick={() => window.location.href = '/dashboard'} className="p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900 rounded-xl transition-colors">
              <ArrowLeft className="w-6 h-6" />
            </button>
            <div>
              <h1 className="text-3xl font-semibold tracking-tight text-slate-900 flex items-center space-x-3">
                <span>Notifications</span>
                <div className="w-10 h-10 bg-teal-50 rounded-xl flex items-center justify-center">
                  <Bell className="w-5 h-5 text-teal-600" />
                </div>
              </h1>
              <p className="text-slate-500">Your medication reminders and alerts</p>
            </div>
          </div>
          
          <div className="flex items-center space-x-3">
            <button onClick={handleRefresh} className="px-4 py-2 bg-white hover:bg-slate-50 text-slate-700 rounded-xl border border-slate-300 shadow-sm transition-colors flex items-center space-x-2 group">
              <RefreshCw className="w-4 h-4 group-hover:rotate-180 transition-transform duration-500" />
              <span className="text-sm">Refresh</span>
            </button>
            <button onClick={sendNotification} className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white font-medium rounded-xl transition-colors flex items-center space-x-2 shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/40">
              <Bell className="w-4 h-4" />
              <span className="text-sm">Test Notify</span>
            </button>
          </div>
        </header>

        {/* Stats Cards */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
          <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm hover:border-teal-300 transition-colors">
            <div className="text-2xl font-semibold text-teal-600 mb-1">{stats.all}</div>
            <div className="text-sm text-slate-500">Total Today</div>
          </div>
          <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm hover:border-sky-300 transition-colors">
            <div className="text-2xl font-semibold text-sky-600 mb-1">{stats.before}</div>
            <div className="text-sm text-slate-500">Upcoming</div>
          </div>
          <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm hover:border-teal-300 transition-colors">
            <div className="text-2xl font-semibold text-teal-600 mb-1">{stats.onTime}</div>
            <div className="text-sm text-slate-500">Take Now</div>
          </div>
          <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm hover:border-red-300 transition-colors">
            <div className="text-2xl font-semibold text-red-600 mb-1">{stats.after}</div>
            <div className="text-sm text-slate-500">Missed</div>
          </div>
          <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm hover:border-violet-300 transition-colors">
            <div className="text-2xl font-semibold text-violet-600 mb-1">{stats.snooze}</div>
            <div className="text-sm text-slate-500">Snoozed</div>
          </div>
        </div>

        {/* Filter Tabs */}
        <div className="bg-white rounded-2xl p-1.5 border border-slate-200 shadow-sm flex space-x-1 overflow-x-auto">
          <button 
            onClick={() => setActiveFilter('all')}
            className={`px-5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap flex items-center space-x-2 ${activeFilter === 'all' ? 'bg-teal-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'}`}
          >
            <Filter className="w-4 h-4" />
            <span>All ({stats.all})</span>
          </button>
          <button 
            onClick={() => setActiveFilter('before')}
            className={`px-5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap flex items-center space-x-2 ${activeFilter === 'before' ? 'bg-teal-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'}`}
          >
            <Clock className="w-4 h-4" />
            <span>Upcoming ({stats.before})</span>
          </button>
          <button 
            onClick={() => setActiveFilter('onTime')}
            className={`px-5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap flex items-center space-x-2 ${activeFilter === 'onTime' ? 'bg-teal-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'}`}
          >
            <Bell className="w-4 h-4" />
            <span>Take Now ({stats.onTime})</span>
          </button>
          <button 
            onClick={() => setActiveFilter('after')}
            className={`px-5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap flex items-center space-x-2 ${activeFilter === 'after' ? 'bg-teal-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'}`}
          >
            <AlertCircle className="w-4 h-4" />
            <span>Missed ({stats.after})</span>
          </button>
          <button 
            onClick={() => setActiveFilter('snooze')}
            className={`px-5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap flex items-center space-x-2 ${activeFilter === 'snooze' ? 'bg-teal-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'}`}
          >
            <Sparkles className="w-4 h-4" />
            <span>Snoozed ({stats.snooze})</span>
          </button>
        </div>

        {/* Notifications List */}
        <div className="space-y-4">
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <div className="animate-spin rounded-full h-12 w-12 border-4 border-teal-600 border-t-transparent"></div>
            </div>
          ) : filteredNotifications.length === 0 ? (
            <div className="bg-white rounded-2xl p-12 border border-slate-200 shadow-sm text-center">
              <div className="w-20 h-20 bg-slate-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <Bell className="w-10 h-10 text-slate-400" />
              </div>
              <h3 className="text-xl font-semibold text-slate-900 mb-2">No Notifications</h3>
              <p className="text-slate-500">You don't have any {activeFilter !== 'all' ? activeFilter : ''} notifications yet</p>
            </div>
          ) : (
            filteredNotifications.map((notif, idx) => {
              const badge = getNotificationBadge(notif.type);
              return (
                <div key={idx} className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm hover:border-teal-300 hover:shadow-md transition-all group">
                  <div className="flex items-start space-x-4">
                    {/* Icon */}
                    <div className={`w-14 h-14 ${getNotificationColor(notif.type)} rounded-xl flex items-center justify-center flex-shrink-0 group-hover:scale-105 transition-transform`}>
                      {getNotificationIcon(notif.type)}
                    </div>

                    {/* Content */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-4 mb-2">
                        <div className="flex-1">
                          <div className="flex items-center space-x-3 mb-1">
                            <h3 className="text-lg font-semibold text-slate-900">{notif.title}</h3>
                            <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium border ${badge.color}`}>
                              {badge.text}
                            </span>
                          </div>
                          <p className="text-slate-600">{notif.message}</p>
                        </div>
                      </div>

                      {/* Meta Info */}
                      <div className="flex flex-wrap items-center gap-4 mt-4 text-sm text-slate-500">
                        <div className="flex items-center space-x-2">
                          <Clock className="w-4 h-4" />
                          <span>{formatTime(notif.time)}</span>
                        </div>
                        <div className="flex items-center space-x-2">
                          <Calendar className="w-4 h-4" />
                          <span>{formatDate(notif.time)}</span>
                        </div>
                        {notif.medicineName && (
                          <div className="flex items-center space-x-2">
                            <Pill className="w-4 h-4" />
                            <span>{notif.medicineName}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Empty State Helper */}
        {!loading && notifications.length === 0 && (
          <div className="bg-teal-50 rounded-2xl p-8 border border-teal-200 text-center">
            <Sparkles className="w-12 h-12 text-teal-600 mx-auto mb-4" />
            <h3 className="text-xl font-semibold text-slate-900 mb-2">Start Receiving Notifications</h3>
            <p className="text-slate-600 mb-4">Add medications to your schedule to receive timely reminders and alerts</p>
            <button onClick={() => window.location.href = '/addMedication'} className="px-6 py-3 bg-teal-600 hover:bg-teal-700 text-white rounded-xl font-medium transition-colors shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/40">
              Add Your First Medication
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
import React, { useState, useEffect } from 'react';
import {
  Pill, Calendar, TrendingUp, Clock, CheckCircle, XCircle, AlertCircle,
  Flame, Sparkles, MessageSquare, Brain, Heart, Activity, FileText,
  Settings, LogOut, Plus, ChevronRight, Bell, Menu, RefreshCw, CheckCircle2,
  Languages
} from 'lucide-react';
import { useMedicine } from '../context/medicationContext.jsx';
import { useNotification } from '../context/notificationContext.jsx';
import { useLanguage } from '../hooks/useTranslation.js';
import { useCalendarSync } from '../context/calendarSyncContext.jsx';
import { useSocket } from '../context/socketContext.jsx';
import { getNotificationsSeenAt } from '../services/session.js';

import Analytics from "./Analytics";


import Loader from '../components/Loader';
import Button from '../components/Button';

export default function Dashboard() {

  const { todayMedication, medicineStatus, updateStock, getStreakDays, getAdherenceStats, snoozeDose } = useMedicine();

  const { notifications, sendNotification, fetchTodayNotifications } = useNotification();
  const { unreadCount } = useSocket();

  const { syncStatus, checkSyncStatus, syncToCalendar, connectCalendar } = useCalendarSync();

  const { language: currentLanguage } = useLanguage();

  const [medications, setMedications] = useState([]);
  const [filteredMeds, setFilteredMeds] = useState([]);
  const [activeFilter, setActiveFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [processingMeds, setProcessingMeds] = useState({}); // Track loading state for each med action
  const [streak, setStreak] = useState(0);  // days in a row with good adherence, loaded from the server
  const [monthAdherence, setMonthAdherence] = useState(null); // % of logged doses taken in the last 30 days
  const [stockEdits, setStockEdits] = useState({}); // medicine id -> stock count being typed
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [linked, setLinked] = useState(false);
  const [account, setAccount] = useState('');
  const [syncToast, setSyncToast] = useState(null); // Toast notification state

  const [currentUser, setCurrentUser] = useState(null);
  const [showOriginal, setShowOriginal] = useState({});


  useEffect(() => {
    const storedUser = localStorage.getItem("user");
    console.log("storedUser: ", storedUser);
    if (storedUser) {
      try {
        const parsedUser = JSON.parse(storedUser);
        console.log("Loaded currentUser:", parsedUser);
        setCurrentUser(parsedUser);
      } catch (error) {
        console.error("Error parsing stored user:", error);
      }
    } else {
      console.warn("No user found in localStorage");
    }
  }, []);

  const refreshAdherenceNumbers = () => {
    getStreakDays().then(setStreak).catch(() => {});
    getAdherenceStats(30)
      .then((stats) => setMonthAdherence(stats && stats.totalDoses > 0 ? stats.averageAdherence : null))
      .catch(() => {});
  };

  useEffect(() => {
    fetchTodayMedications();
    refreshAdherenceNumbers();
    checkSyncStatus(); // Check calendar sync status on load
    fetchTodayNotifications(); // for the dot on the bell
  }, [checkSyncStatus]);

  // Doses logged while offline are sent when the connection returns.
  // Reload the list once they have reached the server.
  useEffect(() => {
    const onOfflineSync = () => {
      fetchTodayMedications();
      refreshAdherenceNumbers();
    };
    window.addEventListener('medsync:offline-sync', onOfflineSync);
    return () => window.removeEventListener('medsync:offline-sync', onOfflineSync);
  }, []);

  useEffect(() => {
    filterMedications();
  }, [medications, activeFilter]);

  const fetchTodayMedications = async () => {
    setLoading(true);
    try {
      let res = await todayMedication();
      // Offline: keep what is already on screen
      if (res?.offline) return;
      let data = res;
      if (res && typeof res.json === 'function') {
        data = await res.json();
      }
      console.log('Fetched today\'s medications:', data);
      setMedications(Array.isArray(data) ? data : data?.data || []);
      console.log("medications", data?.data || data);
    } catch (error) {
      console.error('Error fetching medications:', error);
    } finally {
      setLoading(false);
    }
  };


  const filterMedications = () => {
    if (activeFilter === 'all') {
      setFilteredMeds(medications);
    } else {
      const filtered = medications.filter(med =>
        med.dosageTimes.some(dt => dt.status === activeFilter)
      );
      console.log("filtered medicine ", filtered)
      setFilteredMeds(filtered);
    }
  };

  // Logs a dose. `doseIndex` is the position of the dose in the medicine's
  // dosageTimes; leave it out to log every dose of the medicine at once.
  const logDose = async (medId, status, doseIndex) => {
    const result = await medicineStatus(medId, status, doseIndex);

    // Offline: the action is saved on this device. Show the change now.
    if (result?.offline) {
      setMedications(prev => prev.map(med =>
        med._id !== medId
          ? med
          : {
            ...med,
            dosageTimes: med.dosageTimes.map((dt, i) =>
              doseIndex === undefined || i === doseIndex ? { ...dt, status } : dt
            )
          }
      ));
      return;
    }

    if (result && typeof result.json === 'function' && !result.ok) {
      const data = await result.json().catch(() => null);
      alert(data?.message || 'Could not update the dose. Please try again.');
      return;
    }

    await fetchTodayMedications();
    refreshAdherenceNumbers();
  };

  // "Mark Taken" on the card: every dose of the medicine
  const handleStatusToggle = async (medId) => {
    setProcessingMeds(prev => ({ ...prev, [medId]: true }));
    try {
      await logDose(medId, 'taken');
    } catch (error) {
      console.error('Error updating status:', error);
    } finally {
      setProcessingMeds(prev => ({ ...prev, [medId]: false }));
    }
  };

  const closeStockEdit = (medId) => {
    setStockEdits(prev => {
      const next = { ...prev };
      delete next[medId];
      return next;
    });
  };

  // Saves the doses left for a medicine, for example after a refill.
  // An empty value stops tracking stock for it.
  const handleSaveStock = async (medId) => {
    const text = String(stockEdits[medId] ?? '').trim();
    if (text !== '') {
      const count = Number(text);
      if (!Number.isInteger(count) || count < 0 || count > 100000) {
        alert('Doses in stock must be a whole number from 0 to 100000, or left empty.');
        return;
      }
    }

    const key = `${medId}:stock`;
    setProcessingMeds(prev => ({ ...prev, [key]: true }));
    try {
      const result = await updateStock(medId, text === '' ? '' : Number(text));

      if (!result) {
        alert('Please log in again to update the stock.');
        return;
      }
      if (result.offline) {
        alert('You are offline. Update the stock when you are back online.');
        return;
      }
      if (!result.ok) {
        alert(result.data?.message || 'Could not update the stock. Please try again.');
        return;
      }

      setMedications(prev => prev.map(med =>
        med._id === medId
          ? {
            ...med,
            stockCount: result.data?.stockCount ?? null,
            stockDaysLeft: result.data?.stockDaysLeft ?? null,
            lowStock: result.data?.lowStock === true
          }
          : med
      ));
      closeStockEdit(medId);
    } catch (err) {
      console.error('Error updating stock:', err);
      alert('Could not reach the server. Please try again.');
    } finally {
      setProcessingMeds(prev => ({ ...prev, [key]: false }));
    }
  };

  // "Snooze" on one dose: the reminder comes again after `minutes`
  const handleSnooze = async (medId, doseIndex, doseTime, minutes) => {
    const key = `${medId}:${doseIndex}`;
    setProcessingMeds(prev => ({ ...prev, [key]: true }));
    try {
      const result = await snoozeDose(medId, doseTime, minutes);
      if (!result) {
        alert('Please log in again to snooze a reminder.');
        return;
      }
      if (result.offline) {
        alert('You are offline. A reminder can be snoozed when you are back online.');
        return;
      }
      if (!result.ok) {
        alert(result.data?.message || 'Could not snooze the reminder. Please try again.');
        return;
      }
      setMedications(prev => prev.map(med =>
        med._id !== medId
          ? med
          : {
            ...med,
            dosageTimes: med.dosageTimes.map((dt, i) =>
              i === doseIndex ? { ...dt, snoozedUntil: result.data?.snoozedUntil ?? null } : dt
            )
          }
      ));
    } catch (err) {
      console.error('Error snoozing the reminder:', err);
      alert('Could not reach the server. Please try again.');
    } finally {
      setProcessingMeds(prev => ({ ...prev, [key]: false }));
    }
  };

  // "Taken" / "Skip" on one dose
  const handleDoseStatus = async (medId, doseIndex, status) => {
    const key = `${medId}:${doseIndex}`;
    setProcessingMeds(prev => ({ ...prev, [key]: true }));
    try {
      await logDose(medId, status, doseIndex);
    } catch (err) {
      console.error('Error updating dose status:', err);
    } finally {
      setProcessingMeds(prev => ({ ...prev, [key]: false }));
    }
  };


  const getStatusColor = (status) => {
    switch (status) {
      case 'taken': return 'bg-emerald-50 text-emerald-600';
      case 'missed': return 'bg-red-50 text-red-600';
      case 'delayed': return 'bg-amber-50 text-amber-600';
      case 'skipped': return 'bg-sky-50 text-sky-600';
      default: return 'bg-slate-100 text-slate-600';
    }
  };

  const getStatusIcon = (status) => {
    switch (status) {
      case 'taken': return <CheckCircle className="w-5 h-5" />;
      case 'missed': return <XCircle className="w-5 h-5" />;
      case 'delayed': return <AlertCircle className="w-5 h-5" />;
      case 'skipped': return <ChevronRight className="w-5 h-5" />;
      default: return <Clock className="w-5 h-5" />;
    }
  };

  const getStatusBorder = (status) => {
    switch (status) {
      case 'taken': return 'border-emerald-200';
      case 'missed': return 'border-red-200';
      case 'delayed': return 'border-amber-200';
      case 'skipped': return 'border-sky-200';
      default: return 'border-slate-200';
    }
  };

  const getTodayStats = () => {
    const allDoses = Array.isArray(medications)
      ? medications.flatMap(m => Array.isArray(m.dosageTimes) ? m.dosageTimes : [])
      : [];
    return {
      total: allDoses.length,
      taken: allDoses.filter(d => d.status === 'taken').length,
      missed: allDoses.filter(d => d.status === 'missed').length,
      delayed: allDoses.filter(d => d.status === 'delayed').length,
      skipped: allDoses.filter(d => d.status === 'skipped').length,
      pending: allDoses.filter(d => d.status === 'pending').length
    };
  };

  const stats = getTodayStats();
  const adherenceRate = stats.total > 0 ? Math.round((stats.taken / stats.total) * 100) : 0;

  // New for the bell: a notification that arrived live while this page is
  // open, or one in today's list that was sent after the notifications page
  // was last opened. Reminders still to come (a time in the future) do not count.
  const seenAt = getNotificationsSeenAt();
  const hasNewNotifications =
    unreadCount > 0 ||
    (Array.isArray(notifications) ? notifications : []).some((item) => {
      const sentAt = new Date(item.time).getTime();
      return Number.isFinite(sentAt) && sentAt <= Date.now() && sentAt > seenAt;
    });

  const aiAgents = [
    { icon: Brain, title: 'Medical Knowledge', color: 'bg-violet-50 text-violet-600', desc: 'Ask about diseases & symptoms' },
    { icon: Heart, title: 'Personal Health', color: 'bg-rose-50 text-rose-600', desc: 'Track your health journey' },
    { icon: Pill, title: 'Medication Specialist', color: 'bg-sky-50 text-sky-600', desc: 'Drug info & interactions' },
    { icon: Activity, title: 'Emergency Triage', color: 'bg-amber-50 text-amber-600', desc: 'Urgent symptom assessment' }
  ];

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    window.location.href = '/';
  };

  const handleConnectCalendar = async () => {
    try {
      connectCalendar();
    } catch (err) {
      console.error(err);
    }
  };

  const handleSyncCalendar = async () => {
    console.log("[Dashboard] Sync button clicked");
    setSyncToast({ type: 'loading', message: 'Syncing medications to Google Calendar...' });

    try {
      console.log("[Dashboard] Starting sync...");
      const result = await syncToCalendar();
      console.log(`[Dashboard] Sync successful:`, result);

      setSyncToast({
        type: 'success',
        message: `Success! Synced ${result.syncedEvents} medication events to Google Calendar.`,
        details: `${result.syncedMedications} medications processed`
      });

      // Auto-hide success toast after 5 seconds
      setTimeout(() => setSyncToast(null), 5000);

      // Refresh sync status
      await checkSyncStatus();
    } catch (error) {
      console.error('[Dashboard] Sync error:', error);
      setSyncToast({
        type: 'error',
        message: `Sync failed: ${error.message || 'Unknown error'}`,
        details: 'Check your Google Calendar connection and try again.'
      });

      // Auto-hide error toast after 7 seconds
      setTimeout(() => setSyncToast(null), 7000);
    }
  };



  // Removed old calendar status logic - now using CalendarSyncContext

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
            <button className="w-full flex items-center space-x-3 px-4 py-2.5 rounded-xl bg-teal-50 text-teal-700 font-medium">
              <Calendar className="w-5 h-5" />
              <span>Dashboard</span>
            </button>
            <button onClick={() => window.location.href = '/medications'} className="w-full flex items-center space-x-3 px-4 py-2.5 rounded-xl text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors">
              <Pill className="w-5 h-5" />
              <span>Medications</span>
            </button>
            <button onClick={() => window.location.href = '/dose-calendar'} className="w-full flex items-center space-x-3 px-4 py-2.5 rounded-xl text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors">
              <Clock className="w-5 h-5" />
              <span>Dose History</span>
            </button>
            <button onClick={() => window.location.href = '/analytics'} className="w-full flex items-center space-x-3 px-4 py-2.5 rounded-xl text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors">
              <TrendingUp className="w-5 h-5" />
              <span>Analytics</span>
            </button>
            <button onClick={() => window.location.href = '/agents'} className="w-full flex items-center space-x-3 px-4 py-2.5 rounded-xl text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors">
              <MessageSquare className="w-5 h-5" />
              <span>AI Assistant</span>
            </button>
            <button onClick={() => window.location.href = '/health'} className="w-full flex items-center space-x-3 px-4 py-2.5 rounded-xl text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors">
              <Settings className="w-5 h-5" />
              <span>Health Profile</span>
            </button>
            <button onClick={() => window.location.href = '/settings'} className="w-full flex items-center space-x-3 px-4 py-2.5 rounded-xl text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors">
              <Languages className="w-5 h-5" />
              <span>Settings and Caregiver</span>
            </button>

            {/* Calendar Sync Section */}
            <div className="pt-4 border-t border-slate-200">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-400 mb-2 px-4">CALENDAR SYNC</p>

              {syncStatus.isLinked ? (
                <div className="space-y-2">
                  <div className="px-4 py-2 text-emerald-700 text-sm flex items-center space-x-2">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Google Calendar Connected</span>
                  </div>

                  <button
                    onClick={handleSyncCalendar}
                    disabled={syncStatus.isSyncing}
                    className="w-full flex items-center space-x-3 px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 hover:bg-emerald-100 transition-colors disabled:opacity-50"
                  >
                    <RefreshCw className={`w-5 h-5 ${syncStatus.isSyncing ? 'animate-spin' : ''}`} />
                    <span>{syncStatus.isSyncing ? 'Syncing...' : 'Sync Medications'}</span>
                  </button>

                  {syncStatus.lastSync && (
                    <p className="text-slate-500 text-xs px-4">
                      Last sync: {new Date(syncStatus.lastSync).toLocaleDateString()}
                    </p>
                  )}
                </div>
              ) : (
                <button
                  onClick={handleConnectCalendar}
                  className="w-full flex items-center space-x-3 px-4 py-2.5 rounded-xl text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors"
                >
                  <Calendar className="w-5 h-5" />
                  <span>Connect Google Calendar</span>
                </button>
              )}
            </div>
          </nav>

          <div className="absolute bottom-6 left-6 right-6">
            <button onClick={handleLogout} className="w-full flex items-center space-x-3 px-4 py-3 rounded-xl text-slate-600 hover:bg-red-50 hover:text-red-600 transition-colors">
              <LogOut className="w-5 h-5" />
              <span>Logout</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="lg:ml-64 px-4 sm:px-6 py-6 space-y-6 overflow-x-hidden">

        {/* Header */}
        <header className="flex justify-between items-center">
          <div className="flex items-center space-x-4">
            <button onClick={() => setSidebarOpen(!sidebarOpen)} className="lg:hidden p-2 text-slate-600 hover:bg-slate-100 rounded-lg">
              <Menu className="w-6 h-6" />
            </button>
            <div>
              <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">Welcome Back!</h1>
              <p className="text-slate-500">Here's your health overview for today</p>
            </div>
          </div>
          <button
            onClick={() => window.location.href = '/notifications'}
            aria-label={hasNewNotifications ? 'Notifications (new)' : 'Notifications'}
            className="relative p-3 bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900 rounded-xl shadow-sm transition-colors"
          >
            <Bell className="w-6 h-6" />
            {/* The dot shows only when something arrived since the notifications page was last opened */}
            {hasNewNotifications && (
              <span className="absolute top-2 right-2 w-2 h-2 bg-rose-500 rounded-full ring-2 ring-white animate-pulse" />
            )}
          </button>
        </header>

        {/* Hero Stats */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm hover:shadow-md transition-shadow">
            <div className="flex items-center justify-between mb-4">
              <div className="w-12 h-12 bg-amber-50 rounded-xl flex items-center justify-center">
                <Flame className="w-6 h-6 text-amber-600" />
              </div>
              <span className="text-3xl font-semibold text-slate-900">{streak}</span>
            </div>
            <h3 className="text-sm font-medium text-slate-600">Day Streak</h3>
            <p className="text-xs text-slate-500 mt-1">Keep it going! 🔥</p>
          </div>

          <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm hover:shadow-md transition-shadow">
            <div className="flex items-center justify-between mb-4">
              <div className="w-12 h-12 bg-emerald-50 rounded-xl flex items-center justify-center">
                <CheckCircle className="w-6 h-6 text-emerald-600" />
              </div>
              <span className="text-3xl font-semibold text-slate-900">{adherenceRate}%</span>
            </div>
            <h3 className="text-sm font-medium text-slate-600">Today's Adherence</h3>
            <p className="text-xs text-slate-500 mt-1">{stats.taken} of {stats.total} taken</p>
          </div>

          <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm hover:shadow-md transition-shadow">
            <div className="flex items-center justify-between mb-4">
              <div className="w-12 h-12 bg-sky-50 rounded-xl flex items-center justify-center">
                <Pill className="w-6 h-6 text-sky-600" />
              </div>
              <span className="text-3xl font-semibold text-slate-900">{stats.total}</span>
            </div>
            <h3 className="text-sm font-medium text-slate-600">Total Doses Today</h3>
            <p className="text-xs text-slate-500 mt-1">{stats.pending} pending</p>
          </div>

          <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm hover:shadow-md transition-shadow">
            <div className="flex items-center justify-between mb-4">
              <div className="w-12 h-12 bg-violet-50 rounded-xl flex items-center justify-center">
                <TrendingUp className="w-6 h-6 text-violet-600" />
              </div>
              <span className="text-3xl font-semibold text-slate-900">{monthAdherence === null ? '—' : `${monthAdherence}%`}</span>
            </div>
            <h3 className="text-sm font-medium text-slate-600">Last 30 Days</h3>
            <p className="text-xs text-slate-500 mt-1">{monthAdherence === null ? 'No doses logged yet' : 'Doses taken, of those logged'}</p>
          </div>
        </div>

        {/* Analytics Section */}
        {currentUser && (
          <div className="mt-8">
            <Analytics userId={currentUser?.id || currentUser?._id} />
          </div>
        )}

        {/* Main Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

          {/* Today's Medications */}
          <div className="col-span-1 lg:col-span-2 space-y-6 w-full">

            {/* Filter Tabs */}
            <div className="bg-white rounded-2xl p-1.5 border border-slate-200 shadow-sm flex space-x-1 overflow-x-auto">
              <button
                onClick={() => setActiveFilter('all')}
                className={`px-3 sm:px-6 py-2 sm:py-3 rounded-xl text-sm font-medium transition-all whitespace-nowrap ${activeFilter === 'all' ? 'bg-teal-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'}`}
              >
                All ({stats.total})
              </button>
              <button
                onClick={() => setActiveFilter('taken')}
                className={`px-3 sm:px-6 py-2 sm:py-3 rounded-xl text-sm font-medium transition-all whitespace-nowrap ${activeFilter === 'taken' ? 'bg-emerald-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'}`}
              >
                Taken ({stats.taken})
              </button>
              <button
                onClick={() => setActiveFilter('pending')}
                className={`px-3 sm:px-6 py-2 sm:py-3 rounded-xl text-sm font-medium transition-all whitespace-nowrap ${activeFilter === 'pending' ? 'bg-slate-700 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'}`}
              >
                Pending ({stats.pending})
              </button>
              <button
                onClick={() => setActiveFilter('delayed')}
                className={`px-3 sm:px-6 py-2 sm:py-3 rounded-xl text-sm font-medium transition-all whitespace-nowrap ${activeFilter === 'delayed' ? 'bg-amber-500 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'}`}
              >
                Delayed ({stats.delayed})
              </button>
              <button
                onClick={() => setActiveFilter('skipped')}
                className={`px-3 sm:px-6 py-2 sm:py-3 rounded-xl text-sm font-medium transition-all whitespace-nowrap ${activeFilter === 'skipped' ? 'bg-sky-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'}`}
              >
                Skipped ({stats.skipped})
              </button>
              <button
                onClick={() => setActiveFilter('missed')}
                className={`px-3 sm:px-6 py-2 sm:py-3 rounded-xl text-sm font-medium transition-all whitespace-nowrap ${activeFilter === 'missed' ? 'bg-red-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'}`}
              >
                Missed ({stats.missed})
              </button>
            </div>

            {/* Medications List */}
            <div className="space-y-4">
              {loading ? (
                <div className="flex items-center justify-center py-12">
                  <Loader size="lg" color="orange" />
                </div>
              ) : filteredMeds.length === 0 ? (
                  <div className="bg-white rounded-2xl p-6 sm:p-12 border border-slate-200 shadow-sm text-center">
                  <Sparkles className="w-16 h-16 text-slate-300 mx-auto mb-4" />
                  <p className="text-slate-500">No medications to show</p>
                </div>
              ) : (
                (Array.isArray(filteredMeds) ? filteredMeds : []).map((med, idx) => {
                  // Determine which instructions to display
                  const isTranslated = med.userLanguage && med.userLanguage !== 'en';
                  const displayInstructions = showOriginal[med._id]
                    ? (med.originalInstructions || med.pillDescription)
                    : (med.displayInstructions || med.pillDescription);
                  // Stock is tracked when the medicine has a count of doses left
                  const stockTracked = Number.isInteger(med.stockCount);
                  const stockLabel = `${med.stockCount} ${med.stockCount === 1 ? 'dose' : 'doses'}`;
                  // stockDaysLeft: days until the stock runs out (0 = today)
                  const runOutLabel = med.stockDaysLeft === 0
                    ? 'today'
                    : med.stockDaysLeft === 1
                      ? 'tomorrow'
                      : `in ${med.stockDaysLeft} days`;

                  return (
                    <div key={med._id || idx} className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm flex flex-wrap gap-2 overflow-x-hidden">
                      <div className="flex items-start justify-between mb-4">
                        <div className="flex items-center space-x-4">
                          <div className={`w-14 h-14 ${getStatusColor(med.dosageTimes[0]?.status)} rounded-xl flex items-center justify-center`}>
                            {getStatusIcon(med.dosageTimes[0]?.status)}
                          </div>
                          <div>
                            <h3 className="text-lg font-semibold text-slate-900">{med.pillName}</h3>
                            <p className="text-slate-500 text-sm">{med.dosageAmount} • {med.frequency}</p>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => { window.location.href = `/dose-calendar?med=${encodeURIComponent(med._id)}`; }}
                            aria-label={`Dose history of ${med.pillName}`}
                            className="px-3 py-2 rounded-lg text-sm bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 transition-colors"
                          >
                            History
                          </button>
                          <button
                            type="button"
                            onClick={() => { window.location.href = `/addMedication?edit=${encodeURIComponent(med._id)}`; }}
                            aria-label={`Edit ${med.pillName}`}
                            className="px-3 py-2 rounded-lg text-sm bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 transition-colors"
                          >
                            Edit
                          </button>
                          <Button
                            onClick={() => handleStatusToggle(med._id)}
                            isLoading={processingMeds[med._id]}
                            variant="primary"
                            className="px-4 py-2 text-sm shadow-sm"
                          >
                            {med.dosageTimes.length > 1 ? 'Mark All Taken' : 'Mark Taken'}
                          </Button>
                        </div>
                      </div>

                      {
                        displayInstructions && (
                          <div className="mb-4">
                            <div className="flex items-start justify-between gap-2">
                              <p className="text-slate-600 text-sm flex-1">{displayInstructions}</p>
                              {isTranslated && (
                                <button
                                  onClick={() => setShowOriginal(prev => ({ ...prev, [med._id]: !prev[med._id] }))}
                                  className="flex items-center gap-1 px-2 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-700 text-xs transition-colors"
                                  title={showOriginal[med._id] ? "Show translated version" : "Show original English"}
                                >
                                  <Languages className="w-3 h-3" />
                                  {showOriginal[med._id] ? 'EN' : currentLanguage.toUpperCase()}
                                </button>
                              )}
                            </div>
                            {isTranslated && !showOriginal[med._id] && (
                              <p className="text-sky-600/80 text-xs mt-1 flex items-center gap-1">
                                <Languages className="w-3 h-3" />
                                Translated from English
                              </p>
                            )}
                          </div>
                        )
                      }

                      <div className="flex flex-wrap gap-2 w-full">
                        {med.dosageTimes.map((dt, i) => {
                          const doseBusy = processingMeds[`${med._id}:${i}`] || processingMeds[med._id];
                          return (
                            <div key={i} className={`px-3 py-1 rounded-lg ${getStatusColor(dt.status)} border ${getStatusBorder(dt.status)} flex flex-wrap items-center gap-2`}>
                              <Clock className="w-4 h-4" />
                              <span className="text-sm font-medium text-slate-700">{dt.time}</span>
                              <span className="text-xs opacity-75 capitalize">({dt.status})</span>
                              {/* Log this dose: when it was taken, or that it was skipped */}
                              <button
                                type="button"
                                onClick={() => handleDoseStatus(med._id, i, 'taken')}
                                disabled={doseBusy || dt.status === 'taken'}
                                aria-label={`Mark the ${dt.time} dose of ${med.pillName} as taken`}
                                className="px-2 py-0.5 rounded-md text-xs font-medium bg-emerald-50 border border-emerald-200 text-emerald-700 hover:bg-emerald-100 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                              >
                                Taken
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDoseStatus(med._id, i, 'skipped')}
                                disabled={doseBusy || dt.status === 'skipped'}
                                aria-label={`Mark the ${dt.time} dose of ${med.pillName} as skipped`}
                                className="px-2 py-0.5 rounded-md text-xs font-medium bg-sky-50 border border-sky-200 text-sky-700 hover:bg-sky-100 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                              >
                                Skip
                              </button>
                              {/* Snooze: get the reminder again later. Only for a dose not logged yet. */}
                              {dt.status === 'pending' && (
                                <select
                                  value=""
                                  disabled={doseBusy}
                                  onChange={(e) => {
                                    const minutes = Number(e.target.value);
                                    if (minutes) handleSnooze(med._id, i, dt.time, minutes);
                                  }}
                                  aria-label={`Snooze the ${dt.time} reminder for ${med.pillName}`}
                                  className="px-1 py-0.5 rounded-md text-xs font-medium bg-violet-50 border border-violet-200 text-violet-700 hover:bg-violet-100 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                                >
                                  <option value="" className="text-slate-900">Snooze</option>
                                  {[5, 10, 15, 30, 60].map(minutes => (
                                    <option key={minutes} value={minutes} className="text-slate-900">
                                      {minutes === 60 ? '1 hour' : `${minutes} min`}
                                    </option>
                                  ))}
                                </select>
                              )}
                              {dt.status === 'pending' && dt.snoozedUntil && new Date(dt.snoozedUntil) > new Date() && (
                                <span className="text-xs text-violet-600">
                                  Snoozed until {new Date(dt.snoozedUntil).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      {/* Doses left, a refill warning when low, and a way to update the count */}
                      <div className="flex flex-wrap items-center gap-2 w-full text-sm">
                        {stockTracked ? (
                          <span className={med.lowStock || med.stockCount === 0 ? 'text-amber-700 font-medium' : 'text-slate-500'}>
                            {med.stockCount === 0
                              ? 'Out of stock. Refill now.'
                              : med.lowStock
                                ? `${stockLabel} left. They run out ${runOutLabel}. Time to refill.`
                                : `${stockLabel} in stock`}
                          </span>
                        ) : (
                          <span className="text-slate-500">Stock not tracked</span>
                        )}

                        {stockEdits[med._id] === undefined ? (
                          <button
                            type="button"
                            onClick={() => setStockEdits(prev => ({ ...prev, [med._id]: stockTracked ? String(med.stockCount) : '' }))}
                            className="px-2 py-0.5 rounded-md text-xs font-medium bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 transition-colors"
                          >
                            {stockTracked ? 'Update stock' : 'Add stock count'}
                          </button>
                        ) : (
                          <>
                            <input
                              type="number"
                              min={0}
                              max={100000}
                              step={1}
                              value={stockEdits[med._id]}
                              onChange={(e) => setStockEdits(prev => ({ ...prev, [med._id]: e.target.value }))}
                              aria-label={`Doses of ${med.pillName} in stock`}
                              placeholder="Doses"
                              className="w-24 px-2 py-1 rounded-md bg-white border border-slate-300 text-slate-900 text-sm focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20"
                            />
                            <button
                              type="button"
                              onClick={() => handleSaveStock(med._id)}
                              disabled={processingMeds[`${med._id}:stock`]}
                              className="px-2 py-0.5 rounded-md text-xs font-medium bg-emerald-50 border border-emerald-200 text-emerald-700 hover:bg-emerald-100 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => closeStockEdit(med._id)}
                              className="px-2 py-0.5 rounded-md text-xs font-medium bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 transition-colors"
                            >
                              Cancel
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  )
                })
              )}
            </div>

            {/* Add New Medication */}
            <button onClick={() => window.location.href = '/addMedication'} className="w-full bg-white rounded-2xl p-6 border-2 border-dashed border-slate-300 hover:border-teal-500 hover:bg-teal-50/40 transition-colors flex items-center justify-center space-x-3 group">
              <Plus className="w-6 h-6 text-slate-400 group-hover:text-teal-600 transition-colors" />
              <span className="font-medium text-slate-600 group-hover:text-teal-700 transition-colors">Add New Medication</span>
            </button>
          </div>

          {/* Right Sidebar */}
          <div className="space-y-6 w-full">

            {/* AI Assistant */}
            <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm">
              <div className="flex items-center space-x-3 mb-6">
                <div className="w-10 h-10 bg-teal-50 rounded-xl flex items-center justify-center">
                  <Brain className="w-6 h-6 text-teal-600" />
                </div>
                <div>
                  <h3 className="font-semibold text-slate-900">AI Health Assistant</h3>
                  <p className="text-xs text-slate-500">24/7 support</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {aiAgents.map((agent, idx) => (
                  <button
                    key={idx}
                    onClick={() => window.location.href = '/agents'}
                    className="bg-slate-50 hover:bg-white rounded-xl p-4 border border-slate-200 hover:border-teal-300 hover:shadow-sm transition-all group text-left"
                  >
                    <div className={`w-10 h-10 ${agent.color} rounded-lg flex items-center justify-center mb-3 group-hover:scale-110 transition-transform`}>
                      <agent.icon className="w-5 h-5" />
                    </div>
                    <h4 className="text-sm font-medium text-slate-900 mb-1">{agent.title}</h4>
                    <p className="text-xs text-slate-500">{agent.desc}</p>
                  </button>
                ))}
              </div>

              <button onClick={() => window.location.href = '/agents'} className="w-full mt-4 bg-teal-600 hover:bg-teal-700 text-white font-medium py-3 rounded-xl transition-colors shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/40 flex items-center justify-center space-x-2 group">
                <span>Start Conversation</span>
                <ChevronRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
              </button>
            </div>

            {/* Quick Actions */}
            <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm">
              <h3 className="font-semibold text-slate-900 mb-4">Quick Actions</h3>
              <div className="space-y-3">
                <button onClick={() => window.location.href = '/reports'} className="w-full flex items-center justify-between px-4 py-3 bg-slate-50 border border-slate-200 hover:bg-white hover:border-teal-300 rounded-xl transition-colors group">
                  <div className="flex items-center space-x-3">
                    <FileText className="w-5 h-5 text-sky-600" />
                    <span className="text-sm font-medium text-slate-700">Generate Report</span>
                  </div>
                  <ChevronRight className="w-5 h-5 text-slate-400 group-hover:text-teal-600 transition-colors" />
                </button>
                <button onClick={() => window.location.href = '/reportChat'} className="w-full flex items-center justify-between px-4 py-3 bg-slate-50 border border-slate-200 hover:bg-white hover:border-teal-300 rounded-xl transition-colors group">
                  <div className="flex items-center space-x-3">
                    <FileText className="w-5 h-5 text-rose-600" />
                    <span className="text-sm font-medium text-slate-700">Chat With Report</span>
                  </div>
                  <ChevronRight className="w-5 h-5 text-slate-400 group-hover:text-teal-600 transition-colors" />
                </button>
                <button onClick={() => window.location.href = '/report-analysis'} className="w-full flex items-center justify-between px-4 py-3 bg-slate-50 border border-slate-200 hover:bg-white hover:border-teal-300 rounded-xl transition-colors group">
                  <div className="flex items-center space-x-3">
                    <FileText className="w-5 h-5 text-emerald-600" />
                    <span className="text-sm font-medium text-slate-700">Analyse Health Report</span>
                  </div>
                  <ChevronRight className="w-5 h-5 text-slate-400 group-hover:text-teal-600 transition-colors" />
                </button>
                <button onClick={() => window.location.href = '/calendar-sync'} className="w-full flex items-center justify-between px-4 py-3 bg-slate-50 border border-slate-200 hover:bg-white hover:border-teal-300 rounded-xl transition-colors group">
                  <div className="flex items-center space-x-3">
                    <Calendar className="w-5 h-5 text-amber-600" />
                    <span className="text-sm font-medium text-slate-700">Sync Calendar</span>
                  </div>
                  <ChevronRight className="w-5 h-5 text-slate-400 group-hover:text-teal-600 transition-colors" />
                </button>
              </div>
            </div>

            {/* Motivation Card */}
            <div className="bg-teal-50 rounded-2xl p-6 border border-teal-200">
              <Sparkles className="w-8 h-8 text-teal-600 mb-3" />
              <h3 className="font-semibold text-lg text-teal-900 mb-2">Keep Going!</h3>
              <p className="text-sm text-teal-800">You're on a {streak}-day streak. Stay consistent and reach your health goals! 🎯</p>
            </div>
          </div>
        </div>
      </div>

      {
        syncToast && (
          <div className={`fixed bottom-6 right-6 max-w-sm rounded-2xl p-4 bg-white border border-l-4 shadow-lg animate-slideIn z-40 ${syncToast.type === 'success'
            ? 'border-slate-200 border-l-emerald-500 text-slate-800'
            : syncToast.type === 'error'
              ? 'border-slate-200 border-l-red-500 text-slate-800'
              : 'border-slate-200 border-l-sky-500 text-slate-800'
            }`}>
            <div className="flex items-start space-x-3">
              <div className="flex-shrink-0 mt-0.5">
                {syncToast.type === 'loading' && (
                  <Loader size="sm" color="blue" />
                )}
                {syncToast.type === 'success' && (
                  <CheckCircle className="w-5 h-5 text-emerald-600" />
                )}
                {syncToast.type === 'error' && (
                  <AlertCircle className="w-5 h-5 text-red-600" />
                )}
              </div>
              <div className="flex-1">
                <p className="font-medium">{syncToast.message}</p>
                {syncToast.details && (
                  <p className="text-sm text-slate-500 mt-1">{syncToast.details}</p>
                )}
              </div>
              {syncToast.type !== 'loading' && (
                <button
                  onClick={() => setSyncToast(null)}
                  className="flex-shrink-0 opacity-75 hover:opacity-100 transition"
                >
                  ✕
                </button>
              )}
            </div>
          </div>
        )
      }
    </div>
  );
}

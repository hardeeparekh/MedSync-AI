import { API_BASE_URL } from "../config.js";
import React, { createContext, useContext, useState, useCallback } from 'react';
import axios from 'axios';

const CalendarSyncContext = createContext();

export const useCalendarSync = () => useContext(CalendarSyncContext);

export const CalendarSyncProvider = ({ children }) => {
  const [syncStatus, setSyncStatus] = useState({
    isLinked: false,
    syncEnabled: false,
    lastSync: null,
    isSyncing: false
  });

  const [localuser] = useState(() => {
    try {
      const stored = localStorage.getItem("user"); 
      if (!stored || stored === "undefined") return null;
      return JSON.parse(stored);
    } catch (e) {
      console.error("Error parsing localStorage user:", e);
      return null;
    }
  });

  // Check calendar sync status
  const checkSyncStatus = useCallback(async () => {
    const token = localStorage.getItem("token");
    if (!token) return;
    
    try {
      const response = await axios.post(`${API_BASE_URL}/api/calendar/status`, {}, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (response.data && response.data.success) {
        setSyncStatus(prev => ({
          ...prev,
          isLinked: response.data.isLinked,
          syncEnabled: response.data.syncEnabled,
          lastSync: response.data.lastSync
        }));
        return response.data;
      }
    } catch (error) {
      console.error('Error checking sync status:', error);
      setSyncStatus(prev => ({
        ...prev,
        isLinked: false,
        syncEnabled: false
      }));
    }
  }, []);

  // Sync medications to Google Calendar
  const syncToCalendar = useCallback(async () => {
    const token = localStorage.getItem("token");
    if (!token) {
      const err = new Error("User not logged in");
      console.error("[Sync Context] Sync failed: User not logged in");
      throw err;
    }
    
    setSyncStatus(prev => ({ ...prev, isSyncing: true }));
    
    try {
      const response = await axios.post(`${API_BASE_URL}/api/calendar/sync`, {}, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (response.data && response.data.success) {
        setSyncStatus(prev => ({
          ...prev,
          isSyncing: false,
          syncEnabled: true,
          lastSync: new Date().toISOString()
        }));
        
        return {
          success: true,
          message: response.data.message,
          syncedMedications: response.data.syncedMedications,
          syncedEvents: response.data.syncedEvents,
          details: response.data.syncDetails
        };
      } else {
        const errorMsg = response.data?.message || 'Sync failed for unknown reason';
        throw new Error(errorMsg);
      }
    } catch (error) {
      setSyncStatus(prev => ({ ...prev, isSyncing: false }));
      const errorMessage = error.response?.data?.message || error.message || 'Failed to sync calendar';
      throw new Error(errorMessage);
    }
  }, []);

  // Connect to Google Calendar (redirect to OAuth)
  const connectCalendar = useCallback(async () => {
    const token = localStorage.getItem("token");
    if (!token) {
      alert("Please log in first");
      return;
    }

    // The server builds the Google address for the signed-in user (from the
    // login token), then the browser goes there.
    try {
      const response = await axios.post(`${API_BASE_URL}/api/oauth/login-url`, {}, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (response.data?.url) {
        window.location.href = response.data.url;
        return;
      }
      alert("Could not start linking Google Calendar. Please try again.");
    } catch (error) {
      console.error('Error starting the Google Calendar link:', error);
      alert(error.response?.data?.message || "Could not start linking Google Calendar. Please try again.");
    }
  }, []);

  const value = {
    syncStatus,
    checkSyncStatus,
    syncToCalendar,
    connectCalendar,
    setSyncStatus
  };

  return (
    <CalendarSyncContext.Provider value={value}>
      {children}
    </CalendarSyncContext.Provider>
  );
};
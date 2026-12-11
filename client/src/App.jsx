import React from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import { useSocket } from "./context/socketContext.jsx";
import { LanguageProvider } from "./context/languageContext.jsx";
import { CalendarSyncProvider } from "./context/calendarSyncContext.jsx";

// Pages
// File names must match exactly: Linux (CI and most hosts) is case-sensitive.
import LandingPage from "./pages/landingPage.jsx";
import Login from "./pages/Login.jsx";
import Signup from "./pages/Signup.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import HealthProfile from "./pages/HealthProfile.jsx";
import MedicationEntryForm from "./pages/addMedication.jsx";
import MultiAgentChat from "./pages/agents.jsx";
import NotificationsPage from "./pages/notifications.jsx";
import OAuthCallback from "./pages/OAuthCallback.jsx";
import Analytics from "./pages/Analytics.jsx";
import Reports from "./pages/Reports.jsx";
import ReportChat from "./pages/ReportChat.jsx";
import ReportAnalysis from "./pages/ReportAnalysis.jsx";
import Settings from "./pages/Settings.jsx";
import ConnectCalendar from "./pages/ConnectCalendar.jsx";
import Medications from "./pages/Medications.jsx";
import DoseCalendar from "./pages/DoseCalendar.jsx";
import CaregiverConfirm from "./pages/CaregiverConfirm.jsx";

// Components
import NotificationContainer from "./components/NotificationToast.jsx";
import ProtectedRoute from "./components/ProtectedRoute.jsx";
//import OfflineBanner from "./components/OfflineBanner.jsx";

function App() {
  const { notifications, removeNotification } = useSocket();

  return (
    <LanguageProvider>
      <CalendarSyncProvider>

        {/* Global offline indicator */}
        {/*<OfflineBanner />*/}

        <Routes>
          <Route path="/" element={<Navigate to="/landing" />} />
          <Route path="/landing" element={<LandingPage />} />
          <Route path="/agents" element={<ProtectedRoute><MultiAgentChat /></ProtectedRoute>} />
          <Route path="/signup" element={<Signup />} />
          <Route path="/login" element={<Login />} />
          <Route path="/notifications" element={<ProtectedRoute><NotificationsPage /></ProtectedRoute>} />
          <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
          <Route path="/health" element={<ProtectedRoute><HealthProfile /></ProtectedRoute>} />
          <Route path="/addMedication" element={<ProtectedRoute><MedicationEntryForm /></ProtectedRoute>} />
          <Route path="/oauth2callback" element={<OAuthCallback />} />
          <Route path="/analytics" element={<ProtectedRoute><Analytics /></ProtectedRoute>} />
          <Route path="/reports" element={<ProtectedRoute><Reports /></ProtectedRoute>} />
          <Route path="/reportChat" element={<ProtectedRoute><ReportChat /></ProtectedRoute>} />
          <Route path="/report-analysis" element={<ProtectedRoute><ReportAnalysis /></ProtectedRoute>} />
          <Route path="/settings" element={<ProtectedRoute><Settings /></ProtectedRoute>} />
          <Route path="/calendar-sync" element={<ProtectedRoute><ConnectCalendar /></ProtectedRoute>} />
          <Route path="/medications" element={<ProtectedRoute><Medications /></ProtectedRoute>} />
          <Route path="/caregiver-confirm" element={<CaregiverConfirm />} />
          <Route path="/dose-calendar" element={<ProtectedRoute><DoseCalendar /></ProtectedRoute>} />
        </Routes>

        {/* Global notification toasts */}
        <NotificationContainer
          notifications={notifications}
          onRemoveNotification={removeNotification}
        />

      </CalendarSyncProvider>
    </LanguageProvider>
  );
}

export default App;
import React from "react";
import { useCalendarSync } from "../context/calendarSyncContext.jsx";

// Starts linking Google Calendar for the signed-in user.
const ConnectCalendar = () => {
  const { connectCalendar } = useCalendarSync();

  return (
    <button
      onClick={connectCalendar}
      className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white font-medium rounded-xl shadow-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/40"
    >
      Connect Google Calendar
    </button>
  );
};

export default ConnectCalendar;

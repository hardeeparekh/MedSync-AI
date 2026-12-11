import React from "react";
import { useCalendarSync } from "../context/calendarSyncContext.jsx";

// Starts linking Google Calendar for the signed-in user.
const ConnectCalendar = () => {
  const { connectCalendar } = useCalendarSync();

  return (
    <button
      onClick={connectCalendar}
      className="px-4 py-2 bg-blue-600 text-white rounded"
    >
      Connect Google Calendar
    </button>
  );
};

export default ConnectCalendar;

import React, { createContext, useContext, useState, useCallback } from "react";
import { getStoredUser } from "../services/session.js";
import { apiClient } from "../services/api/client";

const MedicineContext = createContext();

export const useMedicine = () => useContext(MedicineContext);

// Days between caregiver summary emails when the user does not choose a number.
export const DEFAULT_CAREGIVER_REPORT_DAYS = 7;

export const MedicineProvider = ({ children }) => {
  /**
   * IMPORTANT SECURITY NOTE:
   * - We do NOT trust localStorage for identity
   * - localuser is used ONLY for UI convenience (is someone signed in?)
   * - The backend derives the user from the login token on every request
   */

  const [medication, setMedication] = useState({
    pillName: "",
    pillDescription: "",
    dosageDays: [],
    dosageTimes: [],
    dosageAmount: "",
    frequency: "",
    startDate: new Date().toISOString().split("T")[0],
    endDate: "",
    caregiverReportDays: DEFAULT_CAREGIVER_REPORT_DAYS,
    // Doses in stock. Empty means stock is not tracked for this medicine.
    stockCount: "",
  });

  /**
   * ADD MEDICATION
   * - No userId sent: the backend takes the user from the login token
   * - `overrideInteractionWarning: true` saves the medicine after the user
   *   has read the drug interaction warning
   *
   * Resolves to { ok, status, data, offline }:
   *   offline: true  -> saved on this device, sent when the connection returns
   *   status: 409    -> data holds the drug interaction details
   */
  const addMedication = useCallback(async (options = {}) => {
    if (!getStoredUser()) return null;

    const res = await apiClient({
      url: "/api/medicine/add",
      method: "POST",
      body: {
        medication: {
          ...medication,
          overrideInteractionWarning: options.overrideInteractionWarning === true,
        },
      },
      actionType: "ADD_MEDICATION",
    });

    if (res?.offline) {
      return { ok: true, offline: true, status: 0, data: null };
    }

    let data = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }
    return { ok: res.ok, offline: false, status: res.status, data };
  }, [medication]);

  /**
   * FETCH TODAY'S MEDICATION
   */
  const todayMedication = useCallback(async () => {
    if (!getStoredUser()) return [];

    return apiClient({
      url: "/api/medicine/today",
      method: "POST",
      body: {},
      actionType: "FETCH_TODAY_MEDICATION",
      queueWhenOffline: false,
    });
  }, []);

  /**
   * LOG A DOSE (OFFLINE SAFE)
   * status: "taken" | "skipped" | "delayed" | "missed"
   * dosageTimeIndex: which dose of the medicine. Leave it out to log every
   * dose of the medicine at once.
   */
  const medicineStatus = useCallback(
    async (medId, status = "taken", dosageTimeIndex) => {
      if (!getStoredUser()) return;

      return apiClient({
        url: "/api/medicine/status",
        method: "POST",
        body: {
          medId,
          status,
          ...(Number.isInteger(dosageTimeIndex) ? { dosageTimeIndex } : {}),
          // When the button was pressed. A dose logged offline is sent later
          // and must still count for the day it was logged.
          loggedAt: new Date().toISOString(),
        },
        actionType: "UPDATE_MEDICATION_STATUS",
      });
    },
    []
  );

  /**
   * SET THE DOSES LEFT (for example after a refill)
   * stockCount: a whole number, or "" to stop tracking stock.
   * Resolves to { ok, offline, data }. It is not saved for later when offline.
   */
  const updateStock = useCallback(
    async (medId, stockCount) => {
      if (!getStoredUser()) return null;

      const res = await apiClient({
        url: "/api/medicine/stock",
        method: "POST",
        body: { medId, stockCount },
        actionType: "UPDATE_MEDICATION_STOCK",
        queueWhenOffline: false,
      });

      if (res?.offline) return { ok: false, offline: true, data: null };

      let data = null;
      try {
        data = await res.json();
      } catch {
        data = null;
      }
      return { ok: res.ok, offline: false, data };
    },
    []
  );

  /**
   * FETCH STREAK DAYS
   */
  const getStreakDays = useCallback(async () => {
    if (!getStoredUser()) return 0;

    const res = await apiClient({
      url: "/api/streak",
      method: "POST",
      body: {},
      actionType: "FETCH_STREAK",
      queueWhenOffline: false,
    });

    if (res && typeof res.json === "function") {
      if (!res.ok) return 0;
      const data = await res.json();
      return data?.streakDays ?? 0;
    }
    return res?.streakDays ?? 0;
  }, []);

  /**
   * FETCH ADHERENCE FOR THE LAST N DAYS
   * Resolves to { averageAdherence, totalDoses, takenDoses, ... } or null.
   */
  const getAdherenceStats = useCallback(async (days = 30) => {
    if (!getStoredUser()) return null;

    const res = await apiClient({
      url: "/api/medicine/stats",
      method: "POST",
      body: { days },
      actionType: "FETCH_ADHERENCE_STATS",
      queueWhenOffline: false,
    });

    if (res && typeof res.json === "function" && res.ok) {
      const data = await res.json();
      return data?.stats ?? null;
    }
    return null;
  }, []);

  /**
   * One request that is not kept for later when offline.
   * Resolves to { ok, offline, status, data }, or null when nobody is signed in.
   */
  const request = useCallback(
    async (method, url, body, actionType) => {
      if (!getStoredUser()) return null;

      const res = await apiClient({ url, method, body, actionType, queueWhenOffline: false });
      if (res?.offline) return { ok: false, offline: true, status: 0, data: null };

      let data = null;
      try {
        data = await res.json();
      } catch {
        data = null;
      }
      return { ok: res.ok, offline: false, status: res.status, data };
    },
    []
  );

  /** EVERY MEDICINE OF THE USER, the ones not scheduled today included. */
  const listMedicines = useCallback(
    () => request("GET", "/api/medicine/list", undefined, "LIST_MEDICATIONS"),
    [request]
  );

  /** ONE MEDICINE, for the edit form. */
  const getMedicine = useCallback(
    (medId) => request("GET", `/api/medicine/${encodeURIComponent(medId)}`, undefined, "FETCH_MEDICATION"),
    [request]
  );

  /**
   * EDIT A MEDICINE
   * status 409 -> data holds the drug interaction details (the name changed).
   */
  const updateMedication = useCallback(
    (medId, details, options = {}) =>
      request(
        "PUT",
        `/api/medicine/${encodeURIComponent(medId)}`,
        {
          medication: {
            ...details,
            overrideInteractionWarning: options.overrideInteractionWarning === true,
          },
        },
        "UPDATE_MEDICATION"
      ),
    [request]
  );

  /** DELETE A MEDICINE with its dose history and reminders. */
  const deleteMedication = useCallback(
    (medId) => request("DELETE", `/api/medicine/${encodeURIComponent(medId)}`, {}, "DELETE_MEDICATION"),
    [request]
  );

  /**
   * DOSE HISTORY DAY BY DAY
   * from, to: "YYYY-MM-DD". medId: optional, only that medicine.
   */
  const getDoseCalendar = useCallback(
    (from, to, medId) => {
      const query = new URLSearchParams({ from, to });
      if (medId) query.set("medId", medId);
      return request("GET", `/api/medicine/calendar?${query.toString()}`, undefined, "FETCH_DOSE_CALENDAR");
    },
    [request]
  );

  /**
   * SNOOZE A REMINDER
   * doseTime: the dose, "HH:mm". minutes: 5, 10, 15, 30 or 60.
   */
  const snoozeDose = useCallback(
    (medId, doseTime, minutes = 10) =>
      request("POST", "/api/notification/snooze", { medId, doseTime, minutes }, "SNOOZE_REMINDER"),
    [request]
  );

  return (
    <MedicineContext.Provider
      value={{
        medication,
        setMedication,
        addMedication,
        todayMedication,
        medicineStatus,
        updateStock,
        getStreakDays,
        getAdherenceStats,
        listMedicines,
        getMedicine,
        updateMedication,
        deleteMedication,
        getDoseCalendar,
        snoozeDose,
      }}
    >
      {children}
    </MedicineContext.Provider>
  );
};

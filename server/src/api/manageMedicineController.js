import mongoose from "mongoose";
import Medication from "../models/medicineModel.js";
import Notification from "../models/todayNotifications.js";
import startNotificationScheduler from "../services/reminderScheduler.js";
import translationService from "../services/translationService.js";
import { checkDrugInteractions } from "../utils/drugInteractionChecker.js";
import { removeMedicineFromGoogleCalendar, updateMedicineInGoogleCalendar } from "../utils/googleCalendar.js";
import { parseMedicineInput, scheduleChanged } from "../utils/medicineValidation.js";
import { calendarDay, dayKey, findUnloggedPastDoses, normalizeReportDays, startOfDay } from "../services/adherenceService.js";
import { forecastStock, parseStockCount, stockSummary } from "../services/stockService.js";

/**
 * List, read, edit and delete the signed-in user's medicines.
 *
 * In every handler the user comes from the login token (authMiddleware), and
 * a medicine is always looked up together with that user's id. A medicine
 * that belongs to someone else is answered with "not found".
 */

const sameName = (a, b) => String(a || "").trim().toLowerCase() === String(b || "").trim().toLowerCase();

/** The medicine as sent to the browser: no dose log, plus the stock fields. */
function toListItem(med, now) {
  const plain = typeof med.toObject === "function" ? med.toObject() : { ...med };
  delete plain.adherenceHistory;

  const end = plain.endDate ? calendarDay(plain.endDate) : null;
  return {
    ...plain,
    ...stockSummary(med, now),
    // False once the end date has passed
    active: !(end && end < startOfDay(now)),
  };
}

function findOwned(medId, userId) {
  if (!medId || !mongoose.isValidObjectId(medId)) return null;
  return Medication.findOne({ _id: medId, userId });
}

/** Restarts today's reminders for the user. A failure here must not fail the request. */
function rescheduleReminders(userId) {
  Promise.resolve()
    .then(() => startNotificationScheduler({ user: { id: userId } }))
    .catch((err) => console.error("Could not reschedule reminders:", err.message));
}

/**
 * GET /api/medicine/list
 * Every medicine of the user, the ones not scheduled today included.
 */
export const listMedicines = async (req, res) => {
  try {
    const userId = String(req.user.id);
    const now = new Date();

    const medicines = await Medication.find({ userId });
    const items = medicines
      .map((med) => toListItem(med, now))
      .sort((a, b) => String(a.pillName || "").localeCompare(String(b.pillName || "")));

    return res.json({ success: true, data: items });
  } catch (err) {
    console.error("Error listing medicines:", err.message);
    return res.status(500).json({ success: false, message: "Server error while loading medicines" });
  }
};

/**
 * GET /api/medicine/:id
 * One medicine, for the edit form.
 */
export const getMedicine = async (req, res) => {
  try {
    const userId = String(req.user.id);
    const medicine = await findOwned(req.params.id, userId);
    if (!medicine) {
      return res.status(404).json({ success: false, message: "Medicine not found" });
    }
    return res.json({ success: true, data: toListItem(medicine, new Date()) });
  } catch (err) {
    console.error("Error loading medicine:", err.message);
    return res.status(500).json({ success: false, message: "Server error while loading the medicine" });
  }
};

/**
 * PUT /api/medicine/:id
 * Edits a medicine.
 *
 * body: { medication: { pillName, pillDescription, dosageAmount, frequency,
 *         dosageDays, dosageTimes, startDate, endDate,
 *         caregiverReportDays?, stockCount?, overrideInteractionWarning? } }
 *
 * The dose log is kept. When the days or times change, doses of the old
 * schedule that nobody logged on finished days are first recorded as missed,
 * and the new schedule counts from now on.
 *
 * A new pill name is checked against the user's other medicines, the same
 * way as when a medicine is added (409 with the interaction details).
 */
export const updateMedication = async (req, res) => {
  try {
    const userId = String(req.user.id);
    const { medication } = req.body || {};

    const parsed = parseMedicineInput(medication);
    if (!parsed.ok) {
      return res.status(400).json({ success: false, message: parsed.message });
    }
    const input = parsed.value;

    // Stock: left as it is when the field is not sent
    const stockSent = Object.prototype.hasOwnProperty.call(medication, "stockCount");
    const parsedStock = stockSent ? parseStockCount(medication.stockCount) : null;
    if (parsedStock && !parsedStock.ok) {
      return res.status(400).json({ success: false, message: parsedStock.message });
    }

    const medicine = await findOwned(req.params.id, userId);
    if (!medicine) {
      return res.status(404).json({ success: false, message: "Medicine not found" });
    }

    // ─── Drug interaction check, only when the name changes ─────────────────
    const nameChanged = !sameName(medicine.pillName, input.pillName);
    if (nameChanged && medication.overrideInteractionWarning !== true) {
      const others = await Medication.find({ userId }).select("pillName");
      const otherNames = others
        .filter((other) => String(other._id) !== String(medicine._id))
        .map((other) => other.pillName);

      if (otherNames.length > 0) {
        const result = await checkDrugInteractions(input.pillName, otherNames);
        if (!result.safe) {
          const hasMajor = result.highestSeverity === "major";
          return res.status(409).json({
            success: false,
            interactionDetected: true,
            blocked: hasMajor,
            highestSeverity: result.highestSeverity,
            interactions: result.interactions,
            message: hasMajor
              ? "Major drug interaction detected. Please consult your doctor before changing this medication."
              : "Drug interaction detected. Please review and confirm to proceed.",
          });
        }
      }
    }

    const now = new Date();

    // ─── Schedule change: close the old schedule first ──────────────────────
    const changed = scheduleChanged(medicine, input);
    if (changed) {
      for (const dose of findUnloggedPastDoses(medicine, now)) {
        medicine.adherenceHistory.push({ date: dose.at, time: dose.time, status: "missed", takenAt: null });
      }
      medicine.scheduleChangedAt = now;
    }

    // Doses that keep their time keep their reminder state
    const oldDoses = new Map((medicine.dosageTimes || []).map((dose) => [dose.time, dose]));
    medicine.dosageTimes = input.dosageTimes.map((dose) => {
      const old = oldDoses.get(dose.time);
      return {
        ...dose,
        lastReminderSentAt: old?.lastReminderSentAt ?? null,
        snoozedUntil: old?.snoozedUntil ?? null,
      };
    });
    medicine.dosageDays = input.dosageDays;

    // ─── Description and its Hindi translation ──────────────────────────────
    const descriptionChanged = (medicine.pillDescription || "") !== input.pillDescription;
    if (descriptionChanged) {
      let hindi = input.pillDescription;
      if (input.pillDescription) {
        try {
          const translations = await translationService.translateBatch([input.pillDescription], ["hi"], "medication");
          hindi = translations[0] || input.pillDescription;
        } catch (translationError) {
          console.error("Translation failed, storing the original only:", translationError.message);
        }
      }
      medicine.pillDescription = input.pillDescription;
      medicine.originalInstructions = input.pillDescription;
      medicine.translatedInstructions = input.pillDescription ? { hi: hindi } : {};
    }

    medicine.pillName = input.pillName;
    medicine.dosageAmount = input.dosageAmount;
    medicine.frequency = input.frequency;
    medicine.startDate = input.startDate;
    medicine.endDate = input.endDate;

    if (medication.caregiverReportDays !== undefined) {
      medicine.caregiverReportDays = normalizeReportDays(medication.caregiverReportDays);
    }

    if (parsedStock) {
      medicine.stockCount = parsedStock.stockCount;
    }
    // The user has just seen the stock, so no reminder is sent for it now.
    // A count that is not low clears the flag, and the next shortage is reported.
    if (parsedStock || changed) {
      medicine.refillReminderSent = forecastStock(medicine, now).lowStock;
    }

    await medicine.save();

    if (changed) {
      await removePendingNotifications(userId, medicine._id, now);
    }
    rescheduleReminders(userId);

    // Google Calendar: replace this medicine's events with the new schedule.
    // A failure here must not undo the edit that was just saved.
    let calendarSync = { connected: false };
    try {
      calendarSync = await updateMedicineInGoogleCalendar(userId, medicine);
    } catch (calendarError) {
      console.warn("[Edit Medicine] Google Calendar was not updated:", calendarError.message);
      calendarSync = { connected: true, error: "Google Calendar was not updated" };
    }

    return res.json({
      success: true,
      message: "Medication updated",
      data: toListItem(medicine, now),
      calendarSync,
    });
  } catch (err) {
    console.error("Error updating medication:", err.message);
    return res.status(500).json({ success: false, message: "Server error while updating the medication" });
  }
};

/**
 * DELETE /api/medicine/:id
 * Removes a medicine with its dose log and its reminders.
 */
export const deleteMedication = async (req, res) => {
  try {
    const userId = String(req.user.id);
    const medicine = await findOwned(req.params.id, userId);
    if (!medicine) {
      return res.status(404).json({ success: false, message: "Medicine not found" });
    }

    await Medication.deleteOne({ _id: medicine._id, userId });

    await removePendingNotifications(userId, medicine._id, new Date());
    rescheduleReminders(userId);

    // Google Calendar: remove this medicine's events. The medicine is
    // already deleted, so a failure here is only reported.
    let calendarSync = { connected: false };
    try {
      calendarSync = await removeMedicineFromGoogleCalendar(userId, medicine._id);
    } catch (calendarError) {
      console.warn("[Delete Medicine] Google Calendar events were not removed:", calendarError.message);
      calendarSync = { connected: true, error: "Google Calendar events were not removed" };
    }

    return res.json({ success: true, message: "Medication deleted", id: String(medicine._id), calendarSync });
  } catch (err) {
    console.error("Error deleting medication:", err.message);
    return res.status(500).json({ success: false, message: "Server error while deleting the medication" });
  }
};

/**
 * Takes the reminders that have not been sent yet out of today's list.
 * Reminders that already went out stay as a record.
 */
async function removePendingNotifications(userId, medicineId, now) {
  try {
    await Notification.updateOne(
      { userId, date: dayKey(now) },
      { $pull: { notifications: { medicineId, time: { $gt: now } } } }
    );
  } catch (err) {
    console.error("Could not clear pending reminders:", err.message);
  }
}

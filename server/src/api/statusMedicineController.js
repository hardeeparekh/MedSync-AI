import mongoose from "mongoose";
import Medication from "../models/medicineModel.js";
import { LOG_STATUSES, dayKey, resolveLoggedAt } from "../services/adherenceService.js";
import { nextRefillReminder, stockAfterStatusChange, stockSummary } from "../services/stockService.js";
import { sendRefillNotice } from "../services/refillNotifier.js";

/**
 * POST /api/medicine/status
 * Logs a dose as taken, delayed, skipped or missed.
 *
 * body: {
 *   medId,
 *   status,            // "taken" | "delayed" | "skipped" | "missed"
 *   dosageTimeIndex?,  // which dose of the medicine; all of its doses when omitted
 *   loggedAt?          // when the user pressed the button (for actions sent later)
 * }
 *
 * The log keeps one entry per dose per day, so logging the same dose again
 * updates its entry instead of adding a second one.
 *
 * When the medicine has a stock count, a dose marked taken uses one, and a
 * refill reminder is sent when the stock will run out within 5 days.
 * The user comes from the login token (authMiddleware).
 */
export const medicineStatus = async (req, res) => {
  try {
    const { medId, dosageTimeIndex, status, loggedAt } = req.body || {};
    const userId = String(req.user.id);

    if (!LOG_STATUSES.includes(status)) {
      return res.status(400).json({ success: false, message: "Invalid status" });
    }
    if (!medId || !mongoose.isValidObjectId(medId)) {
      return res.status(400).json({ success: false, message: "Missing or invalid medication" });
    }

    // Only the owner's medicine can be found.
    const medicine = await Medication.findOne({ _id: medId, userId });
    if (!medicine) {
      return res.status(404).json({ success: false, message: "Medicine not found" });
    }

    const hasIndex = dosageTimeIndex !== undefined && dosageTimeIndex !== null;
    if (
      hasIndex &&
      (!Number.isInteger(dosageTimeIndex) ||
        dosageTimeIndex < 0 ||
        dosageTimeIndex >= medicine.dosageTimes.length)
    ) {
      return res.status(400).json({ success: false, message: "Invalid dose" });
    }

    const now = new Date();
    const when = resolveLoggedAt(loggedAt, now);
    const logDay = dayKey(when);
    const isToday = logDay === dayKey(now);
    const takenAt = status === "taken" || status === "delayed" ? when : null;

    const doses = hasIndex ? [medicine.dosageTimes[dosageTimeIndex]] : medicine.dosageTimes;

    const stockBefore = Number.isInteger(medicine.stockCount) ? medicine.stockCount : null;
    let stock = stockBefore;

    for (const dose of doses) {
      if (isToday) {
        dose.status = status;
        dose.takenAt = takenAt;
        // The dose is logged, so a snoozed reminder for it is no longer needed.
        dose.snoozedUntil = null;
      }

      // Newest entry for this dose on this day, if there is one.
      let existing = null;
      for (let i = medicine.adherenceHistory.length - 1; i >= 0; i--) {
        const entry = medicine.adherenceHistory[i];
        if (entry.time === dose.time && dayKey(entry.date) === logDay) {
          existing = entry;
          break;
        }
      }

      // Logging a dose that was already taken does not use a second one.
      stock = stockAfterStatusChange(stock, existing ? existing.status : null, status);

      if (existing) {
        existing.status = status;
        existing.takenAt = takenAt;
        existing.date = when;
      } else {
        medicine.adherenceHistory.push({ date: when, time: dose.time, status, takenAt });
      }
    }

    // Stock and the refill reminder (only for medicines with a stock count)
    let notice = null;
    if (stockBefore !== null) {
      medicine.stockCount = stock;
      const reminder = nextRefillReminder(medicine, now, { previousStock: stockBefore });
      medicine.refillReminderSent = reminder.reminderSent;
      notice = reminder.notice;
    }

    await medicine.save();

    // A failure here must not undo the dose that was just logged.
    if (notice) {
      try {
        await sendRefillNotice(userId, medicine, notice);
      } catch (noticeError) {
        console.error("Could not send the refill reminder:", noticeError.message);
      }
    }

    return res.json({
      success: true,
      message: "Medication status updated",
      status,
      ...stockSummary(medicine, now),
    });
  } catch (err) {
    console.error("Error updating medication status:", err.message);
    return res.status(500).json({ success: false, message: "Server error while updating medication status" });
  }
};

import mongoose from "mongoose";
import Medication from "../models/medicineModel.js";
import { dayKey } from "../services/adherenceService.js";
import { buildCalendar, medicineStreak, parseCalendarRange } from "../services/calendarService.js";
import { stockSummary } from "../services/stockService.js";

/**
 * GET /api/medicine/calendar?from=YYYY-MM-DD&to=YYYY-MM-DD&medId=<id>
 * The dose history day by day, for the calendar page.
 *
 *   from, to - first and last day, both included (at most 62 days)
 *   medId    - optional: only this medicine
 *
 * Answer:
 *   today     - the server's current day, "YYYY-MM-DD"
 *   medicines - [{ _id, pillName }] of every medicine, for the filter
 *   days      - { "YYYY-MM-DD": [{ medId, pillName, dosageAmount, time, status }] }
 *               status: taken | delayed | skipped | missed | unlogged | pending | upcoming
 *   totals    - how many doses of each status are in the range
 *   medicine  - only with medId: { _id, pillName, streakDays, stock fields }
 *
 * The user comes from the login token (authMiddleware).
 */
export const getDoseCalendar = async (req, res) => {
  try {
    const userId = String(req.user.id);
    const { from, to, medId } = req.query || {};

    const range = parseCalendarRange(from, to);
    if (!range.ok) {
      return res.status(400).json({ success: false, message: range.message });
    }

    const filterByMedicine = medId !== undefined && medId !== null && medId !== "";
    if (filterByMedicine && !mongoose.isValidObjectId(medId)) {
      return res.status(400).json({ success: false, message: "Invalid medication" });
    }

    // Only the signed-in user's medicines are ever read.
    const all = await Medication.find({ userId });
    const medicines = all
      .map((med) => ({ _id: String(med._id), pillName: med.pillName }))
      .sort((a, b) => String(a.pillName || "").localeCompare(String(b.pillName || "")));

    let shown = all;
    let selected = null;
    if (filterByMedicine) {
      selected = all.find((med) => String(med._id) === String(medId)) || null;
      if (!selected) {
        return res.status(404).json({ success: false, message: "Medicine not found" });
      }
      shown = [selected];
    }

    const now = new Date();
    const { days, totals } = buildCalendar(shown, range.from, range.to, now);

    return res.json({
      success: true,
      from: dayKey(range.from),
      to: dayKey(range.to),
      today: dayKey(now),
      medicines,
      days,
      totals,
      medicine: selected
        ? {
            _id: String(selected._id),
            pillName: selected.pillName,
            streakDays: medicineStreak(selected, now),
            ...stockSummary(selected, now),
          }
        : null,
    });
  } catch (err) {
    console.error("Error building the dose calendar:", err.message);
    return res.status(500).json({ success: false, message: "Server error while loading the dose history" });
  }
};

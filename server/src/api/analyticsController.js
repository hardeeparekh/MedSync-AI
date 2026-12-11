import Medication from "../models/medicineModel.js";
import { addDays, doseOutcomes, startOfDay } from "../services/adherenceService.js";

const DEFAULT_DAYS = 30;
const MAX_DAYS = 365;
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const emptyCounts = () => ({ taken: 0, missed: 0, delayed: 0, skipped: 0, pending: 0 });

/**
 * GET /api/analytics            (optional ?days=7|30|90, default 30)
 * GET /api/analytics/:userId    (kept for older links; the id must be the signed-in user's)
 *
 * Counts every scheduled dose in the period once, from the dose log:
 *   taken / delayed / skipped / missed - as logged
 *   missed also includes doses on finished days that nobody logged
 *   pending - today's doses that are not logged yet
 */
export const getUserAnalytics = async (req, res) => {
  try {
    const userId = String(req.user.id);

    // The user is the one in the login token. An id in the URL cannot select another user.
    if (req.params.userId && String(req.params.userId) !== userId) {
      return res.status(403).json({ error: "You can only view your own analytics" });
    }

    const requestedDays = Number.parseInt(req.query.days, 10);
    const periodDays = Number.isFinite(requestedDays)
      ? Math.min(MAX_DAYS, Math.max(1, requestedDays))
      : DEFAULT_DAYS;

    const today = startOfDay(new Date());
    const from = addDays(today, -(periodDays - 1));
    const todayTime = today.getTime();

    const meds = await Medication.find({ userId }).lean();

    const analytics = { ...emptyCounts(), byDay: {}, periodDays };
    WEEKDAYS.forEach((day) => {
      analytics.byDay[day] = emptyCounts();
    });

    meds.forEach((med) => {
      try {
        for (const dose of doseOutcomes(med, from, today)) {
          let status = dose.status;
          if (status === "unlogged") {
            status = dose.day.getTime() === todayTime ? "pending" : "missed";
          }

          analytics[status] += 1;

          const weekday = dose.day.toLocaleDateString("en-US", { weekday: "short" });
          if (analytics.byDay[weekday]) {
            analytics.byDay[weekday][status] += 1;
          }
        }
      } catch (err) {
        console.error("Error processing med for analytics:", med._id, err.message);
      }
    });

    res.json(analytics);
  } catch (err) {
    console.error("Failed to fetch analytics:", err.message);
    res.status(500).json({ error: "Failed to fetch analytics" });
  }
};

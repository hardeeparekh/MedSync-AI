import { DEFAULT_SNOOZE_MINUTES, snoozeDose } from "../services/reminderScheduler.js";

/**
 * POST /api/notification/snooze
 * Snoozes the reminder of one of today's doses.
 *
 * body: {
 *   medId,
 *   doseTime,   // the dose, "HH:mm"
 *   minutes?    // 5, 10, 15, 30 or 60. Default 10
 * }
 *
 * The reminder comes again after that many minutes, unless the dose is
 * logged first. The user comes from the login token (authMiddleware).
 */
export const snoozeReminder = async (req, res) => {
  try {
    const { medId, doseTime, minutes } = req.body || {};
    const userId = String(req.user.id);

    const length = minutes === undefined || minutes === null ? DEFAULT_SNOOZE_MINUTES : minutes;
    const result = await snoozeDose(userId, medId, doseTime, length);

    if (!result.ok) {
      return res.status(result.status).json({ success: false, message: result.message });
    }

    return res.json({
      success: true,
      message: `Reminder snoozed for ${length} minutes`,
      snoozedUntil: result.snoozedUntil.toISOString(),
    });
  } catch (err) {
    console.error("Error snoozing the reminder:", err.message);
    return res.status(500).json({ success: false, message: "Server error while snoozing the reminder" });
  }
};

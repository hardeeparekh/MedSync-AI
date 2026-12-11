import Notification from "../models/todayNotifications.js";
import { dayKey } from "./adherenceService.js";

/**
 * Tells a user that a medicine is running low: a pop-up in the open site
 * and an entry in today's notification list.
 *
 * @param {string} userId
 * @param {{_id: unknown, pillName: string}} medicine
 * @param {{title: string, message: string}} notice - from nextRefillReminder()
 */
export async function sendRefillNotice(userId, medicine, notice) {
  const now = new Date();

  // Pop-up for the user's open browser tabs (their own Socket.IO room)
  if (global.io) {
    global.io.to(`user-${userId}`).emit("notification", {
      title: notice.title,
      message: notice.message,
      type: "refill",
      timestamp: now.toISOString(),
      id: Date.now() + Math.random(),
    });
  }

  // Today's list, the same document the dose reminders are saved in
  // (keyed by the server's local calendar day)
  await Notification.findOneAndUpdate(
    { userId, date: dayKey(now) },
    {
      $setOnInsert: { dayName: now.toLocaleString("en-US", { weekday: "long" }) },
      $push: {
        notifications: {
          title: notice.title,
          message: notice.message,
          type: "refill",
          medicineId: medicine._id,
          medicineName: medicine.pillName,
          time: now,
        },
      },
    },
    { upsert: true, new: true }
  );
}

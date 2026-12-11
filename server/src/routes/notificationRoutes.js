import express from 'express';
import { getTodaysNotificationsHandler } from '../api/notificationController.js';
import { snoozeReminder } from '../api/snoozeController.js';
import startNotificationScheduler from '../services/reminderScheduler.js';
import authMiddleware from '../middlewares/authMiddleware.js';
import bindAuthenticatedUser from '../middlewares/bindAuthenticatedUser.js';

const router = express.Router();

// Notifications belong to the signed-in user (from the login token).
router.use(authMiddleware);

// (Re)schedules today's reminders for the signed-in user.
// startNotificationScheduler takes a user, not (req, res), so it is wrapped
// here and the request always gets an answer.
router.post('/regular-notify', async (req, res) => {
  try {
    await startNotificationScheduler({ user: { id: String(req.user.id) } });
    return res.status(200).json({ success: true, message: 'Reminders scheduled' });
  } catch (err) {
    console.error('Error scheduling reminders:', err.message);
    return res.status(500).json({ success: false, message: 'Could not schedule reminders' });
  }
});

// Returns today's saved notification messages for the user
router.post('/today', bindAuthenticatedUser, getTodaysNotificationsHandler);

// Snoozes the reminder of one of today's doses (body: { medId, doseTime, minutes })
router.post('/snooze', snoozeReminder);

export default router;

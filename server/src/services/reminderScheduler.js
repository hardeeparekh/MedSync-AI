/**
 * Dose reminders.
 *
 * For every dose there are up to three reminders: before the dose, at the
 * dose time, and after it. A dose the user snoozed gets one more at the time
 * they asked for.
 *
 * Reminders are timers in this process, built from the database:
 *   - for one user, when they sign in or change their medicines
 *   - for every user, when the server starts and when a new day begins
 * So a restart loses nothing: the timers are simply built again.
 *
 * A reminder checks the database again when it fires. It is not sent when the
 * medicine was deleted, the dose time was changed, or the dose is already
 * logged.
 */
import mongoose from "mongoose";
import Medication from "../models/medicineModel.js";
import Notification from "../models/todayNotifications.js";
import User from "../models/User.js";
import { generatePersonalizedNotification, sendNotification } from "../api/notificationController.js";
import { addDays, dayKey, doseDateTime, findLogEntry, isScheduledOn, startOfDay, weekdayName } from "./adherenceService.js";
import { sendMedicationReminderEmail } from "./emailService.js";

/** The snooze lengths a user can choose, in minutes. */
export const SNOOZE_MINUTES = [5, 10, 15, 30, 60];
export const DEFAULT_SNOOZE_MINUTES = 10;

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
const DAY_CHECK_INTERVAL_MS = 60 * 1000;

// userId -> Map(reminder key -> timer)
const userTimers = new Map();
// userId -> the scheduling pass that is running for that user
const runningPasses = new Map();

let dayCheckTimer = null;
let scheduledDay = null;

/** "15m" -> milliseconds. Anything else -> 0. */
export function parseDuration(value) {
  const match = /^(\d{1,3})([mh])$/.exec(String(value ?? ""));
  if (!match) return 0;
  const amount = Number(match[1]);
  return match[2] === "h" ? amount * 60 * 60 * 1000 : amount * 60 * 1000;
}

/**
 * The reminders of one dose on one day that are still to come today.
 * Pure function.
 *
 * @param {{time: string, remindBefore?: string, remindAfter?: string, snoozedUntil?: Date|null}} dose
 * @param {Date} day - the day the dose is due
 * @param {Date} now
 * @returns {Array<{type: "before"|"onTime"|"after"|"snooze", at: Date, doseAt: Date}>}
 */
export function remindersForDose(dose, day, now = new Date()) {
  if (!dose || !TIME_PATTERN.test(String(dose.time || ""))) return [];

  const doseAt = doseDateTime(day, dose.time);
  const candidates = [];

  const beforeMs = parseDuration(dose.remindBefore);
  if (beforeMs > 0) candidates.push({ type: "before", at: new Date(doseAt.getTime() - beforeMs) });

  candidates.push({ type: "onTime", at: doseAt });

  const afterMs = parseDuration(dose.remindAfter);
  if (afterMs > 0) candidates.push({ type: "after", at: new Date(doseAt.getTime() + afterMs) });

  // A snooze belongs to today's dose only
  const snoozedUntil = dose.snoozedUntil ? new Date(dose.snoozedUntil) : null;
  const isToday = dayKey(day) === dayKey(now);
  if (isToday && snoozedUntil && !Number.isNaN(snoozedUntil.getTime())) {
    candidates.push({ type: "snooze", at: snoozedUntil });
  }

  const today = dayKey(now);
  return candidates
    .filter((reminder) => reminder.at > now && dayKey(reminder.at) === today)
    .map((reminder) => ({ ...reminder, doseAt }));
}

function resolveUserId(user) {
  if (typeof user === "string") return user;
  const id = user?.user?.id ?? user?.user?._id ?? user?.id ?? user?._id;
  return id === undefined || id === null ? null : String(id);
}

function clearUserTimers(userId) {
  const timers = userTimers.get(userId);
  if (!timers) return;
  for (const timer of timers.values()) clearTimeout(timer);
  userTimers.delete(userId);
}

function setUserTimer(userId, key, callback, delayMs) {
  let timers = userTimers.get(userId);
  if (!timers) {
    timers = new Map();
    userTimers.set(userId, timers);
  }
  // A new timer for the same reminder replaces the old one
  if (timers.has(key)) clearTimeout(timers.get(key));

  const timer = setTimeout(() => {
    timers.delete(key);
    callback().catch((err) => console.error("Reminder failed:", err.message));
  }, Math.max(0, delayMs));
  timers.set(key, timer);
}

const reminderKey = (medId, doseAt, type) => `${medId}|${doseAt.toISOString()}|${type}`;

function snoozeText(medicine, doseTime) {
  return {
    title: "Snoozed reminder",
    message: `Time for ${medicine.pillName} (${doseTime} dose). You asked to be reminded again.`,
  };
}

/** Adds a reminder to today's notification list, once. */
async function saveToTodaysList(userId, now, entry) {
  const date = dayKey(now);
  const saved = await Notification.exists({
    userId,
    date,
    notifications: { $elemMatch: { medicineId: entry.medicineId, type: entry.type, time: entry.time } },
  });
  if (saved) return;

  await Notification.findOneAndUpdate(
    { userId, date },
    { $setOnInsert: { dayName: weekdayName(now) }, $push: { notifications: entry } },
    { upsert: true, new: true }
  );
}

/** Sends one reminder, unless it is no longer wanted. */
async function fireReminder({ userId, medId, doseTime, doseAt, type }) {
  const medicine = await Medication.findOne({ _id: medId, userId });
  if (!medicine) return; // deleted

  const dose = (medicine.dosageTimes || []).find((item) => item.time === doseTime);
  if (!dose) return; // the dose time was changed

  const now = new Date();
  const clearSnooze = type === "snooze" ? { "dosageTimes.$.snoozedUntil": null } : {};

  // Already taken, skipped or missed: nothing to remind about
  if (findLogEntry(medicine, doseAt, doseTime)) {
    if (type === "snooze") {
      await Medication.updateOne({ _id: medId, userId, "dosageTimes.time": doseTime }, { $set: clearSnooze });
    }
    return;
  }

  // While the dose is snoozed, the snooze reminder stands in for the others
  const snoozedUntil = dose.snoozedUntil ? new Date(dose.snoozedUntil) : null;
  if (type !== "snooze" && snoozedUntil && snoozedUntil > now) return;

  const text =
    type === "snooze"
      ? snoozeText(medicine, doseTime)
      : await generatePersonalizedNotification(userId, medicine, type, doseAt);

  sendNotification(text.title, text.message, userId, type, {
    medicineId: String(medicine._id),
    medicineName: medicine.pillName,
    doseTime,
  });

  try {
    const patient = await User.findById(userId).select("name email isVerified").lean();
    if (patient?.email && patient.isVerified !== false) {
      await sendMedicationReminderEmail({
        to: patient.email,
        patientName: patient.name,
        pillName: medicine.pillName,
        dosageAmount: medicine.dosageAmount,
        doseTime,
        title: text.title,
        message: text.message,
      });
    }
  } catch (err) {
    console.error("Failed to send medication reminder email:", err.message);
  }

  await Medication.updateOne(
    { _id: medId, userId, "dosageTimes.time": doseTime },
    { $set: { "dosageTimes.$.lastReminderSentAt": now, ...clearSnooze } }
  );
}

/** Sets the timer for one reminder and adds it to today's list. */
async function scheduleReminder(userId, medicine, dose, reminder, now) {
  const medId = String(medicine._id);
  // The dose time as it is now. The reminder is dropped if it changes later.
  const doseTime = dose.time;

  setUserTimer(
    userId,
    reminderKey(medId, reminder.doseAt, reminder.type),
    () => fireReminder({ userId, medId, doseTime, doseAt: reminder.doseAt, type: reminder.type }),
    reminder.at.getTime() - Date.now()
  );

  try {
    const text =
      reminder.type === "snooze"
        ? snoozeText(medicine, dose.time)
        : await generatePersonalizedNotification(userId, medicine, reminder.type, reminder.doseAt);

    await saveToTodaysList(userId, now, {
      title: text.title,
      message: text.message,
      type: reminder.type,
      medicineId: medicine._id,
      medicineName: medicine.pillName,
      doseTime: dose.time,
      time: reminder.at,
    });
  } catch (err) {
    // The timer is set. Only the entry in the list is missing.
    console.error("Could not save a reminder to today's list:", err.message);
  }
}

/** Builds today's timers for one user from the database. */
async function scheduleUser(userId) {
  try {
    clearUserTimers(userId);

    const now = new Date();
    const today = startOfDay(now);
    // Yesterday's late doses can still have an "after" reminder today, and
    // tomorrow's early doses can have a "before" reminder today.
    const days = [addDays(today, -1), today, addDays(today, 1)];

    const medicines = await Medication.find({ userId });
    let count = 0;

    for (const medicine of medicines) {
      for (const day of days) {
        if (!isScheduledOn(medicine, day)) continue;

        for (const dose of medicine.dosageTimes || []) {
          if (findLogEntry(medicine, day, dose.time)) continue; // already logged

          for (const reminder of remindersForDose(dose, day, now)) {
            await scheduleReminder(userId, medicine, dose, reminder, now);
            count += 1;
          }
        }
      }
    }

    console.log(`Reminders: ${count} scheduled for user ${userId}`);
    return count;
  } catch (err) {
    console.error("Error scheduling reminders:", err.message);
    return 0;
  }
}

/**
 * (Re)builds today's reminders for one user.
 * Accepts a user id, or the user shapes the routes pass around
 * ({ user: { id } }, { id }, { _id }).
 * Calls for the same user run one after the other.
 */
export default function startNotificationScheduler(user) {
  const userId = resolveUserId(user);
  if (!userId) {
    console.error("Reminders: no user id given to the scheduler");
    return Promise.resolve(0);
  }

  const previous = runningPasses.get(userId) || Promise.resolve();
  const pass = previous.then(() => scheduleUser(userId));
  runningPasses.set(userId, pass);
  pass.then(() => {
    if (runningPasses.get(userId) === pass) runningPasses.delete(userId);
  });
  return pass;
}

/** Builds today's reminders for every user who has a medicine. */
export async function scheduleAllUsers() {
  const userIds = await Medication.distinct("userId");
  for (const userId of userIds) {
    await startNotificationScheduler(String(userId));
  }
  return userIds.length;
}

/**
 * Builds the reminders for every user now, and again when a new day begins.
 * Call it once, after the database is connected.
 */
export function startReminderJobs() {
  if (dayCheckTimer) return;

  const run = async () => {
    const today = dayKey(new Date());
    if (scheduledDay === today) return;
    scheduledDay = today;
    try {
      const users = await scheduleAllUsers();
      console.log(`Reminders: scheduled ${today} for ${users} user(s)`);
    } catch (err) {
      scheduledDay = null; // try again at the next check
      console.error("Reminders: could not schedule the day:", err.message);
    }
  };

  run();
  dayCheckTimer = setInterval(run, DAY_CHECK_INTERVAL_MS);
  if (typeof dayCheckTimer.unref === "function") dayCheckTimer.unref();
}

/**
 * Snoozes today's dose: the reminder comes again after `minutes`.
 *
 * @returns {Promise<{ok: true, snoozedUntil: Date} | {ok: false, status: number, message: string}>}
 */
export async function snoozeDose(userId, medId, doseTime, minutes = DEFAULT_SNOOZE_MINUTES, now = new Date()) {
  const fail = (status, message) => ({ ok: false, status, message });

  if (!medId || !mongoose.isValidObjectId(medId)) return fail(400, "Missing or invalid medication");
  if (typeof doseTime !== "string" || !TIME_PATTERN.test(doseTime)) return fail(400, "Invalid dose");
  if (!SNOOZE_MINUTES.includes(minutes)) {
    return fail(400, `Snooze must be one of ${SNOOZE_MINUTES.join(", ")} minutes`);
  }

  // Only the owner's medicine can be found.
  const medicine = await Medication.findOne({ _id: medId, userId });
  if (!medicine) return fail(404, "Medicine not found");

  const dose = (medicine.dosageTimes || []).find((item) => item.time === doseTime);
  if (!dose) return fail(400, "Invalid dose");

  if (!isScheduledOn(medicine, now)) return fail(400, "This medicine has no dose today");
  if (findLogEntry(medicine, now, doseTime)) return fail(409, "This dose is already logged");

  const doseAt = doseDateTime(now, doseTime);
  const firstReminderAt = new Date(doseAt.getTime() - parseDuration(dose.remindBefore));
  if (now < firstReminderAt) return fail(400, "You can snooze a dose once its reminder has arrived");

  const snoozedUntil = new Date(now.getTime() + minutes * 60 * 1000);
  if (dayKey(snoozedUntil) !== dayKey(now)) return fail(400, "It is too late to snooze today's dose");

  dose.snoozedUntil = snoozedUntil;
  await medicine.save();

  // Snoozing again moves the reminder: the earlier one leaves today's list.
  try {
    await Notification.updateOne(
      { userId, date: dayKey(now) },
      { $pull: { notifications: { medicineId: medicine._id, type: "snooze", doseTime, time: { $gt: now } } } }
    );
  } catch (err) {
    console.error("Could not clear the earlier snooze:", err.message);
  }

  await scheduleReminder(String(userId), medicine, dose, { type: "snooze", at: snoozedUntil, doseAt }, now);

  return { ok: true, snoozedUntil };
}

/**
 * Background work for the dose log:
 *  1. marks doses nobody logged as "missed" once their day is over
 *  2. sends a refill reminder when a medicine's stock will run out within 5 days
 *  3. emails each caregiver a summary when a medicine's report interval has passed
 *
 * It runs once when the server starts and then every hour. Every step reads
 * the database and can be repeated safely, so a restart loses nothing.
 */
import Medication from "../models/medicineModel.js";
import User from "../models/User.js";
import { isEmailConfigured, sendCaregiverReportEmail } from "./emailService.js";
import { buildCaregiverReport } from "./caregiverReportTemplate.js";
import { nextRefillReminder } from "./stockService.js";
import { sendRefillNotice } from "./refillNotifier.js";
import {
  caregiverReportWindow,
  findUnloggedPastDoses,
  startOfDay,
  summarizeMedication,
} from "./adherenceService.js";

const JOB_INTERVAL_MS = 60 * 60 * 1000;

const SCHEDULE_FIELDS = "dosageDays dosageTimes startDate endDate createdAt scheduleChangedAt adherenceHistory";

let jobTimer = null;
let jobRunning = false;
let warnedEmailNotConfigured = false;

/** Adds a "missed" log entry for every dose on a finished day that has none. */
export async function markMissedDoses(now = new Date()) {
  let marked = 0;

  const cursor = Medication.find({}).select(SCHEDULE_FIELDS).lean().cursor();
  for await (const med of cursor) {
    const unlogged = findUnloggedPastDoses(med, now);
    if (unlogged.length === 0) continue;

    const entries = unlogged.map((dose) => ({
      date: dose.at,
      time: dose.time,
      status: "missed",
      takenAt: null,
    }));

    await Medication.updateOne(
      { _id: med._id },
      { $push: { adherenceHistory: { $each: entries } } }
    );
    marked += entries.length;
  }

  return marked;
}

/**
 * Sends a refill reminder for every medicine whose stock will run out within
 * 5 days and that has not been reminded about yet. Logging a dose sends the
 * same reminder straight away. This step catches the cases where only the
 * calendar moved: a new day started, or a weekly medicine came closer.
 */
export async function sendDueRefillReminders(now = new Date()) {
  let sent = 0;

  const cursor = Medication.find({ stockCount: { $ne: null } })
    .select(`userId pillName stockCount refillReminderSent ${SCHEDULE_FIELDS}`)
    .lean()
    .cursor();

  for await (const med of cursor) {
    try {
      const { notice, reminderSent } = nextRefillReminder(med, now);
      if (!notice && reminderSent === Boolean(med.refillReminderSent)) continue;

      // The reminder is recorded only after it went out, so a failed send is tried again.
      if (notice) {
        await sendRefillNotice(String(med.userId), med, notice);
        sent += 1;
      }
      await Medication.updateOne({ _id: med._id }, { $set: { refillReminderSent: reminderSent } });
    } catch (error) {
      console.error("[RefillReminder] Could not process one medicine:", error.message);
    }
  }

  return sent;
}

/**
 * Sends one email per user covering every medicine whose report is due.
 * Only users who gave a caregiver email and consent are included.
 */
export async function sendDueCaregiverReports(now = new Date()) {
  if (!isEmailConfigured()) {
    if (!warnedEmailNotConfigured) {
      console.warn("[CaregiverReport] Email is not set up (BREVO_API_KEY with MAIL_FROM_EMAIL, or SMTP_USER with SMTP_PASS). Caregiver reports are not sent.");
      warnedEmailNotConfigured = true;
    }
    return { sent: 0 };
  }

  // Only caregivers who confirmed their address from the confirmation email.
  const users = await User.find({
    "caregiver.consent": true,
    "caregiver.email": { $nin: [null, ""] },
    "caregiver.verifiedAt": { $ne: null },
  })
    .select("name caregiver")
    .lean();

  let sent = 0;

  for (const user of users) {
    try {
      const userId = String(user._id);
      const medications = await Medication.find({ userId })
        .select(`pillName dosageAmount caregiverReportDays lastCaregiverReportAt ${SCHEDULE_FIELDS}`)
        .lean();

      const due = [];
      for (const med of medications) {
        // Nothing from before the user agreed to share is reported.
        const reportWindow = caregiverReportWindow(med, now, { notBefore: user.caregiver.consentAt });
        if (reportWindow.due) due.push({ med, reportWindow });
      }
      if (due.length === 0) continue;

      const medicines = due
        .map(({ med, reportWindow }) => ({
          pillName: med.pillName,
          dosageAmount: med.dosageAmount,
          from: reportWindow.from,
          to: reportWindow.to,
          counts: summarizeMedication(med, reportWindow.from, reportWindow.to),
        }))
        .filter((medicine) => medicine.counts.expected > 0);

      if (medicines.length > 0) {
        const mail = buildCaregiverReport({
          patientName: user.name,
          caregiverName: user.caregiver.name,
          medicines,
        });
        const delivered = await sendCaregiverReportEmail({ to: user.caregiver.email, ...mail });
        // Leave the medicines due so the next run tries again.
        if (!delivered) continue;
        sent += 1;
      }

      await Medication.updateMany(
        { _id: { $in: due.map(({ med }) => med._id) }, userId },
        { $set: { lastCaregiverReportAt: startOfDay(now) } }
      );
    } catch (error) {
      console.error("[CaregiverReport] Could not process one user:", error.message);
    }
  }

  return { sent };
}

export async function runAdherenceJobs() {
  if (jobRunning) return;
  jobRunning = true;
  try {
    const now = new Date();
    const marked = await markMissedDoses(now);
    const refills = await sendDueRefillReminders(now);
    const { sent } = await sendDueCaregiverReports(now);
    if (marked > 0 || refills > 0 || sent > 0) {
      console.log(`[AdherenceJobs] Marked ${marked} missed dose(s), sent ${refills} refill reminder(s) and ${sent} caregiver report(s).`);
    }
  } catch (error) {
    console.error("[AdherenceJobs] Run failed:", error.message);
  } finally {
    jobRunning = false;
  }
}

/** Call once after the database is connected. */
export function startAdherenceJobs() {
  if (jobTimer) return;
  runAdherenceJobs();
  jobTimer = setInterval(runAdherenceJobs, JOB_INTERVAL_MS);
  if (typeof jobTimer.unref === "function") jobTimer.unref();
}

/**
 * Dose log rules.
 *
 * A medicine's `adherenceHistory` is its dose log: one entry per scheduled
 * dose per day, with status taken | delayed | skipped | missed.
 *
 * Everything here is a pure function with no database or network access.
 * Days are calendar days in the server's local time zone.
 */

export const LOG_STATUSES = ["taken", "delayed", "skipped", "missed"];

export const DEFAULT_REPORT_DAYS = 7;
export const MIN_REPORT_DAYS = 1;
export const MAX_REPORT_DAYS = 90;

// How far back the end-of-day check looks for doses nobody logged.
export const MISSED_LOOKBACK_DAYS = 7;

// How late a dose can still be logged against its own day (offline replays).
export const LATE_LOG_WINDOW_DAYS = 2;

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MS_PER_DAY = 24 * 60 * 60 * 1000;
const MAX_RANGE_DAYS = 400;

const pad = (n) => String(n).padStart(2, "0");

export function startOfDay(date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

export function addDays(date, days) {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

/** "YYYY-MM-DD" for the local calendar day of `date`. */
export function dayKey(date) {
  const d = new Date(date);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function weekdayName(date) {
  return WEEKDAYS[new Date(date).getDay()];
}

/**
 * The calendar day a stored start or end date refers to.
 * A date picked in a form ("2026-01-07") is stored as midnight UTC, so it is
 * read by its UTC date. Any other timestamp is read in local time.
 */
export function calendarDay(date) {
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return null;
  const isDateOnly =
    d.getUTCHours() === 0 &&
    d.getUTCMinutes() === 0 &&
    d.getUTCSeconds() === 0 &&
    d.getUTCMilliseconds() === 0;
  if (isDateOnly) {
    return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  }
  return startOfDay(d);
}

/** The moment a dose is due: local `day` at "HH:mm". */
export function doseDateTime(day, time) {
  const [hours, minutes] = String(time || "").split(":").map(Number);
  const d = startOfDay(day);
  d.setHours(Number.isFinite(hours) ? hours : 0, Number.isFinite(minutes) ? minutes : 0, 0, 0);
  return d;
}

/** Days between caregiver reports: a whole number from 1 to 90, default 7. */
export function normalizeReportDays(value) {
  const n = Number.parseInt(value, 10);
  if (!Number.isFinite(n)) return DEFAULT_REPORT_DAYS;
  return Math.min(MAX_REPORT_DAYS, Math.max(MIN_REPORT_DAYS, n));
}

/**
 * The time a dose was logged. A client may send the moment the user pressed
 * the button (an action queued while offline is sent later). It is accepted
 * only if it is not in the future and at most two days old.
 */
export function resolveLoggedAt(value, now = new Date()) {
  if (!value) return new Date(now);
  const when = new Date(value);
  if (Number.isNaN(when.getTime())) return new Date(now);
  const earliest = addDays(startOfDay(now), -LATE_LOG_WINDOW_DAYS);
  if (when > now || when < earliest) return new Date(now);
  return when;
}

/** True when the medicine has doses on this calendar day. */
export function isScheduledOn(med, day) {
  const d = startOfDay(day);
  const days = Array.isArray(med?.dosageDays) ? med.dosageDays : [];
  if (!days.includes(weekdayName(d))) return false;

  const start = med.startDate ? calendarDay(med.startDate) : null;
  if (start && d < start) return false;

  const end = med.endDate ? calendarDay(med.endDate) : null;
  if (end && d > end) return false;

  return true;
}

const logKey = (dayKeyValue, time) => `${dayKeyValue}|${time}`;

/** Map of "YYYY-MM-DD|HH:mm" to the log entry. The newest entry wins. */
function buildLogIndex(med) {
  const index = new Map();
  for (const entry of med?.adherenceHistory || []) {
    if (!entry || !entry.date || !entry.time) continue;
    index.set(logKey(dayKey(entry.date), entry.time), entry);
  }
  return index;
}

/** The log entry for one dose on one day, with its position, or null. */
export function findLogEntry(med, day, time) {
  const key = dayKey(day);
  const history = med?.adherenceHistory || [];
  for (let i = history.length - 1; i >= 0; i--) {
    const entry = history[i];
    if (entry && entry.time === time && entry.date && dayKey(entry.date) === key) {
      return { entry, index: i };
    }
  }
  return null;
}

/**
 * Every dose the schedule expects from `fromDay` to `toDay`, both included.
 * A dose due before the medicine was added is not expected.
 */
export function expectedDoses(med, fromDay, toDay) {
  const doses = [];
  // The current schedule counts from when the medicine was added, or from
  // the last time its days or times were edited, whichever is later.
  let createdAt = med?.createdAt ? new Date(med.createdAt) : null;
  const changedAt = med?.scheduleChangedAt ? new Date(med.scheduleChangedAt) : null;
  if (changedAt && !Number.isNaN(changedAt.getTime()) && (!createdAt || changedAt > createdAt)) {
    createdAt = changedAt;
  }
  const end = startOfDay(toDay);
  let day = startOfDay(fromDay);

  for (let i = 0; day <= end && i < MAX_RANGE_DAYS; i++) {
    if (isScheduledOn(med, day)) {
      for (const dose of med.dosageTimes || []) {
        if (!dose || !dose.time) continue;
        const at = doseDateTime(day, dose.time);
        if (createdAt && at < createdAt) continue;
        doses.push({ day: new Date(day), dayKey: dayKey(day), time: dose.time, at });
      }
    }
    day = addDays(day, 1);
  }
  return doses;
}

/**
 * One row per dose from `fromDay` to `toDay`: its day, time and outcome.
 * The outcome is a log status, or "unlogged" when nobody recorded the dose.
 * A dose logged outside the schedule is included too, so a recorded dose is
 * never dropped.
 */
export function doseOutcomes(med, fromDay, toDay) {
  const index = buildLogIndex(med);
  const seen = new Set();
  const rows = [];

  for (const dose of expectedDoses(med, fromDay, toDay)) {
    const key = logKey(dose.dayKey, dose.time);
    seen.add(key);
    const status = index.get(key)?.status;
    rows.push({
      day: dose.day,
      dayKey: dose.dayKey,
      time: dose.time,
      status: LOG_STATUSES.includes(status) ? status : "unlogged",
    });
  }

  const fromKey = dayKey(fromDay);
  const toKey = dayKey(toDay);
  for (const [key, entry] of index) {
    if (seen.has(key)) continue;
    const entryDayKey = key.slice(0, 10);
    if (entryDayKey < fromKey || entryDayKey > toKey) continue;
    if (!LOG_STATUSES.includes(entry.status)) continue;
    rows.push({
      day: startOfDay(entry.date),
      dayKey: entryDayKey,
      time: entry.time,
      status: entry.status,
    });
  }

  return rows;
}

/** Dose counts for one medicine from `fromDay` to `toDay`, both included. */
export function summarizeMedication(med, fromDay, toDay) {
  const counts = { expected: 0, taken: 0, delayed: 0, skipped: 0, missed: 0, unlogged: 0 };
  for (const row of doseOutcomes(med, fromDay, toDay)) {
    counts.expected += 1;
    counts[row.status] += 1;
  }
  return counts;
}

/** Doses on finished days (before today) that have no log entry. */
export function findUnloggedPastDoses(med, now = new Date(), lookbackDays = MISSED_LOOKBACK_DAYS) {
  const today = startOfDay(now);
  const index = buildLogIndex(med);
  return expectedDoses(med, addDays(today, -lookbackDays), addDays(today, -1)).filter(
    (dose) => !index.has(logKey(dose.dayKey, dose.time))
  );
}

/**
 * The days the next caregiver report for this medicine covers, and whether
 * it is due. Only finished days are reported: today's doses can still be
 * logged. A report is due once the medicine's interval has passed, or once
 * the course has ended.
 *
 * `notBefore` is the moment the user agreed to share with the caregiver.
 * Days before it are never reported.
 */
export function caregiverReportWindow(med, now = new Date(), options = {}) {
  const intervalDays = normalizeReportDays(med?.caregiverReportDays);
  const today = startOfDay(now);
  const yesterday = addDays(today, -1);

  const anchor = med?.lastCaregiverReportAt || med?.createdAt || med?.startDate;
  if (!anchor) return { due: false, intervalDays };

  let from = startOfDay(anchor);
  const start = med.startDate ? calendarDay(med.startDate) : null;
  if (!med.lastCaregiverReportAt && start && start > from) from = start;

  if (options.notBefore) {
    const consentDay = startOfDay(options.notBefore);
    if (!Number.isNaN(consentDay.getTime()) && consentDay > from) from = consentDay;
  }

  const end = med.endDate ? calendarDay(med.endDate) : null;
  const courseEnded = Boolean(end && end <= yesterday);
  const to = courseEnded ? end : yesterday;

  if (from > to) return { due: false, intervalDays };

  const elapsedDays = Math.round((today.getTime() - from.getTime()) / MS_PER_DAY);
  return { due: elapsedDays >= intervalDays || courseEnded, from, to, intervalDays };
}

/**
 * The day-by-day dose history shown on the calendar page.
 *
 * Pure functions with no database or network access. Days are calendar days
 * in the server's local time zone, the same as the dose log.
 */
import {
  LOG_STATUSES,
  addDays,
  dayKey,
  doseDateTime,
  doseOutcomes,
  isScheduledOn,
  startOfDay,
} from "./adherenceService.js";

// The longest range one request may ask for (a month view needs at most 42 days).
export const MAX_CALENDAR_DAYS = 62;

// How far back the streak of one medicine is counted.
const STREAK_LOOKBACK_DAYS = 365;

// A dose counts as taken when it was taken on time or late.
const TAKEN = new Set(["taken", "delayed"]);

/**
 * Reads a "YYYY-MM-DD" day sent by the browser as a local calendar day.
 * Returns null for anything that is not a real date.
 */
export function parseDayParam(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value ?? ""));
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  const real =
    date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
  return real ? date : null;
}

/**
 * Checks the range of a calendar request.
 * @returns {{ok: true, from: Date, to: Date} | {ok: false, message: string}}
 */
export function parseCalendarRange(fromValue, toValue) {
  const from = parseDayParam(fromValue);
  const to = parseDayParam(toValue);
  if (!from || !to) {
    return { ok: false, message: "from and to must be dates in the form YYYY-MM-DD" };
  }
  if (to < from) {
    return { ok: false, message: "to must not be before from" };
  }
  const days = Math.round((to.getTime() - from.getTime()) / (24 * 60 * 60 * 1000)) + 1;
  if (days > MAX_CALENDAR_DAYS) {
    return { ok: false, message: `The range can cover at most ${MAX_CALENDAR_DAYS} days` };
  }
  return { ok: true, from, to };
}

/**
 * What to show for a dose nobody logged:
 *   "upcoming" - the dose is still to come (later today, or on a later day)
 *   "pending"  - due earlier today, not logged yet
 *   "unlogged" - on a day that is over. The hourly job turns it into "missed".
 */
function unloggedStatus(day, time, now) {
  const today = startOfDay(now);
  if (day > today) return "upcoming";
  if (day < today) return "unlogged";
  return doseDateTime(day, time) > now ? "upcoming" : "pending";
}

/**
 * One row per dose for every day from `from` to `to`, both included.
 *
 * @param {Array<object>} meds - the user's medicines (plain objects or documents)
 * @returns {{
 *   days: Record<string, Array<{medId: string, pillName: string, dosageAmount: string, time: string, status: string}>>,
 *   totals: {expected: number, taken: number, delayed: number, skipped: number, missed: number, unlogged: number, pending: number, upcoming: number}
 * }}
 */
export function buildCalendar(meds, from, to, now = new Date()) {
  const days = {};
  const totals = {
    expected: 0,
    taken: 0,
    delayed: 0,
    skipped: 0,
    missed: 0,
    unlogged: 0,
    pending: 0,
    upcoming: 0,
  };

  const end = startOfDay(to);
  for (let day = startOfDay(from); day <= end; day = addDays(day, 1)) {
    days[dayKey(day)] = [];
  }

  for (const med of meds || []) {
    for (const row of doseOutcomes(med, from, to)) {
      const list = days[row.dayKey];
      if (!list) continue;

      const status = LOG_STATUSES.includes(row.status)
        ? row.status
        : unloggedStatus(row.day, row.time, now);

      list.push({
        medId: String(med._id),
        pillName: med.pillName,
        dosageAmount: med.dosageAmount || "",
        time: row.time,
        status,
      });
      totals.expected += 1;
      totals[status] += 1;
    }
  }

  for (const list of Object.values(days)) {
    list.sort((a, b) => a.time.localeCompare(b.time) || a.pillName.localeCompare(b.pillName));
  }

  return { days, totals };
}

/**
 * Days in a row, counted back from today, on which every dose of this
 * medicine was taken. Days without a dose do not break the streak. Today
 * counts once all of its doses are taken, and does not break the streak
 * while some are still open.
 */
export function medicineStreak(med, now = new Date()) {
  const today = startOfDay(now);
  let streak = 0;

  for (let i = 0; i <= STREAK_LOOKBACK_DAYS; i++) {
    const day = addDays(today, -i);
    if (!isScheduledOn(med, day)) continue;

    const rows = doseOutcomes(med, day, day);
    if (rows.length === 0) continue;

    const allTaken = rows.every((row) => TAKEN.has(row.status));
    if (allTaken) {
      streak += 1;
      continue;
    }

    const stillOpen = i === 0 && rows.every((row) => TAKEN.has(row.status) || row.status === "unlogged");
    if (stillOpen) continue;
    break;
  }

  return streak;
}

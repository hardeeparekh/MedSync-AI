/**
 * Stock count rules for a medicine. Pure functions, no database or network.
 *
 * `stockCount` is how many doses the user has left. null means the user
 * does not track stock for that medicine.
 */
import { addDays, calendarDay, findLogEntry, isScheduledOn, startOfDay } from "./adherenceService.js";

// A refill reminder is sent when the stock will run out in this many days, or fewer.
export const REFILL_REMINDER_DAYS = 5;
export const MAX_STOCK_COUNT = 100000;

// How far ahead the run-out day is looked for.
const FORECAST_HORIZON_DAYS = 400;

// Statuses that use up one dose
const USES_A_DOSE = new Set(["taken", "delayed"]);

/**
 * Reads a stock count typed into a form.
 * Empty means "not tracked". Otherwise it must be a whole number from 0 to 100000.
 * @returns {{ok: true, stockCount: number|null} | {ok: false, message: string}}
 */
export function parseStockCount(value) {
  if (value === null || value === undefined || value === "") {
    return { ok: true, stockCount: null };
  }

  const isText = typeof value === "string" && value.trim() !== "";
  const number = typeof value === "number" ? value : isText ? Number(value.trim()) : NaN;

  if (!Number.isInteger(number) || number < 0 || number > MAX_STOCK_COUNT) {
    return { ok: false, message: `Stock must be a whole number from 0 to ${MAX_STOCK_COUNT}.` };
  }
  return { ok: true, stockCount: number };
}

/**
 * The stock after one dose changes status.
 * Marking a dose taken uses one. Changing a taken dose to skipped or missed
 * gives it back. Stock that is not tracked stays not tracked.
 */
export function stockAfterStatusChange(stockCount, previousStatus, newStatus) {
  if (!Number.isInteger(stockCount)) return null;
  const used = (USES_A_DOSE.has(newStatus) ? 1 : 0) - (USES_A_DOSE.has(previousStatus) ? 1 : 0);
  return Math.max(0, stockCount - used);
}

/**
 * When the stock runs out if every scheduled dose from now on is taken.
 *
 *   tracked   - false when the medicine has no stock count
 *   runsOutOn - the first day with a dose the stock cannot cover. Null when
 *               the stock lasts to the end of the course (or is not tracked).
 *   daysLeft  - days from today until that day: 0 = today, 1 = tomorrow
 *   lowStock  - true when it runs out within REFILL_REMINDER_DAYS days
 *
 * Today counts only the doses that are not logged yet.
 */
export function forecastStock(med, now = new Date()) {
  const notTracked = { tracked: false, runsOutOn: null, daysLeft: null, lowStock: false };
  if (!Number.isInteger(med?.stockCount)) return notTracked;

  const enough = { tracked: true, runsOutOn: null, daysLeft: null, lowStock: false };
  const doseTimes = (med.dosageTimes || []).filter((dose) => dose && dose.time);
  if (doseTimes.length === 0) return enough;

  const today = startOfDay(now);
  const lastDay = med.endDate ? calendarDay(med.endDate) : null;
  let remaining = med.stockCount;

  for (let daysLeft = 0; daysLeft <= FORECAST_HORIZON_DAYS; daysLeft++) {
    const day = addDays(today, daysLeft);
    if (lastDay && day > lastDay) break; // the course is over before the stock is
    if (!isScheduledOn(med, day)) continue;

    const needed =
      daysLeft === 0
        ? doseTimes.filter((dose) => !findLogEntry(med, day, dose.time)).length
        : doseTimes.length;

    if (needed > remaining) {
      return { tracked: true, runsOutOn: day, daysLeft, lowStock: daysLeft <= REFILL_REMINDER_DAYS };
    }
    remaining -= needed;
  }
  return enough;
}

const dayWord = (daysLeft) =>
  daysLeft === 0 ? "today" : daysLeft === 1 ? "tomorrow" : `in ${daysLeft} days`;

/**
 * Decides whether a refill reminder is due for a medicine.
 *
 * One reminder is sent when the stock first has 5 days or fewer left, and
 * one when the last dose is used. `med.refillReminderSent` remembers that
 * the reminder went out. It is cleared once the stock is no longer low, so
 * the next shortage is reported again.
 *
 * @param {object} med - with stockCount already updated, and refillReminderSent
 * @param {Date} [now]
 * @param {{previousStock?: number|null}} [options] - the stock before a dose was just logged
 * @returns {{notice: {title: string, message: string}|null, reminderSent: boolean}}
 *   reminderSent: the value to store in med.refillReminderSent
 */
export function nextRefillReminder(med, now = new Date(), options = {}) {
  const forecast = forecastStock(med, now);
  if (!forecast.tracked) return { notice: null, reminderSent: false };

  const name = String(med.pillName || "Your medicine").trim();
  const stock = med.stockCount;
  const { previousStock } = options;

  // The last dose was just used
  if (stock === 0 && Number.isInteger(previousStock) && previousStock > 0) {
    return {
      notice: { title: "Refill needed", message: `${name} has run out. Refill it before your next dose.` },
      reminderSent: true,
    };
  }

  if (!forecast.lowStock) return { notice: null, reminderSent: false };
  if (med.refillReminderSent) return { notice: null, reminderSent: true };

  const notice =
    stock === 0
      ? { title: "Refill needed", message: `${name} has run out. Refill it before your next dose.` }
      : {
          title: "Refill soon",
          message: `${name} will run out ${dayWord(forecast.daysLeft)}. ${stock} dose${stock === 1 ? "" : "s"} left. Time to refill.`,
        };
  return { notice, reminderSent: true };
}

/** The stock fields sent to the browser for one medicine. */
export function stockSummary(med, now = new Date()) {
  const forecast = forecastStock(med, now);
  return {
    stockCount: forecast.tracked ? med.stockCount : null,
    stockDaysLeft: forecast.daysLeft,
    stockRunsOutOn: forecast.runsOutOn ? forecast.runsOutOn.toISOString() : null,
    lowStock: forecast.lowStock,
  };
}

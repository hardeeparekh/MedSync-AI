/**
 * Checks the details of a medicine sent when it is edited.
 * Pure function: no database or network access.
 */

export const WEEK_DAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

const MAX_NAME_LENGTH = 120;
const MAX_TEXT_LENGTH = 1000;
const MAX_SHORT_TEXT_LENGTH = 120;
const MAX_DOSES_PER_DAY = 12;

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
// "15m", "1h": how long before or after the dose a reminder is sent
const DURATION_PATTERN = /^\d{1,3}[mh]$/;

const fail = (message) => ({ ok: false, message });

function readText(value, label, maxLength) {
  if (value === undefined || value === null) return { ok: true, value: "" };
  if (typeof value !== "string") return fail(`${label} must be text`);
  const text = value.trim();
  if (text.length > maxLength) return fail(`${label} can have at most ${maxLength} characters`);
  return { ok: true, value: text };
}

function readDate(value, label, required) {
  if (value === undefined || value === null || value === "") {
    return required ? fail(`${label} is required`) : { ok: true, value: null };
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return fail(`${label} is not a valid date`);
  return { ok: true, value: date };
}

/**
 * @param {object} input - the `medication` object from the request body
 * @returns {{ok: true, value: {
 *   pillName: string, pillDescription: string, dosageAmount: string, frequency: string,
 *   dosageDays: string[], dosageTimes: Array<{time: string, remindBefore: string, remindAfter: string}>,
 *   startDate: Date, endDate: Date|null
 * }} | {ok: false, message: string}}
 */
export function parseMedicineInput(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return fail("Medication details are required");
  }

  const name = readText(input.pillName, "Pill name", MAX_NAME_LENGTH);
  if (!name.ok) return name;
  if (name.value === "") return fail("Pill name is required");

  const description = readText(input.pillDescription, "Description", MAX_TEXT_LENGTH);
  if (!description.ok) return description;

  const amount = readText(input.dosageAmount, "Dosage amount", MAX_SHORT_TEXT_LENGTH);
  if (!amount.ok) return amount;

  const frequency = readText(input.frequency, "Frequency", MAX_SHORT_TEXT_LENGTH);
  if (!frequency.ok) return frequency;

  // Days: at least one, each a weekday name, kept in week order without repeats
  if (!Array.isArray(input.dosageDays) || input.dosageDays.length === 0) {
    return fail("Select at least one day");
  }
  if (input.dosageDays.some((day) => !WEEK_DAYS.includes(day))) {
    return fail("Days must be weekday names, for example Monday");
  }
  const dosageDays = WEEK_DAYS.filter((day) => input.dosageDays.includes(day));

  // Times: at least one, "HH:mm", no repeats
  if (!Array.isArray(input.dosageTimes) || input.dosageTimes.length === 0) {
    return fail("Add at least one dosage time");
  }
  if (input.dosageTimes.length > MAX_DOSES_PER_DAY) {
    return fail(`A medicine can have at most ${MAX_DOSES_PER_DAY} dosage times`);
  }

  const dosageTimes = [];
  const seenTimes = new Set();
  for (const dose of input.dosageTimes) {
    if (!dose || typeof dose !== "object") return fail("Each dosage time needs a time");
    const time = typeof dose.time === "string" ? dose.time.trim() : "";
    if (!TIME_PATTERN.test(time)) return fail("Dosage times must look like 08:30");
    if (seenTimes.has(time)) return fail(`The dosage time ${time} is listed twice`);
    seenTimes.add(time);

    const remindBefore = dose.remindBefore === undefined || dose.remindBefore === null ? "15m" : dose.remindBefore;
    const remindAfter = dose.remindAfter === undefined || dose.remindAfter === null ? "30m" : dose.remindAfter;
    if (typeof remindBefore !== "string" || !DURATION_PATTERN.test(remindBefore)) {
      return fail("Remind before must look like 15m or 1h");
    }
    if (typeof remindAfter !== "string" || !DURATION_PATTERN.test(remindAfter)) {
      return fail("Remind after must look like 30m or 1h");
    }
    dosageTimes.push({ time, remindBefore, remindAfter });
  }
  dosageTimes.sort((a, b) => a.time.localeCompare(b.time));

  const start = readDate(input.startDate, "Start date", true);
  if (!start.ok) return start;
  const end = readDate(input.endDate, "End date", false);
  if (!end.ok) return end;
  if (end.value && end.value < start.value) {
    return fail("End date must not be before the start date");
  }

  return {
    ok: true,
    value: {
      pillName: name.value,
      pillDescription: description.value,
      dosageAmount: amount.value,
      frequency: frequency.value,
      dosageDays,
      dosageTimes,
      startDate: start.value,
      endDate: end.value,
    },
  };
}

/** True when the days or the dose times differ between two schedules. */
export function scheduleChanged(before, after) {
  const days = (list) => WEEK_DAYS.filter((day) => (list || []).includes(day)).join(",");
  const times = (list) =>
    (list || [])
      .map((dose) => dose.time)
      .sort()
      .join(",");
  return days(before.dosageDays) !== days(after.dosageDays) || times(before.dosageTimes) !== times(after.dosageTimes);
}

/**
 * Turns what the vision model read from a prescription into medicine drafts
 * in the same shape the "add medication" form sends.
 *
 * Pure functions: no database, network or model calls, so they can be tested.
 *
 * The model reports what is WRITTEN (name, strength, "1-0-1", "BD", "x 5 days").
 * The dose times are decided here, by fixed rules, not by the model:
 *   morning 08:00, afternoon 13:00, evening 18:00, night 20:00
 * (the same times Bulk Add uses). Every draft is shown to the user to check
 * before any reminder is set.
 */

export const WEEK_DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export const SLOT_TIMES = { morning: "08:00", afternoon: "13:00", evening: "18:00", night: "20:00" };

const MAX_MEDICINES = 20;
const MAX_NAME = 120;
const MAX_SHORT = 120;
const MAX_TEXT = 1000;
const MAX_DURATION_DAYS = 365;

const clean = (value, max) =>
  typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "";

// "Tab. Paracetamol" -> "Paracetamol". Dosage-form words in front of the name
// are not part of the medicine name.
const FORM_PREFIX =
  /^(?:(?:tab|tabs|tablet|cap|caps|capsule|syp|syr|syrup|inj|injection|oint|ointment|cream|gel|drops?|susp|suspension|sachet|inhaler|lotion)\.?\s+)+/i;

/** "Tab. X" -> "tablet", "Cap X" -> "capsule", else "". */
export function formUnit(rawName) {
  const t = String(rawName || "").trim().toLowerCase();
  if (/^(tab|tabs|tablet)\b/.test(t)) return "tablet";
  if (/^(cap|caps|capsule)\b/.test(t)) return "capsule";
  return "";
}

export function cleanMedicineName(raw) {
  let name = clean(raw, MAX_NAME).replace(FORM_PREFIX, "").trim();
  // A strength written into the name ("Amoxicillin 500mg") is kept apart.
  name = name.replace(/\s+\d+(?:\.\d+)?\s?(?:mg|mcg|µg|g|ml|iu|%)\b.*$/i, "").trim();
  return name;
}

/** "1-0-1", "1–1–1", "0-0-1", "1-0-0-1" -> slots. Null when there is no such pattern. */
export function slotsFromDashPattern(text) {
  const match = String(text || "").match(/(?:^|[^\d])([01]|½|1\/2)\s*[-–—x]\s*([01]|½|1\/2)\s*[-–—x]\s*([01]|½|1\/2)(?:\s*[-–—x]\s*([01]|½|1\/2))?(?![\d])/);
  if (!match) return null;
  const on = (part) => part !== undefined && part !== "0";
  const slots = [];
  if (match[4] !== undefined) {
    // four positions: morning - afternoon - evening - night
    if (on(match[1])) slots.push("morning");
    if (on(match[2])) slots.push("afternoon");
    if (on(match[3])) slots.push("evening");
    if (on(match[4])) slots.push("night");
  } else {
    // three positions: morning - afternoon - night
    if (on(match[1])) slots.push("morning");
    if (on(match[2])) slots.push("afternoon");
    if (on(match[3])) slots.push("night");
  }
  return slots.length ? slots : null;
}

/** Common prescription abbreviations and words -> slots. Null when none is found. */
export function slotsFromFrequencyWords(text) {
  const t = ` ${String(text || "").toLowerCase()} `;
  if (/\b(qid|q\.i\.d|four times|4 times)\b/.test(t)) return ["morning", "afternoon", "evening", "night"];
  if (/\b(tds|tid|t\.i\.d|t\.d\.s|thrice|three times|3 times)\b/.test(t)) return ["morning", "afternoon", "night"];
  if (/\b(bd|bid|b\.i\.d|b\.d|twice|two times|2 times)\b/.test(t)) return ["morning", "night"];
  if (/\b(hs|h\.s|at bedtime|bedtime|at night|night only)\b/.test(t)) return ["night"];
  if (/\b(od|qd|o\.d|once daily|once a day|once|1 time|daily|every day|everyday)\b/.test(t)) {
    if (/\b(night|evening|bedtime)\b/.test(t)) return ["night"];
    return ["morning"];
  }
  // Plain slot words: "morning and night"
  const slots = [];
  if (/\bmorning\b/.test(t)) slots.push("morning");
  if (/\b(afternoon|noon|lunch)\b/.test(t)) slots.push("afternoon");
  if (/\bevening\b/.test(t)) slots.push("evening");
  if (/\b(night|dinner)\b/.test(t)) slots.push("night");
  return slots.length ? slots : null;
}

const SLOTS_BY_COUNT = {
  1: ["morning"],
  2: ["morning", "night"],
  3: ["morning", "afternoon", "night"],
  4: ["morning", "afternoon", "evening", "night"],
};

export function isAsNeeded(text) {
  return /\b(sos|prn|p\.r\.n|as needed|as required|when required|if needed|if required)\b/i.test(String(text || ""));
}

/** "x 5 days", "for 1 week", "2 months", "5d" -> days. Null when none is written. */
export function durationDaysFromText(text) {
  const t = String(text || "").toLowerCase();
  const match = t.match(/(\d{1,3})\s*(days?|d\b|weeks?|wks?|w\b|months?|mths?|m\b)/);
  if (!match) return null;
  const n = Number(match[1]);
  if (!n) return null;
  const unit = match[2];
  if (unit.startsWith("w")) return n * 7;
  if (unit.startsWith("m")) return n * 30;
  return n;
}

const toDateString = (date) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

/**
 * One medicine the model read -> a draft for the review list.
 * @param {object} raw - one entry of the model's `medicines` list
 * @param {Date} today - first day of the course
 */
export function buildDraft(raw, today = new Date()) {
  const warnings = [];
  const name = cleanMedicineName(raw?.name);
  const strength = clean(raw?.strength, 40);
  let dose = clean(raw?.dose, 60);
  // "1" under "Tab. ..." means 1 tablet.
  const unit = formUnit(raw?.name);
  if (unit && /^\d+(?:\.\d+)?$|^½$|^1\/2$/.test(dose)) dose = `${dose} ${dose === "1" ? unit : unit + "s"}`;
  else if (unit && /^\d+\s*tabs?$/i.test(dose)) dose = dose.replace(/tabs?$/i, (t) => (dose.startsWith("1 ") ? "tablet" : "tablets"));
  const frequencyText = clean(raw?.frequency_text, 200);
  const durationText = clean(raw?.duration_text, 80);
  const food = clean(raw?.food, 60);
  const instructions = clean(raw?.instructions, 300);
  const allText = [frequencyText, durationText, instructions].join(" ");

  // Dose times: the written pattern wins, then abbreviations, then the
  // model's own slot flags, then its count per day.
  let slots = slotsFromDashPattern(frequencyText) || slotsFromFrequencyWords(frequencyText);
  if (!slots && raw?.timing && typeof raw.timing === "object") {
    const flagged = ["morning", "afternoon", "evening", "night"].filter((s) => raw.timing[s] === true);
    if (flagged.length) slots = flagged;
  }
  const asNeeded = raw?.as_needed === true || isAsNeeded(allText);
  const perDay = Number(raw?.times_per_day);
  if (!slots && Number.isInteger(perDay) && SLOTS_BY_COUNT[perDay]) slots = SLOTS_BY_COUNT[perDay];

  if (!slots) {
    slots = ["morning"];
    if (!asNeeded) warnings.push("How often to take it was not clear. Set to once a day in the morning: please check.");
  }
  if (asNeeded) {
    warnings.push("Written as 'when needed' (SOS). No fixed reminder is usual for this, so it is not selected.");
  }

  let days = Number.isInteger(raw?.duration_days) && raw.duration_days > 0 ? raw.duration_days : durationDaysFromText(durationText || allText);
  if (days && days > MAX_DURATION_DAYS) days = MAX_DURATION_DAYS;

  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  let endDate = "";
  if (days) {
    const end = new Date(start);
    end.setDate(end.getDate() + days - 1);
    endDate = toDateString(end);
  } else {
    warnings.push("No duration found. The reminders continue until you set an end date or delete the medicine.");
  }

  const confidence = raw?.hard_to_read === true || raw?.confidence === "low" ? "low" : "high";
  if (confidence === "low") warnings.push("The handwriting was hard to read. Please check the name and dose.");
  if (!name) warnings.push("The medicine name could not be read.");

  // "10 ml" as both strength and dose is shown once.
  const sameText = (a, b) => a.replace(/\s+/g, "").toLowerCase() === b.replace(/\s+/g, "").toLowerCase();
  const dosageAmount = (strength && dose && sameText(strength, dose) ? [dose] : [strength, dose].filter(Boolean))
    .join(", ")
    .slice(0, MAX_SHORT);
  const description = [frequencyText && `As written: ${frequencyText}`, food, durationText, instructions]
    .filter(Boolean)
    .join(". ")
    .slice(0, MAX_TEXT);

  const uniqueSlots = [...new Set(slots)];
  return {
    include: Boolean(name) && !asNeeded,
    confidence,
    warnings,
    medication: {
      pillName: name,
      pillDescription: description,
      dosageAmount,
      frequency: uniqueSlots.length === 1 ? "1 time a day" : `${uniqueSlots.length} times a day`,
      dosageDays: [...WEEK_DAYS],
      dosageTimes: uniqueSlots
        .map((slot) => ({ time: SLOT_TIMES[slot], remindBefore: "15m", remindAfter: "30m" }))
        .sort((a, b) => a.time.localeCompare(b.time)),
      startDate: toDateString(start),
      endDate,
    },
  };
}

/**
 * The model's whole answer -> { drafts, doctorName, notes }.
 * Entries without any readable name are dropped.
 */
export function buildDraftsFromExtraction(extraction, today = new Date()) {
  const list = Array.isArray(extraction?.medicines) ? extraction.medicines.slice(0, MAX_MEDICINES) : [];
  const drafts = list
    .filter((m) => m && typeof m === "object" && clean(m.name, MAX_NAME))
    .map((m) => buildDraft(m, today));
  return {
    drafts,
    doctorName: clean(extraction?.doctor_name, MAX_SHORT),
    notes: clean(extraction?.notes, MAX_TEXT),
  };
}

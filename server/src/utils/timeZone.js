/**
 * The time zone the app works in.
 *
 * Dose times ("08:00"), the end of a day, reminders, missed doses and the
 * caregiver summaries are all read in ONE time zone for the whole server.
 * It is India Standard Time unless the TZ setting names another zone.
 *
 * Nothing here calls a service: Node.js carries the world's time zone data.
 */

export const DEFAULT_TIME_ZONE = "Asia/Kolkata";

/** True for a zone name Node.js knows, such as "Asia/Kolkata" or "Europe/London". */
export function isValidTimeZone(value) {
  if (typeof value !== "string" || value.trim() === "") return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

/**
 * Puts the app's time zone in force. Call it once at start, after the .env
 * file is loaded and before any date is read.
 *
 *   TZ not set          -> India Standard Time
 *   TZ set and valid    -> that zone
 *   TZ set but unknown  -> India Standard Time, with a warning
 *
 * @returns {string} the zone now in force
 */
export function applyDefaultTimeZone(env = process.env) {
  const requested = typeof env.TZ === "string" ? env.TZ.trim() : "";

  if (requested && !isValidTimeZone(requested)) {
    console.warn(`TZ="${requested}" is not a known time zone. Using ${DEFAULT_TIME_ZONE}.`);
  }

  // Assigning process.env.TZ makes Node.js re-read the zone for every Date.
  env.TZ = requested && isValidTimeZone(requested) ? requested : DEFAULT_TIME_ZONE;
  return env.TZ;
}

/** The zone in force right now, for example "Asia/Kolkata". */
export function getAppTimeZone() {
  // The name as it was set. Node.js itself reports Kolkata under its older
  // name, "Asia/Calcutta".
  if (isValidTimeZone(process.env.TZ)) return process.env.TZ.trim();
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

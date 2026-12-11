/**
 * Validates caregiver details typed in by a user. Pure function.
 */

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_NAME_LENGTH = 100;
const MAX_EMAIL_LENGTH = 254;

/**
 * @param {{name?: unknown, email?: unknown, consent?: unknown}} input
 * @param {{requireConsent?: boolean}} [options] When true, an email is only
 *   accepted together with consent to share (used at signup).
 * @returns {{ok: true, caregiver: {name: string, email: string, consent: boolean} | null}
 *   | {ok: false, message: string}}
 *   `caregiver` is null when no email was given.
 */
export function parseCaregiverInput(input, options = {}) {
  const { requireConsent = false } = options;
  const source = input && typeof input === "object" ? input : {};

  const name = typeof source.name === "string" ? source.name.trim().slice(0, MAX_NAME_LENGTH) : "";
  const email = typeof source.email === "string" ? source.email.trim().toLowerCase() : "";
  const consent = source.consent === true;

  if (!email) {
    return { ok: true, caregiver: null };
  }

  if (email.length > MAX_EMAIL_LENGTH || !EMAIL_PATTERN.test(email)) {
    return { ok: false, message: "Please enter a valid caregiver email address." };
  }

  if (requireConsent && !consent) {
    return {
      ok: false,
      message: "Please confirm that you agree to share your medication summary with your caregiver.",
    };
  }

  return { ok: true, caregiver: { name, email, consent } };
}

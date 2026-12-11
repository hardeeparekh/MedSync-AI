/**
 * Confirming a caregiver's email address.
 *
 * A caregiver is a person outside the app: they have no account. Before any
 * medication summary is sent, they get one email with a link and confirm
 * that the address is theirs and that they want the summaries. A mistyped
 * address therefore never receives health information.
 *
 * The link carries a random single-use token. Only its SHA-256 is stored, it
 * expires after 7 days, and it is cleared when used or when the caregiver
 * changes.
 */
import crypto from "crypto";
import User from "../models/User.js";
import { isEmailConfigured, sendCaregiverConfirmEmail } from "./emailService.js";
import { escapeHtml } from "./caregiverReportTemplate.js";
import { getClientUrl } from "../utils/clientOrigins.js";

export const VERIFY_LINK_DAYS = 7;
// The confirmation email can be sent again once this many minutes have passed.
export const RESEND_WAIT_MINUTES = 10;

const TOKEN_PATTERN = /^[a-f0-9]{64}$/;

export const hashToken = (token) => crypto.createHash("sha256").update(String(token)).digest("hex");

/** One line of plain text: no line breaks, limited length. */
const oneLine = (value, maxLength = 100) =>
  String(value ?? "").replace(/[\r\n\t]+/g, " ").trim().slice(0, maxLength);

/** What the browser is told about a caregiver. Never the token or its hash. */
export function caregiverStatus(caregiver) {
  const email = caregiver?.email || "";
  const verified = Boolean(email && caregiver?.verifiedAt);
  return {
    name: caregiver?.name || "",
    email,
    consent: caregiver?.consent === true,
    verified,
    // An email is on its way, or was sent, and the caregiver has not confirmed yet
    confirmationPending: Boolean(email && caregiver?.consent === true && !verified),
  };
}

/** The confirmation email. User text is escaped in the HTML part. */
export function buildCaregiverConfirmEmail({ patientName, caregiverName, link }) {
  const patient = oneLine(patientName) || "A MedRemind user";
  const greeting = oneLine(caregiverName) ? `Hello ${oneLine(caregiverName)},` : "Hello,";
  const intro = `${patient} uses MedRemind to keep track of their medicines and would like to send you a regular summary of the doses they took, skipped and missed.`;
  const ask = `If you know ${patient} and want to receive these summaries, confirm your email address. The link works for ${VERIFY_LINK_DAYS} days.`;
  const ignore = "If you do not know this person, ignore this email. Nothing will be sent to you.";

  const text = [greeting, "", intro, "", ask, "", link, "", ignore].join("\n");
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #ddd; border-radius: 10px;">
      <h2 style="color: #4A90E2; text-align: center;">MedRemind</h2>
      <p>${escapeHtml(greeting)}</p>
      <p>${escapeHtml(intro)}</p>
      <p>${escapeHtml(ask)}</p>
      <p style="text-align: center; margin: 24px 0;">
        <a href="${escapeHtml(link)}" style="background-color: #4A90E2; color: #ffffff; padding: 12px 24px; border-radius: 6px; text-decoration: none; font-weight: bold;">Confirm my email address</a>
      </p>
      <p style="font-size: 13px; color: #374151;">${escapeHtml(ignore)}</p>
    </div>
  `;

  return { subject: `${patient} wants to share their medication summary with you`, text, html };
}

/**
 * The link in the email. The token sits after "#", so it is not sent to the
 * website's host and does not appear in its access logs.
 */
export const confirmLink = (token) => `${getClientUrl()}/caregiver-confirm#token=${token}`;

/**
 * Sends the confirmation email to the user's caregiver and stores the
 * token's hash on the user. Saves the user.
 *
 * Nothing is sent when there is no caregiver, the user has not agreed to
 * share, or the caregiver has already confirmed.
 *
 * @param {object} user - a User document
 * @param {{force?: boolean}} [options] - force: send even if one was sent recently
 * @returns {Promise<{sent: boolean, reason?: "not_needed"|"too_soon"|"email_not_configured"|"send_failed"}>}
 */
export async function sendCaregiverConfirmation(user, options = {}, now = new Date()) {
  const caregiver = user?.caregiver;
  if (!caregiver?.email || caregiver.consent !== true || caregiver.verifiedAt) {
    return { sent: false, reason: "not_needed" };
  }

  if (!options.force && caregiver.verifySentAt) {
    const waitedMs = now.getTime() - new Date(caregiver.verifySentAt).getTime();
    if (waitedMs < RESEND_WAIT_MINUTES * 60 * 1000) return { sent: false, reason: "too_soon" };
  }

  if (!isEmailConfigured()) return { sent: false, reason: "email_not_configured" };

  const token = crypto.randomBytes(32).toString("hex");
  caregiver.verifyTokenHash = hashToken(token);
  caregiver.verifyTokenExpiresAt = new Date(now.getTime() + VERIFY_LINK_DAYS * 24 * 60 * 60 * 1000);
  caregiver.verifySentAt = now;
  await user.save();

  const mail = buildCaregiverConfirmEmail({
    patientName: user.name,
    caregiverName: caregiver.name,
    link: confirmLink(token),
  });
  const delivered = await sendCaregiverConfirmEmail({ to: caregiver.email, ...mail });
  return delivered ? { sent: true } : { sent: false, reason: "send_failed" };
}

/**
 * The caregiver opened the link and pressed Confirm.
 *
 * @param {unknown} token - from the link
 * @returns {Promise<{ok: true, patientName: string} | {ok: false, message: string}>}
 */
export async function confirmCaregiver(token, now = new Date()) {
  const invalid = { ok: false, message: "This link is not valid or has expired. Ask for a new confirmation email." };

  if (typeof token !== "string" || !TOKEN_PATTERN.test(token)) return invalid;

  const user = await User.findOne({ "caregiver.verifyTokenHash": hashToken(token) });
  const caregiver = user?.caregiver;
  if (!caregiver?.email || !caregiver.verifyTokenExpiresAt) return invalid;
  if (new Date(caregiver.verifyTokenExpiresAt) <= now) return invalid;

  caregiver.verifiedAt = now;
  // The link works once.
  caregiver.verifyTokenHash = null;
  caregiver.verifyTokenExpiresAt = null;
  await user.save();

  return { ok: true, patientName: oneLine(user.name) };
}

/**
 * Applies caregiver details typed by the user to the user document (not
 * saved here). A new address starts unconfirmed. The same address keeps its
 * confirmation.
 *
 * @param {object} user - a User document
 * @param {{name: string, email: string, consent: boolean} | null} details - from parseCaregiverInput
 */
export function applyCaregiverDetails(user, details, now = new Date()) {
  if (!details) {
    user.caregiver = {
      name: "", email: "", consent: false, consentAt: null,
      verifiedAt: null, verifyTokenHash: null, verifyTokenExpiresAt: null, verifySentAt: null,
    };
    return;
  }

  const previous = user.caregiver || {};
  const sameEmail = previous.email === details.email;
  const stillConsented = details.consent && previous.consent === true && sameEmail;

  user.caregiver = {
    name: details.name,
    email: details.email,
    consent: details.consent,
    // Consent is dated from the moment it was given for this caregiver.
    consentAt: details.consent ? (stillConsented && previous.consentAt) || now : null,
    verifiedAt: sameEmail ? previous.verifiedAt || null : null,
    verifyTokenHash: sameEmail ? previous.verifyTokenHash || null : null,
    verifyTokenExpiresAt: sameEmail ? previous.verifyTokenExpiresAt || null : null,
    verifySentAt: sameEmail ? previous.verifySentAt || null : null,
  };
}

/**
 * Sends the site's emails: the signup code and the caregiver summary.
 *
 * Two ways to send, chosen by what is set in server/.env:
 *
 *   1. Brevo (https://www.brevo.com), over HTTPS
 *        BREVO_API_KEY    - an API key from your Brevo account
 *        MAIL_FROM_EMAIL  - a sender address that is verified in Brevo
 *        MAIL_FROM_NAME   - optional, the name shown to the reader (default "MedRemind")
 *      Used whenever BREVO_API_KEY is set. It works on hosts that block
 *      the mail ports, such as Render's free plan.
 *
 *   2. SMTP (for example Gmail), as before
 *        SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS
 *      Used when BREVO_API_KEY is not set.
 */
import nodemailer from 'nodemailer';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { escapeHtml } from './caregiverReportTemplate.js';
import { getClientUrl } from '../utils/clientOrigins.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.join(__dirname, '../../.env') });

const BREVO_API_URL = 'https://api.brevo.com/v3/smtp/email';
const BREVO_TIMEOUT_MS = 10000;
const DEFAULT_FROM_NAME = 'MedRemind';
// Used for SMTP only, when MAIL_FROM_EMAIL is not set
const DEFAULT_SMTP_FROM_EMAIL = 'noreply@medremind.app';

// A value copied from an example file ("your_brevo_api_key") counts as not set.
const readEnv = (name) => {
    const value = (process.env[name] || '').trim();
    return /^your_/i.test(value) ? '' : value;
};

// Create a transporter
// Note: For production, use a real SMTP service. Using a placeholder/ethereal for now.
const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST || 'smtp.ethereal.email',
    port: process.env.SMTP_PORT || 587,
    auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS
    }
});

// "brevo" when a Brevo API key is set, otherwise "smtp"
export const getEmailProvider = () => (readEnv('BREVO_API_KEY') ? 'brevo' : 'smtp');

// True when the chosen way of sending has everything it needs. Without it no mail can be delivered.
export const isEmailConfigured = () =>
    getEmailProvider() === 'brevo'
        ? Boolean(readEnv('MAIL_FROM_EMAIL'))
        : Boolean(readEnv('SMTP_USER') && readEnv('SMTP_PASS'));

const senderName = () => (readEnv('MAIL_FROM_NAME') || DEFAULT_FROM_NAME).replace(/["\r\n]/g, '');

async function sendWithBrevo({ to, subject, text, html }) {
    const fromEmail = readEnv('MAIL_FROM_EMAIL');
    if (!fromEmail) {
        throw new Error('MAIL_FROM_EMAIL is not set. Brevo needs a sender address that is verified in your Brevo account.');
    }

    const response = await fetch(BREVO_API_URL, {
        method: 'POST',
        headers: {
            accept: 'application/json',
            'content-type': 'application/json',
            'api-key': readEnv('BREVO_API_KEY')
        },
        body: JSON.stringify({
            sender: { name: senderName(), email: fromEmail },
            to: [{ email: to }],
            subject,
            // Brevo takes one body per message: the HTML version when there is one
            ...(html ? { htmlContent: html } : { textContent: text })
        }),
        signal: AbortSignal.timeout(BREVO_TIMEOUT_MS)
    });

    if (!response.ok) {
        // Brevo explains a refusal in { code, message }, for example an
        // unverified sender or a server address that is not authorised.
        let reason = '';
        try {
            const body = await response.json();
            reason = [body?.code, body?.message].filter(Boolean).join(': ');
        } catch {
            reason = '';
        }
        throw new Error(`Brevo answered HTTP ${response.status}${reason ? ` (${reason})` : ''}`);
    }

    const data = await response.json().catch(() => ({}));
    return { messageId: data?.messageId || null };
}

async function sendWithSmtp({ to, subject, text, html }) {
    const fromEmail = readEnv('MAIL_FROM_EMAIL') || DEFAULT_SMTP_FROM_EMAIL;
    return transporter.sendMail({
        from: `"${senderName()}" <${fromEmail}>`,
        to,
        subject,
        text,
        html
    });
}

// Sends one email through Brevo or SMTP. Throws when it cannot be sent.
async function sendEmail(message) {
    return getEmailProvider() === 'brevo' ? sendWithBrevo(message) : sendWithSmtp(message);
}

export const sendOTPEmail = async (email, otp) => {
    try {
        const info = await sendEmail({
            to: email,
            subject: 'Your MedRemind Verification Code',
            text: `Your OTP for verification is: ${otp}. It will expire in 10 minutes.`,
            html: `
                <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #ddd; border-radius: 10px;">
                    <h2 style="color: #4A90E2; text-align: center;">MedRemind Verification</h2>
                    <p>Hello,</p>
                    <p>Thank you for signing up with MedRemind. Please use the following One-Time Password (OTP) to verify your account:</p>
                    <div style="background-color: #f4f4f4; padding: 15px; text-align: center; border-radius: 5px; font-size: 24px; font-weight: bold; letter-spacing: 5px; margin: 20px 0;">
                        ${otp}
                    </div>
                    <p>This code will expire in <strong>10 minutes</strong>. If you did not request this, please ignore this email.</p>
                    <hr style="border: 0; border-top: 1px solid #eee; margin: 20px 0;">
                    <p style="font-size: 12px; color: #888; text-align: center;">&copy; 2026 MedRemind. All rights reserved.</p>
                </div>
            `
        });

        console.log('OTP Email sent:', info.messageId);
        // If using ethereal.email, log the preview URL
        if (getEmailProvider() === 'smtp' && info.messageId && transporter.options.host === 'smtp.ethereal.email') {
            console.log('Preview URL: %s', nodemailer.getTestMessageUrl(info));
        }
        return true;
    } catch (error) {
        console.error('Error sending OTP email:', error.message);
        return false;
    }
};

// Asks a caregiver to confirm their email address.
// `subject`, `text` and `html` come from buildCaregiverConfirmEmail, which escapes user text.
export const sendCaregiverConfirmEmail = async ({ to, subject, text, html }) => {
    try {
        const info = await sendEmail({ to, subject, text, html });
        // No names, addresses or links in the log.
        console.log('Caregiver confirmation email sent:', info.messageId);
        return true;
    } catch (error) {
        console.error('Error sending caregiver confirmation email:', error.message);
        return false;
    }
};

// Sends the medication summary to a caregiver.
// `subject`, `text` and `html` come from buildCaregiverReport, which escapes user text.
export const sendCaregiverReportEmail = async ({ to, subject, text, html }) => {
    try {
        const info = await sendEmail({ to, subject, text, html });
        // No names or addresses in the log: the report is health information.
        console.log('Caregiver report email sent:', info.messageId);
        return true;
    } catch (error) {
        console.error('Error sending caregiver report email:', error.message);
        return false;
    }
};

/**
 * Sends a medication dose reminder email to the patient.
 * Returns true if delivered, false if skipped (unconfigured) or failed.
 */
export const sendMedicationReminderEmail = async ({
    to,
    patientName,
    pillName,
    dosageAmount,
    doseTime,
    title,
    message,
}) => {
    if (!to || !isEmailConfigured()) return false;

    const dashboardUrl = `${getClientUrl()}/dashboard`;
    const subject = title || `Medication Reminder: ${pillName} (${doseTime})`;
    const greeting = patientName ? `Hello ${patientName},` : 'Hello,';
    const dosageLine = dosageAmount ? `Dosage: ${dosageAmount}` : '';
    const text = [
        greeting,
        '',
        message || `It is time to take ${pillName} (${doseTime}).`,
        dosageLine,
        `Scheduled time: ${doseTime}`,
        '',
        `Mark your dose as taken on your dashboard: ${dashboardUrl}`,
        '',
        '— MedRemind',
    ].filter((line, idx, arr) => line !== '' || (idx > 0 && arr[idx - 1] !== '')).join('\n');

    const html = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 10px;">
            <h2 style="color: #0d9488; margin-top: 0;">${escapeHtml(subject)}</h2>
            <p>${escapeHtml(greeting)}</p>
            <p>${escapeHtml(message || `It is time to take ${pillName} (${doseTime}).`)}</p>
            <div style="background-color: #f8fafc; padding: 12px 16px; border-radius: 8px; border: 1px solid #e2e8f0; margin: 16px 0;">
                <p style="margin: 4px 0;"><strong>Medicine:</strong> ${escapeHtml(pillName)}</p>
                ${dosageAmount ? `<p style="margin: 4px 0;"><strong>Dosage:</strong> ${escapeHtml(dosageAmount)}</p>` : ''}
                <p style="margin: 4px 0;"><strong>Scheduled time:</strong> ${escapeHtml(doseTime)}</p>
            </div>
            <p style="margin: 20px 0;">
                <a href="${escapeHtml(dashboardUrl)}" style="display: inline-block; background-color: #0d9488; color: #ffffff; text-decoration: none; font-weight: bold; padding: 12px 20px; border-radius: 8px;">
                    Open Dashboard to Mark Dose Taken
                </a>
            </p>
            <p style="font-size: 12px; color: #64748b;">Or copy this link: <a href="${escapeHtml(dashboardUrl)}" style="color: #0d9488;">${escapeHtml(dashboardUrl)}</a></p>
            <p style="font-size: 12px; color: #64748b; margin-bottom: 0;">MedRemind Medication Assistant</p>
        </div>
    `;

    try {
        const info = await sendEmail({ to, subject, text, html });
        console.log('Medication reminder email sent:', info.messageId);
        return true;
    } catch (error) {
        console.error('Error sending medication reminder email:', error.message);
        return false;
    }
};

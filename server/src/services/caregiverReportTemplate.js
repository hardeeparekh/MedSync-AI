/**
 * Builds the caregiver report email. Pure functions only.
 *
 * Names and medicine details are typed in by users, so every value is
 * escaped before it goes into the HTML body.
 */

const HTML_ESCAPES = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

export function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => HTML_ESCAPES[char]);
}

/** One line of plain text: no line breaks, trimmed, capped in length. */
function singleLine(value, maxLength = 120) {
  return String(value ?? "")
    .replace(/[\r\n\t]+/g, " ")
    .trim()
    .slice(0, maxLength);
}

function formatDay(date) {
  return new Date(date).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

/**
 * @param {object} input
 * @param {string} input.patientName
 * @param {string} [input.caregiverName]
 * @param {Array<{pillName: string, dosageAmount?: string, from: Date, to: Date,
 *   counts: {expected: number, taken: number, delayed: number, skipped: number,
 *   missed: number, unlogged: number}}>} input.medicines
 * @returns {{subject: string, text: string, html: string}}
 */
export function buildCaregiverReport({ patientName, caregiverName, medicines }) {
  const patient = singleLine(patientName) || "A MedRemind user";
  const greetingName = singleLine(caregiverName);
  const greeting = greetingName ? `Hello ${greetingName},` : "Hello,";

  const rows = (medicines || []).map((medicine) => {
    const counts = medicine.counts || {};
    const name = singleLine(medicine.pillName) || "Medicine";
    const dose = singleLine(medicine.dosageAmount, 60);
    return {
      label: dose ? `${name} (${dose})` : name,
      period: `${formatDay(medicine.from)} to ${formatDay(medicine.to)}`,
      expected: counts.expected || 0,
      taken: counts.taken || 0,
      delayed: counts.delayed || 0,
      skipped: counts.skipped || 0,
      // A dose nobody logged by the end of its day counts as missed.
      missed: (counts.missed || 0) + (counts.unlogged || 0),
    };
  });

  const intro = `${patient} added you as their caregiver on MedRemind and agreed to share this medication summary with you.`;
  const stop = `To stop these emails, ask ${patient} to remove you under Settings, Caregiver, in MedRemind.`;
  const disclaimer = "This is an automated summary of what was recorded in the app. It is not medical advice.";

  const subject = `Medication summary for ${patient}`;

  const text = [
    greeting,
    "",
    intro,
    "",
    ...rows.flatMap((row) => [
      row.label,
      `Period: ${row.period}`,
      `Scheduled doses: ${row.expected}`,
      `Taken: ${row.taken}`,
      `Taken late: ${row.delayed}`,
      `Skipped: ${row.skipped}`,
      `Missed: ${row.missed}`,
      "",
    ]),
    stop,
    disclaimer,
  ].join("\n");

  const cell = 'style="padding:8px 10px;border-bottom:1px solid #e5e7eb;text-align:left;"';
  const htmlRows = rows
    .map(
      (row) => `
        <tr>
          <td ${cell}><strong>${escapeHtml(row.label)}</strong><br><span style="color:#6b7280;font-size:12px;">${escapeHtml(row.period)}</span></td>
          <td ${cell}>${row.expected}</td>
          <td ${cell}>${row.taken}</td>
          <td ${cell}>${row.delayed}</td>
          <td ${cell}>${row.skipped}</td>
          <td ${cell}>${row.missed}</td>
        </tr>`
    )
    .join("");

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 640px; margin: auto; padding: 20px; border: 1px solid #ddd; border-radius: 10px; color: #111827;">
      <h2 style="color: #4A90E2; margin-top: 0;">Medication summary</h2>
      <p>${escapeHtml(greeting)}</p>
      <p>${escapeHtml(intro)}</p>
      <table style="width:100%; border-collapse: collapse; font-size: 14px;">
        <thead>
          <tr style="background-color:#f4f4f4;">
            <th ${cell}>Medicine</th>
            <th ${cell}>Scheduled</th>
            <th ${cell}>Taken</th>
            <th ${cell}>Taken late</th>
            <th ${cell}>Skipped</th>
            <th ${cell}>Missed</th>
          </tr>
        </thead>
        <tbody>${htmlRows}
        </tbody>
      </table>
      <p style="font-size: 13px; color: #374151; margin-top: 20px;">${escapeHtml(stop)}</p>
      <p style="font-size: 12px; color: #888;">${escapeHtml(disclaimer)}</p>
    </div>
  `;

  return { subject, text, html };
}

/**
 * Minimal pure-JS PDF 1.4 generator for medication adherence reports.
 * Uses built-in Helvetica / Helvetica-Bold fonts so no external binaries
 * or paid PDF APIs are required.
 */

const PAGE_WIDTH = 595.28; // A4 width in pt
const PAGE_HEIGHT = 841.89; // A4 height in pt
const MARGIN_X = 50;
const TOP_Y = 790;
const BOTTOM_Y = 55;
const MAX_LINE_CHARS = 86;

/** Escapes PDF literal string characters and normalizes to printable ASCII. */
function pdfText(value) {
  return String(value ?? "")
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

/** Word-wraps a string into lines of at most `maxChars` characters. */
function wrapText(text, maxChars = MAX_LINE_CHARS) {
  const clean = String(text ?? "").replace(/\s+/g, " ").trim();
  if (!clean) return [""];
  const words = clean.split(" ");
  const lines = [];
  let current = "";
  for (const word of words) {
    if (!current) {
      current = word.slice(0, maxChars);
    } else if (current.length + 1 + word.length <= maxChars) {
      current += ` ${word}`;
    } else {
      lines.push(current);
      current = word.slice(0, maxChars);
    }
  }
  if (current) lines.push(current);
  return lines;
}

/** Builds PDF content streams for each page from structured drawing ops. */
function buildPageStreams(payload) {
  const pages = [[]];
  let y = TOP_Y;

  const ensureSpace = (needed = 18) => {
    if (y - needed < BOTTOM_Y) {
      pages.push([]);
      y = TOP_Y;
    }
  };

  const addLine = (text, { bold = false, size = 10, gap = 15, indent = 0 } = {}) => {
    const font = bold ? "F2" : "F1";
    const maxChars = Math.max(30, Math.floor((PAGE_WIDTH - MARGIN_X * 2 - indent) / (size * 0.52)));
    for (const line of wrapText(text, maxChars)) {
      ensureSpace(gap);
      pages[pages.length - 1].push(
        `BT /${font} ${size} Tf ${(MARGIN_X + indent).toFixed(2)} ${y.toFixed(2)} Td (${pdfText(line)}) Tj ET`
      );
      y -= gap;
    }
  };

  const addSection = (title) => {
    y -= 6;
    ensureSpace(26);
    addLine(title, { bold: true, size: 12, gap: 18 });
  };

  addLine("MedRemind - Medication Adherence Report", { bold: true, size: 16, gap: 22 });
  addLine(`Generated: ${payload.generationDate}   |   Period: ${payload.reportPeriod}`, { size: 9, gap: 18 });

  addSection("Patient Information");
  addLine(`Name: ${payload.userName}   |   Email: ${payload.userEmail}`);
  addLine(`Age: ${payload.age}   |   Gender: ${payload.gender}   |   Weight: ${payload.weight}   |   Height: ${payload.height}`);

  addSection("Adherence Summary");
  addLine(`Overall Adherence Rate: ${payload.overallAdherenceRate}%`, { bold: true });
  addLine(
    `Scheduled Doses: ${payload.totalScheduledDoses}   |   Taken: ${payload.totalTakenDoses}   |   Missed: ${payload.totalMissedDoses}`
  );

  addSection("Medications");
  const meds = Array.isArray(payload.medications) ? payload.medications : [];
  if (meds.length === 0) {
    addLine("No medications recorded for this account.", { indent: 8 });
  } else {
    for (const med of meds) {
      addLine(
        `- ${med.pillName} (${med.dosageAmount || "N/A"}, ${med.frequency || "N/A"}) - Adherence: ${med.medicationAdherenceRate}%, Missed: ${med.missedDosesCountForPill}`,
        { indent: 8 }
      );
      const desc = String(med.pillDescription || "").trim();
      if (desc) addLine(`Notes: ${desc}`, { size: 9, gap: 13, indent: 18 });
    }
  }

  addSection("Adherence History");
  const history = Array.isArray(payload.adherenceHistory) ? payload.adherenceHistory : [];
  if (history.length === 0) {
    addLine("No dose logs found in this period.", { indent: 8 });
  } else {
    for (const entry of history.slice(0, 80)) {
      addLine(
        `${entry.historyDate}  |  ${entry.historyTime || "N/A"}  |  ${String(entry.historyStatus || "").toUpperCase()}  |  Logged: ${entry.historyTakenAt}`,
        { size: 9, gap: 13, indent: 8 }
      );
    }
    if (history.length > 80) {
      addLine(`...and ${history.length - 80} more entries.`, { size: 9, gap: 13, indent: 8 });
    }
  }

  return pages.map((ops) => ops.join("\n"));
}

/**
 * Generates a valid PDF Buffer from the report payload.
 * @param {object} payload
 * @returns {Buffer}
 */
export function buildReportPdfBuffer(payload) {
  const streams = buildPageStreams(payload);

  // Object layout:
  // 1: Catalog, 2: Pages, 3: Helvetica, 4: Helvetica-Bold,
  // 5..: alternating Page object + Content stream object per page.
  const objects = [];
  const pageIds = [];

  objects.push("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");
  objects.push(""); // placeholder for 2 0 obj (Pages)
  objects.push("3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n");
  objects.push("4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n");

  let nextId = 5;
  for (const streamText of streams) {
    const pageId = nextId++;
    const contentId = nextId++;
    pageIds.push(pageId);

    const streamBytes = Buffer.byteLength(streamText, "latin1");
    objects.push(
      `${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>\nendobj\n`
    );
    objects.push(
      `${contentId} 0 obj\n<< /Length ${streamBytes} >>\nstream\n${streamText}\nendstream\nendobj\n`
    );
  }

  objects[1] = `2 0 obj\n<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>\nendobj\n`;

  const chunks = [Buffer.from("%PDF-1.4\n", "latin1")];
  const offsets = [0];
  let currentOffset = chunks[0].length;

  for (const objStr of objects) {
    offsets.push(currentOffset);
    const buf = Buffer.from(objStr, "latin1");
    chunks.push(buf);
    currentOffset += buf.length;
  }

  const xrefStart = currentOffset;
  const xrefLines = [`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`];
  for (let i = 1; i < offsets.length; i++) {
    xrefLines.push(`${String(offsets[i]).padStart(10, "0")} 00000 n \n`);
  }
  xrefLines.push(
    `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`
  );
  chunks.push(Buffer.from(xrefLines.join(""), "latin1"));

  return Buffer.concat(chunks);
}

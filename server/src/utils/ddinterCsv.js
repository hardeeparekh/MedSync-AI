/**
 * Reads the CSV files published by DDInter 2.0 (https://ddinter2.scbdd.com/download/).
 * Columns: DDInterID_A, Drug_A, DDInterID_B, Drug_B, Level
 * Pure functions, no file or network access.
 */
import { interactionPairKey } from "./drugNames.js";

const LEVELS = new Set(["major", "moderate", "minor", "unknown"]);

/** Splits one CSV line. Fields with a comma are wrapped in double quotes. */
export function parseCsvLine(line) {
  const fields = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (inQuotes) {
      if (char === '"' && line[i + 1] === '"') {
        field += '"';
        i++;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        field += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === ",") {
      fields.push(field);
      field = "";
    } else {
      field += char;
    }
  }
  fields.push(field);
  return fields;
}

/**
 * @param {string} text - the content of one DDInter CSV file
 * @returns {Array<{pairKey: string, drugA: string, drugB: string, level: string}>}
 */
export function parseDdinterCsv(text) {
  const rows = [];
  const lines = String(text ?? "").replace(/^\uFEFF/, "").split(/\r?\n/);

  for (const line of lines) {
    if (!line.trim()) continue;
    const fields = parseCsvLine(line);
    if (fields.length < 5) continue;

    const drugA = fields[1].trim();
    const drugB = fields[3].trim();
    if (!drugA || !drugB || drugA === "Drug_A") continue; // header or incomplete row

    const level = fields[4].trim().toLowerCase();
    rows.push({
      pairKey: interactionPairKey(drugA, drugB),
      drugA,
      drugB,
      level: LEVELS.has(level) ? level : "unknown",
    });
  }
  return rows;
}

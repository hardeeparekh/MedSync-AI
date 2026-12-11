/**
 * Loads the DDInter 2.0 interaction files and stores them in MongoDB.
 * Used by `npm run import:ddinter` (server/scripts/importDdinter.js).
 *
 * DDInter 2.0 data is published under the Creative Commons
 * Attribution-NonCommercial-ShareAlike 4.0 licence
 * (https://ddinter2.scbdd.com/terms/). It is downloaded from DDInter when
 * the import runs and is not part of this repository.
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { parseDdinterCsv } from "../utils/ddinterCsv.js";

export const DDINTER_DOWNLOAD_URL = "https://ddinter2.scbdd.com/static/media/download";

// One file per drug category on https://ddinter2.scbdd.com/download/
export const DDINTER_FILES = ["A", "B", "D", "H", "L", "P", "R", "V"].map(
  (code) => `ddinter_downloads_code_${code}.csv`
);

const DOWNLOAD_TIMEOUT_MS = 2 * 60 * 1000;
const INSERT_BATCH_SIZE = 5000;

async function readFileText(fileName, localFolder) {
  if (localFolder) return readFile(path.join(localFolder, fileName), "utf8");

  const response = await fetch(`${DDINTER_DOWNLOAD_URL}/${fileName}`, {
    signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`Could not download ${fileName}: HTTP ${response.status}`);
  return response.text();
}

/**
 * Every drug pair in the DDInter files, each pair once.
 * @param {{localFolder?: string|null, log?: (line: string) => void}} [options]
 *   localFolder: read the CSV files from this folder instead of downloading them.
 */
export async function loadDdinterPairs({ localFolder = null, log = () => {} } = {}) {
  const pairs = new Map();

  for (const fileName of DDINTER_FILES) {
    const rows = parseDdinterCsv(await readFileText(fileName, localFolder));
    if (rows.length === 0) {
      throw new Error(`${fileName} has no rows. The file format may have changed.`);
    }
    // The same pair appears in the file of each drug's category.
    for (const row of rows) {
      if (!pairs.has(row.pairKey)) pairs.set(row.pairKey, row);
    }
    log(`${fileName}: ${rows.length} rows`);
  }

  return [...pairs.values()];
}

/** Replaces the stored interaction data with `pairs`. Resolves to the number stored. */
export async function replaceDdinterData(Model, pairs) {
  // Nothing is deleted unless there is new data to put in its place.
  if (!Array.isArray(pairs) || pairs.length === 0) {
    throw new Error("No interaction pairs to import.");
  }

  await Model.deleteMany({});
  for (let i = 0; i < pairs.length; i += INSERT_BATCH_SIZE) {
    await Model.insertMany(pairs.slice(i, i + INSERT_BATCH_SIZE), { ordered: false });
  }
  return pairs.length;
}

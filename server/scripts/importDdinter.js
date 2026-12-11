/**
 * Imports the DDInter 2.0 drug interaction data into MongoDB.
 *
 *   npm run import:ddinter                  downloads the files from DDInter
 *   npm run import:ddinter -- <folder>      reads already downloaded CSV files
 *
 * Run it once per database, and again whenever you want fresher data. It
 * replaces what an earlier import stored. Needs MONGO_URI in server/.env.
 */
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";
import mongoose from "mongoose";
import DrugInteraction from "../src/models/DrugInteraction.js";
import { loadDdinterPairs, replaceDdinterData } from "../src/services/ddinterImport.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, "../.env") });

const localFolder = process.argv[2] || null;

try {
  if (!process.env.MONGO_URI) throw new Error("MONGO_URI is not set in server/.env");

  console.log(
    localFolder
      ? `Reading DDInter files from ${localFolder} ...`
      : "Downloading the DDInter 2.0 files from ddinter2.scbdd.com ..."
  );
  const pairs = await loadDdinterPairs({ localFolder, log: (line) => console.log(`  ${line}`) });

  await mongoose.connect(process.env.MONGO_URI);
  await DrugInteraction.init(); // builds the index on pairKey
  const stored = await replaceDdinterData(DrugInteraction, pairs);

  console.log(`Stored ${stored} drug pairs. The interaction check now uses them.`);
  console.log("DDInter 2.0 data: CC BY-NC-SA 4.0 (non-commercial use, credit DDInter).");
} catch (err) {
  console.error("DDInter import failed:", err.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}

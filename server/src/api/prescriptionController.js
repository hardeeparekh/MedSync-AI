import Medication from "../models/medicineModel.js";
import { addMedicineToGoogleCalendar } from "../utils/googleCalendar.js";
import startNotificationScheduler from "../services/reminderScheduler.js";
import { checkDrugInteractions } from "../utils/drugInteractionChecker.js";
import { parseMedicineInput } from "../utils/medicineValidation.js";
import { buildDraftsFromExtraction } from "../utils/prescriptionParser.js";
import { scanPrescriptionWithMeta, ScannerError } from "../services/prescriptionScanner.js";

const MAX_MEDICINES = 20;

/**
 * POST /api/medicine/prescription/scan
 * multipart form, the photo or PDF in the "file" field.
 *
 * Reads the prescription and answers with medicine drafts. Nothing is saved:
 * the user checks the drafts and then calls /prescription/confirm.
 */
export const scanPrescriptionFile = async (req, res) => {
  const startedAt = Date.now();
  try {
    const { extraction, model } = await scanPrescriptionWithMeta(req.file.buffer, req.fileKind);
    const { drafts, doctorName, notes } = buildDraftsFromExtraction(extraction, new Date());

    if (extraction?.is_prescription === false && drafts.length === 0) {
      return res.status(422).json({
        success: false,
        message: "This does not look like a prescription. Please upload a photo or PDF of the prescription.",
      });
    }
    if (drafts.length === 0) {
      return res.status(422).json({
        success: false,
        message: "No medicines could be read. Please try a clearer, well-lit photo.",
      });
    }

    return res.status(200).json({
      success: true,
      model,
      seconds: Math.round((Date.now() - startedAt) / 1000),
      doctorName,
      notes,
      drafts,
    });
  } catch (err) {
    if (err instanceof ScannerError) {
      return res.status(err.status).json({ success: false, message: err.message });
    }
    console.error("[Prescription] Scan failed:", err.message);
    return res.status(500).json({ success: false, message: "Could not read the prescription." });
  } finally {
    // Drop the file from memory as soon as it has been read.
    if (req.file) req.file.buffer = null;
  }
};

/**
 * POST /api/medicine/prescription/confirm
 * body: { medicines: [medication, ...], doctorName? }
 * Each medication has the same fields as the add form; it may carry
 * `overrideInteractionWarning: true` after the user read a warning.
 *
 * Saves the medicines the user kept and sets their reminders. Each one is
 * checked against the user's other medicines first. A major interaction is
 * never saved from here.
 */
export const confirmPrescription = async (req, res) => {
  try {
    const userId = String(req.user.id);
    const { medicines, doctorName } = req.body || {};

    if (!Array.isArray(medicines) || medicines.length === 0) {
      return res.status(400).json({ success: false, message: "Select at least one medicine." });
    }
    if (medicines.length > MAX_MEDICINES) {
      return res.status(400).json({ success: false, message: `At most ${MAX_MEDICINES} medicines at a time.` });
    }
    const doctor = typeof doctorName === "string" ? doctorName.trim().slice(0, 120) : "";

    const existing = await Medication.find({ userId }).select("pillName");
    const knownNames = existing.map((m) => m.pillName);

    const added = [];
    const failed = [];

    for (const [index, input] of medicines.entries()) {
      const parsed = parseMedicineInput(input);
      if (!parsed.ok) {
        failed.push({ index, pillName: input?.pillName || "", error: parsed.message });
        continue;
      }
      const med = parsed.value;

      try {
        if (knownNames.length > 0) {
          const check = await checkDrugInteractions(med.pillName, knownNames);
          const isMajor = check.highestSeverity === "major";
          if (!check.safe && (isMajor || input.overrideInteractionWarning !== true)) {
            failed.push({
              index,
              pillName: med.pillName,
              interactionDetected: true,
              blocked: isMajor,
              highestSeverity: check.highestSeverity,
              interactions: check.interactions,
              error: isMajor
                ? "Major drug interaction. Please consult your doctor before adding this medicine."
                : "Possible drug interaction. Review it and choose to add anyway.",
            });
            continue;
          }
        }

        const doc = new Medication({
          userId,
          ...med,
          originalInstructions: med.pillDescription,
          doctorName: doctor || undefined,
          adherenceHistory: [],
        });
        await doc.save();
        knownNames.push(doc.pillName);

        try {
          await addMedicineToGoogleCalendar(userId, doc);
        } catch (calErr) {
          console.warn("[Prescription] Google Calendar sync skipped:", calErr.message);
        }
        added.push(doc);
      } catch (err) {
        console.error("[Prescription] Could not save a medicine:", err.message);
        failed.push({ index, pillName: med.pillName, error: "Could not save this medicine." });
      }
    }

    // Restart the reminder scheduler so the new doses are included.
    if (added.length > 0) startNotificationScheduler({ user: { id: userId } });

    return res.status(added.length > 0 ? 201 : 409).json({
      success: added.length > 0,
      successCount: added.length,
      added,
      failed,
    });
  } catch (err) {
    console.error("[Prescription] Confirm failed:", err.message);
    return res.status(500).json({ success: false, message: "Server error while saving the medicines." });
  }
};

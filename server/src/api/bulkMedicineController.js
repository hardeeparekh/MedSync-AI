import Medication from "../models/medicineModel.js";
import { addMedicineToGoogleCalendar } from "../utils/googleCalendar.js";
import startNotificationScheduler from "../services/reminderScheduler.js";
import { parseBulkText } from "../utils/medicineParser.js";
import { checkDrugInteractions } from "../utils/drugInteractionChecker.js";

/**
 * POST /api/medicine/bulk
 * body: { text }
 * The user comes from the login token (authMiddleware).
 *
 * Each medicine is checked against the user's other medicines, the same way
 * a single add is. One with an interaction is not saved: it is returned in
 * `failed` so the user can add it from Single Entry and review the warning.
 */

export const bulkAddMedicine = async (req, res) => {
  try {
    const userId = String(req.user.id);
    const { text } = req.body || {};

    if (typeof text !== "string" || !text.trim()) {
      return res.status(400).json({
        success: false,
        message: "Please enter at least one medicine."
      });
    }

    const parsedResult = parseBulkText(text);
    const medicines = Array.isArray(parsedResult) ? parsedResult : (parsedResult?.success || []);

    if (!medicines || medicines.length === 0) {
      return res.status(400).json({ 
        success: false, 
        message: "No valid medication data could be parsed from the text.",
        failed: parsedResult?.failed || []
      });
    }

    const success = [];
    const failed = [...(parsedResult?.failed || [])];

    // Names already on the user's list, plus the ones saved in this request
    const existing = await Medication.find({ userId }).select("pillName");
    const knownNames = existing.map((m) => m.pillName);

    for (const med of medicines) {
      try {
        if (knownNames.length > 0) {
          const interactionResult = await checkDrugInteractions(med.pillName, knownNames);
          if (!interactionResult.safe) {
            const others = [...new Set(interactionResult.interactions.map((i) => i.drug2).filter(Boolean))];
            failed.push({
              line: med.pillDescription,
              // "unknown" means a source names the pair without rating how serious it is
              error: `Not added: ${interactionResult.highestSeverity === "unknown" ? "possible" : interactionResult.highestSeverity} interaction${others.length ? ` with ${others.join(", ")}` : ""}. Add it from Single Entry to review the warning.`,
              interactions: interactionResult.interactions,
            });
            continue;
          }
        }

        const medicineDoc = new Medication({
          userId,
          ...med
        });

        await medicineDoc.save();
        knownNames.push(medicineDoc.pillName);

        // Wrap calendar in try/catch so one calendar failure doesn't stop the whole loop
        try {
          await addMedicineToGoogleCalendar(userId, medicineDoc);
        } catch (calErr) {
          console.error("Google Calendar error during bulk add:", calErr.message);
        }

        success.push(medicineDoc);
      } catch (err) {
        failed.push({ line: med.pillDescription, error: err.message });
      }
    }

    // Restart the reminder scheduler so the new medicines are included
    if (success.length > 0) {
      startNotificationScheduler({ user: { id: userId } });
    }

    res.status(201).json({
      success: true,
      successCount: success.length,
      added: success, // Helpful for frontend preview
      failed
    });

  } catch (err) {
    console.error("Bulk Controller Error:", err);
    res.status(500).json({ success: false, message: "Server error during bulk add" });
  }
};

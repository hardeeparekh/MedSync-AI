import Medication from "../models/medicineModel.js"; // your mongoose model
import User from "../models/User.js";
import { findLogEntry, isScheduledOn, weekdayName } from "../services/adherenceService.js";
import { stockSummary } from "../services/stockService.js";

// "08:30" -> minutes since midnight, for sorting. Unknown times sort last.
function timeToMinutes(timeStr) {
  const [hours, minutes] = String(timeStr || "").split(":").map(Number);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return Number.MAX_SAFE_INTEGER;
  return hours * 60 + minutes;
}

/**
 * POST /api/medicine/today
 * Today's medicines for the signed-in user (from the login token).
 *
 * Each dose's status is read from today's dose log, so a dose taken
 * yesterday shows as pending again today.
 */
export const todaysMedication = async (req, res) => {
  try {
    const userId = String(req.user.id);
    const today = new Date();
    const todayDay = weekdayName(today); // e.g., "Monday"

    // 🌐 Fetch user's preferred language
    let userLanguage = 'en';
    try {
      const user = await User.findById(userId).select('preferredLanguage');
      if (user && user.preferredLanguage) {
        userLanguage = user.preferredLanguage;
      }
    } catch (userError) {
      console.warn("⚠️ Could not fetch user language, defaulting to English:", userError.message);
    }

    // Medicines scheduled on this weekday, inside their start and end dates
    const candidates = await Medication.find({
      userId,
      dosageDays: { $in: [todayDay] },
    });
    const todaysMeds = candidates.filter((med) => isScheduledOn(med, today));

    // Sort by first dose time ascending
    todaysMeds.sort(
      (a, b) => timeToMinutes(a.dosageTimes[0]?.time) - timeToMinutes(b.dosageTimes[0]?.time)
    );

    const localizedMeds = todaysMeds.map((med) => {
      // 🌐 Localize instructions based on user language
      let instructions = med.originalInstructions || med.pillDescription || '';
      if (userLanguage !== 'en' && med.translatedInstructions && med.translatedInstructions[userLanguage]) {
        instructions = med.translatedInstructions[userLanguage];
      }

      const plain = med.toObject();
      plain.dosageTimes = (plain.dosageTimes || []).map((dose) => {
        const logged = findLogEntry(plain, today, dose.time);
        return {
          ...dose,
          status: logged ? logged.entry.status : "pending",
          takenAt: logged ? logged.entry.takenAt : null,
        };
      });

      return {
        ...plain,
        // Doses left, the day they run out, and whether it is time to refill
        ...stockSummary(plain, today),
        displayInstructions: instructions,
        userLanguage,
      };
    });

    return res.status(201).json({
      success: true,
      message: "todays medicine fetched successfully",
      data: localizedMeds,
    });
  } catch (error) {
    console.error("Error in fetching todays medicine", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error while fetching today's medicine",
    });
  }
};

import mongoose from "mongoose";
import Medication from "../models/medicineModel.js";
import { forecastStock, parseStockCount, stockSummary } from "../services/stockService.js";

/**
 * POST /api/medicine/stock
 * Sets how many doses of a medicine the user has, for example after a refill.
 *
 * body: { medId, stockCount }
 *   stockCount: whole number from 0 to 100000, or empty to stop tracking stock
 *
 * The user comes from the login token (authMiddleware).
 */
export const updateMedicineStock = async (req, res) => {
  try {
    const { medId, stockCount } = req.body || {};
    const userId = String(req.user.id);

    if (!medId || !mongoose.isValidObjectId(medId)) {
      return res.status(400).json({ success: false, message: "Missing or invalid medication" });
    }

    const parsed = parseStockCount(stockCount);
    if (!parsed.ok) {
      return res.status(400).json({ success: false, message: parsed.message });
    }

    // Only the owner's medicine can be found.
    const medicine = await Medication.findOne({ _id: medId, userId });
    if (!medicine) {
      return res.status(404).json({ success: false, message: "Medicine not found" });
    }

    const now = new Date();
    medicine.stockCount = parsed.stockCount;
    // The user has just seen this count, so no reminder is sent for it now.
    // A count that is not low clears the flag, and the next shortage is reported.
    medicine.refillReminderSent = forecastStock(medicine, now).lowStock;
    await medicine.save();

    return res.json({
      success: true,
      message: "Stock updated",
      ...stockSummary(medicine, now),
    });
  } catch (err) {
    console.error("Error updating medication stock:", err.message);
    return res.status(500).json({ success: false, message: "Server error while updating stock" });
  }
};

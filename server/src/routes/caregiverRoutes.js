import express from "express";
import User from "../models/User.js";
import authMiddleware from "../middlewares/authMiddleware.js";
import { parseCaregiverInput } from "../utils/caregiverValidation.js";
import {
  RESEND_WAIT_MINUTES,
  applyCaregiverDetails,
  caregiverStatus,
  confirmCaregiver,
  sendCaregiverConfirmation,
} from "../services/caregiverVerification.js";

const router = express.Router();

const SEND_PROBLEMS = {
  too_soon: `A confirmation email was sent a moment ago. You can send another after ${RESEND_WAIT_MINUTES} minutes.`,
  email_not_configured: "Email is not set up on the server, so the confirmation email could not be sent.",
  send_failed: "The confirmation email could not be sent. Try again later.",
};

// POST /api/caregiver/confirm - the caregiver confirms their address
// body: { token } from the link in the confirmation email
//
// Public on purpose: a caregiver has no account. The single-use token from
// the email is what proves the request comes from that address.
router.post("/confirm", async (req, res) => {
  try {
    const result = await confirmCaregiver(req.body?.token);
    if (!result.ok) return res.status(400).json({ success: false, message: result.message });
    return res.status(200).json({ success: true, patientName: result.patientName });
  } catch (err) {
    console.error("Confirm caregiver error:", err.message);
    return res.status(500).json({ success: false, message: "Could not confirm the email address" });
  }
});

// Everything below is for the signed-in user (from the login token).
router.use(authMiddleware);

// GET /api/caregiver - the signed-in user's caregiver details
router.get("/", async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select("caregiver").lean();
    if (!user) return res.status(404).json({ message: "User not found" });
    return res.status(200).json({ caregiver: caregiverStatus(user.caregiver) });
  } catch (err) {
    console.error("Get caregiver error:", err.message);
    return res.status(500).json({ message: "Could not load caregiver details" });
  }
});

// PUT /api/caregiver - set, change or remove the caregiver
// body: { name, email, consent }
//   email empty      -> the caregiver is removed
//   consent false    -> the email is kept but no summaries are sent
// A new address gets a confirmation email. Summaries start once the
// caregiver has confirmed.
router.put("/", async (req, res) => {
  try {
    const parsed = parseCaregiverInput(req.body);
    if (!parsed.ok) return res.status(400).json({ message: parsed.message });

    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ message: "User not found" });

    applyCaregiverDetails(user, parsed.caregiver);
    await user.save();

    const confirmation = await sendCaregiverConfirmation(user);

    return res.status(200).json({
      success: true,
      caregiver: caregiverStatus(user.caregiver),
      confirmationSent: confirmation.sent,
      confirmationProblem: SEND_PROBLEMS[confirmation.reason] || null,
    });
  } catch (err) {
    console.error("Update caregiver error:", err.message);
    return res.status(500).json({ message: "Could not save caregiver details" });
  }
});

// POST /api/caregiver/resend - send the confirmation email again
router.post("/resend", async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ message: "User not found" });

    const confirmation = await sendCaregiverConfirmation(user);
    if (confirmation.sent) {
      return res.status(200).json({ success: true, message: "Confirmation email sent." });
    }
    if (confirmation.reason === "not_needed") {
      return res.status(400).json({ success: false, message: "There is no caregiver waiting to confirm." });
    }
    const status = confirmation.reason === "too_soon" ? 429 : 503;
    return res.status(status).json({ success: false, message: SEND_PROBLEMS[confirmation.reason] });
  } catch (err) {
    console.error("Resend caregiver confirmation error:", err.message);
    return res.status(500).json({ message: "Could not send the confirmation email" });
  }
});

export default router;

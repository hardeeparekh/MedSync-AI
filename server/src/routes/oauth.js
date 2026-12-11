import crypto from "crypto";
import express from "express";
import jwt from "jsonwebtoken";
import { google } from "googleapis";
import { getAuthUrl, getTokens } from "../api/googleAuth.js";
import User from "../models/User.js";
import authMiddleware from "../middlewares/authMiddleware.js";
import { getClientUrl } from "../utils/clientOrigins.js";

const router = express.Router();

/**
 * Linking Google Calendar.
 *
 * 1. The signed-in website asks POST /login-url for the Google consent
 *    address. The address carries a signed `state` that names the user.
 * 2. Google sends the browser back to GET /callback with that state.
 *    The callback trusts the user in the state only when the signature is
 *    valid, so nobody can link a calendar to another person's account.
 */

const STATE_LIFETIME = "10m";

// The state is signed with its own key, derived from JWT_SECRET. A state
// value (it appears in addresses) is therefore never accepted as a login token.
function stateKey() {
  return crypto.createHmac("sha256", String(process.env.JWT_SECRET)).update("google-calendar-link-state").digest("hex");
}

// Step 1: the Google consent address for the signed-in user
router.post("/login-url", authMiddleware, (req, res) => {
  try {
    const state = jwt.sign({ id: String(req.user.id) }, stateKey(), { expiresIn: STATE_LIFETIME });
    return res.json({ success: true, url: getAuthUrl(state) });
  } catch (err) {
    console.error("Could not build the Google sign-in address:", err.message);
    return res.status(500).json({ success: false, message: "Could not start linking Google Calendar" });
  }
});

// The old address took the user id from the link, which let anyone name any
// user. It no longer starts a link.
router.get("/login", (req, res) => {
  res.status(410).json({
    success: false,
    message: "Open the site, sign in, and use Connect Google Calendar.",
  });
});

// Step 2: Google redirects back with a code
router.get("/callback", async (req, res) => {
  const { code, state } = req.query;
  if (!code || !state) {
    return res.status(400).json({ error: "Missing code or state" });
  }

  let userId;
  try {
    userId = jwt.verify(String(state), stateKey()).id;
  } catch {
    return res.status(400).json({ error: "This link has expired. Please connect Google Calendar again." });
  }

  try {
    const tokens = await getTokens(String(code));
    const user = await User.findByIdAndUpdate(userId, { googleTokens: tokens });
    if (!user) {
      return res.status(400).json({ error: "User not found" });
    }

    return res.redirect(`${getClientUrl()}/dashboard?linked=true`);
  } catch (err) {
    console.error("Error linking Google Calendar:", err.message);
    return res.status(500).send("Error linking Google Calendar");
  }
});

// Whether the signed-in user has a calendar linked.
// The user comes from the login token. An id in the address is ignored.
router.get(["/calendar/status", "/calendar/status/:userId"], authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) return res.status(400).json({ linked: false, message: "User not found" });
    if (!user.googleTokens) return res.status(400).json({ linked: false, message: "No Google tokens found" });

    const oauth2Client = new google.auth.OAuth2(
      process.env.GOOGLE_CLIENT_ID,
      process.env.GOOGLE_CLIENT_SECRET,
      process.env.GOOGLE_REDIRECT_URI
    );
    oauth2Client.setCredentials(user.googleTokens);

    const calendar = google.calendar({ version: "v3", auth: oauth2Client });
    const calendars = await calendar.calendarList.list();

    res.json({
      linked: true,
      account: calendars.data.items?.[0]?.summary || "Calendar linked",
    });
  } catch (err) {
    console.error("Calendar check error:", err.message);
    res.status(500).json({ linked: false, message: "Error verifying calendar" });
  }
});

export default router;

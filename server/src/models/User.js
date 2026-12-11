import mongoose from "mongoose";

const userSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  password: { type: String, required: function () { return !this.googleId; } },
  googleId: { type: String, unique: true, sparse: true },
  googleTokens: {
    type: Object,  // stores access_token, refresh_token, expiry_date, etc.
    default: null,
  },
  // Not used yet: the whole app works in one time zone (utils/timeZone.js).
  // Kept for per-user time zones, with India Standard Time as the default.
  timeZone: {
    type: String,
    default: "Asia/Kolkata"
  },
  lastCalendarSync: { 
    type: Date, 
    default: null 
  },
  calendarSyncEnabled: {
    type: Boolean,
    default: false
  },
  isVerified: {
    type: Boolean,
    default: false
  },
  otpCode: {
    type: String,
    default: null
  },
  otpExpiresAt: {
    type: Date,
    default: null
  },
  otpRetryCount: {
    type: Number,
    default: 0
  },
  backupCodes: {
    type: [String],
    default: []
  },

  // Language and readability preferences. The language and preferences
  // controllers read and write these, so they must exist on the schema:
  // Mongoose drops fields it does not know about.
  preferredLanguage: {
    type: String,
    enum: ["en", "hi"],
    default: "en"
  },
  autoTranslateAll: {
    type: Boolean,
    default: false
  },
  showReadabilityScores: {
    type: Boolean,
    default: true
  },
  targetReadingLevel: {
    type: String,
    enum: ["all", "college", "highschool", "middle", "elementary"],
    default: "highschool"
  },

  // Person who receives the medication summary emails.
  // Reports are sent only while `consent` is true.
  caregiver: {
    name: { type: String, trim: true, default: "" },
    email: { type: String, trim: true, lowercase: true, default: "" },
    consent: { type: Boolean, default: false },
    consentAt: { type: Date, default: null },

    // The caregiver confirms the address from a link in an email. Summaries
    // are sent only once this is set.
    verifiedAt: { type: Date, default: null },
    // SHA-256 of the token in that link (the token itself is never stored)
    verifyTokenHash: { type: String, default: null },
    verifyTokenExpiresAt: { type: Date, default: null },
    // When the confirmation email was last sent
    verifySentAt: { type: Date, default: null }
  }
}, { timestamps: true });

export default mongoose.model("User", userSchema);
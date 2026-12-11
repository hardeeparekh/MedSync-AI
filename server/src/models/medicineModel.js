import mongoose from "mongoose";

const DosageTimeSchema = new mongoose.Schema({
  time: { type: String, required: true },         
  remindBefore: { type: String, default: "15m" }, 
  remindAfter: { type: String, default: "30m" },
  status: { type: String, enum: ["pending", "taken", "missed", "delayed", "skipped"], default: "pending" },
  takenAt: { type: Date, default: null },
  lastReminderSentAt: { type: Date, default: null },
  // Set when the user snoozes this dose: the reminder comes again at this time.
  snoozedUntil: { type: Date, default: null }
});



// The dose log: one entry per scheduled dose per day.
// `date` is when the dose was logged (or when it was due, for a missed dose)
// and `time` is the scheduled time ("HH:mm") the entry belongs to.
const AdherenceSchema = new mongoose.Schema({
  date: { type: Date, required: true },
  time: { type: String, required: true },
  status: { type: String, enum: ["taken", "missed", "delayed", "skipped"], required: true },

  // taken / delayed: the user marked the dose as taken
  // skipped: the user chose not to take it
  // missed: the day ended and nobody logged the dose

  takenAt: { type: Date, default: null }
});

const MedicationSchema = new mongoose.Schema({
  userId: { type:String, required: true},  
  pillName: { type: String, required: true },
  pillDescription: { type: String },
  
  dosageDays: [{ type: String }], // e.g. ["Monday","Tuesday"]
  dosageTimes: [DosageTimeSchema], 

  dosageAmount: { type: String },   // e.g. "500mg"
  frequency: { type: String },      // e.g. "2 times a day"
  startDate: { type: Date, required: true },  // date of starting medication
  endDate: { type: Date },    // date of deletion of medication

  originalInstructions: { type: String },
  translatedInstructions: {
    hi: { type: String }
  },

  adherenceHistory: [AdherenceSchema],

  // When the days or times were last edited. Doses of the new schedule are
  // expected only from this moment on, so an edit never adds "missed" doses
  // to days that are already over.
  scheduleChangedAt: { type: Date, default: null },

  // Days between summary emails to the caregiver for this medicine.
  caregiverReportDays: { type: Number, default: 7, min: 1, max: 90 },
  // Start of the day the last summary was sent. Null until the first one.
  lastCaregiverReportAt: { type: Date, default: null },

  // Doses the user has left. Each dose marked taken uses one.
  // Null means stock is not tracked for this medicine.
  stockCount: { type: Number, default: null, min: 0 },
  // True once the "runs out within 5 days" reminder went out for the current
  // shortage. Cleared when the stock is no longer low.
  refillReminderSent: { type: Boolean, default: false },

}, { timestamps: true });

export default mongoose.model("Medication", MedicationSchema);

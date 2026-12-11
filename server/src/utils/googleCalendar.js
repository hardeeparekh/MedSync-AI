import { google } from "googleapis";
import User from "../models/User.js";
import { getAppTimeZone } from "./timeZone.js";

// The private event property that holds the medicine's id.
// The manual sync (api/calendarSyncController.js) writes the same property.
export const MEDICINE_ID_PROPERTY = 'medremind-medication-id';

/** The Google Calendar client of a user, or null when no calendar is linked. */
async function calendarForUser(userId) {
  if (!userId) return null;
  const user = await User.findById(userId);
  if (!user?.googleTokens) return null;

  const oauth2Client = new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    process.env.GOOGLE_REDIRECT_URI
  );
  oauth2Client.setCredentials(user.googleTokens);
  return google.calendar({ version: "v3", auth: oauth2Client });
}

/**
 * Deletes the calendar events of one medicine (the ones this app created and
 * marked with the medicine's id). Does nothing when no calendar is linked.
 *
 * @returns {Promise<{connected: boolean, removed: number}>}
 */
export const removeMedicineFromGoogleCalendar = async (userId, medicineId) => {
  const calendar = await calendarForUser(userId);
  if (!calendar || !medicineId) return { connected: Boolean(calendar), removed: 0 };

  // Find them all first, then delete: a recurring event is listed once and
  // deleting it removes the whole series.
  const eventIds = [];
  let pageToken;
  for (let page = 0; page < 20; page++) {
    const response = await calendar.events.list({
      calendarId: "primary",
      privateExtendedProperty: `${MEDICINE_ID_PROPERTY}=${String(medicineId)}`,
      showDeleted: false,
      singleEvents: false,
      maxResults: 250,
      pageToken,
    });
    for (const event of response.data.items || []) {
      if (event.id) eventIds.push(event.id);
    }
    pageToken = response.data.nextPageToken;
    if (!pageToken) break;
  }

  let removed = 0;
  for (const eventId of eventIds) {
    try {
      await calendar.events.delete({ calendarId: "primary", eventId });
      removed += 1;
    } catch (error) {
      // 404 and 410: the event is already gone
      const status = error?.code || error?.response?.status;
      if (status !== 404 && status !== 410) {
        console.error("[Google Calendar] Could not delete an event:", error.message);
      }
    }
  }
  return { connected: true, removed };
};

/**
 * After a medicine was edited: replaces its calendar events with events for
 * the new schedule. Does nothing when no calendar is linked.
 *
 * @returns {Promise<{connected: boolean, removed: number, eventsCreated: number}>}
 */
export const updateMedicineInGoogleCalendar = async (userId, medicine) => {
  const { connected, removed } = await removeMedicineFromGoogleCalendar(userId, medicine?._id);
  if (!connected) return { connected: false, removed: 0, eventsCreated: 0 };

  const added = await addMedicineToGoogleCalendar(userId, medicine);
  return { connected: true, removed, eventsCreated: added.eventsCreated };
};

export const addMedicineToGoogleCalendar = async (userId, medicine) => {
  try {
    // Validate input parameters
    if (!userId) {
      console.warn("[Google Calendar] No userId provided for calendar sync");
      throw new Error("User ID is required for Google Calendar sync");
    }

    if (!medicine) {
      console.warn("[Google Calendar] No medicine object provided");
      throw new Error("Medicine object is required for calendar sync");
    }

    // Validate required medicine properties
    if (!medicine.pillName || !medicine.dosageTimes || !Array.isArray(medicine.dosageTimes) || medicine.dosageTimes.length === 0) {
      throw new Error("Medicine must have pillName and at least one dosageTime");
    }

    if (!medicine.startDate) {
      throw new Error("Medicine must have a startDate");
    }

    const user = await User.findById(userId);
    if (!user) {
      console.warn(`[Google Calendar] User ${userId} not found in database`);
      throw new Error(`User ${userId} not found`);
    }

    if (!user?.googleTokens) {
      console.warn(`[Google Calendar] User ${userId} has no Google tokens stored. Please reconnect Google Calendar.`);
      throw new Error("Google Calendar not connected. Please authenticate first.");
    }
    const oauth2Client = new google.auth.OAuth2(
      process.env.GOOGLE_CLIENT_ID,
      process.env.GOOGLE_CLIENT_SECRET,
      process.env.GOOGLE_REDIRECT_URI
    );

    oauth2Client.setCredentials(user.googleTokens);

    const calendar = google.calendar({ version: "v3", auth: oauth2Client });

    let eventCount = 0;
    // Add each dose as a separate recurring event
    for (const dose of medicine.dosageTimes) {
      const [hour, minute] = dose.time.split(":").map(Number);
      let startDateTime = new Date(medicine.startDate);
      startDateTime.setHours(hour, minute);

      const endDateTime = new Date(startDateTime);
      endDateTime.setMinutes(endDateTime.getMinutes() + 15); // default duration

      // Build recurrence rule
      let recurrence = ['RRULE:FREQ=DAILY']; // Default to daily
      
      // If specific days are selected, use weekly recurrence
      if (medicine.dosageDays && medicine.dosageDays.length > 0 && medicine.dosageDays.length < 7) {
        const dayMap = {
          'Monday': 'MO', 'Tuesday': 'TU', 'Wednesday': 'WE', 
          'Thursday': 'TH', 'Friday': 'FR', 'Saturday': 'SA', 'Sunday': 'SU'
        };
        const dayNumbers = {
          'Monday': 1, 'Tuesday': 2, 'Wednesday': 3, 
          'Thursday': 4, 'Friday': 5, 'Saturday': 6, 'Sunday': 0
        };
        
        const byDay = medicine.dosageDays
          .map(day => dayMap[day])
          .filter(Boolean)
          .join(',');
        
        if (byDay) {
          recurrence = [`RRULE:FREQ=WEEKLY;BYDAY=${byDay}`];
          
          // Adjust start date to first occurrence of selected day
          const selectedDayNumbers = medicine.dosageDays.map(day => dayNumbers[day]);
          const currentDayOfWeek = startDateTime.getDay();
          
          // Find next occurrence of one of the selected days
          let daysToAdd = 0;
          for (let i = 1; i <= 7; i++) {
            const checkDay = (currentDayOfWeek + i) % 7;
            if (selectedDayNumbers.includes(checkDay)) {
              daysToAdd = i;
              break;
            }
          }
          
          // If today is already a selected day, use today; otherwise move to next occurrence
          if (!selectedDayNumbers.includes(currentDayOfWeek) && daysToAdd > 0) {
            // Use setDate() to properly handle DST transitions
            startDateTime.setDate(startDateTime.getDate() + daysToAdd);
            // Recalculate end time based on the adjusted start date
            endDateTime.setTime(startDateTime.getTime() + 15 * 60 * 1000);
          }
        }
      }
      
      // Add end date if it exists and is not empty.
      // The end date is a Date on a saved medicine and can be text from a form.
      const hasEndDate = medicine.endDate instanceof Date
        ? !Number.isNaN(medicine.endDate.getTime())
        : typeof medicine.endDate === 'string' && medicine.endDate.trim() !== '';
      if (hasEndDate) {
        try {
          const endDate = new Date(medicine.endDate);
          // Set to end of day in UTC and format as RFC 5545 datetime (YYYYMMDDTHHMMSSZ)
          endDate.setUTCHours(23, 59, 59, 0);
          const endDateUtcStr = endDate
            .toISOString()               // e.g. "2025-01-03T23:59:59.000Z"
            .split('.')[0]              // "2025-01-03T23:59:59"
            .replace(/[-:]/g, '') + 'Z'; // "20250103T235959Z"
          recurrence = recurrence.map(rule => {
            if (rule.includes('FREQ=WEEKLY')) {
              return rule + `;UNTIL=${endDateUtcStr}`;
            } else if (rule.includes('FREQ=DAILY')) {
              return rule + `;UNTIL=${endDateUtcStr}`;
            }
            return rule;
          });
        } catch (dateError) {
          console.warn(`[Google Calendar] Invalid end date format: ${medicine.endDate}`);
        }
      }

      try {
        // The event repeats in the app's time zone, the same zone the dose
        // times and reminders use. With another zone here, a weekly dose
        // early in the morning could land on the wrong weekday.
        const userTimeZone = getAppTimeZone();
        
        await calendar.events.insert({
          calendarId: "primary",
          resource: {
            summary: `Take ${medicine.pillName}`,
            description: medicine.pillDescription || "",
            start: { 
              dateTime: startDateTime.toISOString(),
              timeZone: userTimeZone
            },
            end: { 
              dateTime: endDateTime.toISOString(),
              timeZone: userTimeZone
            },
            recurrence: recurrence,
            reminders: {
              useDefault: false,
              overrides: [{ method: "popup", minutes: 5 }], // reminder 5 min before
            },
            // Marks the event as belonging to this medicine, so it can be
            // found again when the medicine is edited or deleted.
            extendedProperties: {
              private: {
                [MEDICINE_ID_PROPERTY]: String(medicine._id),
                'medremind-sync': 'true',
              },
            },
          },
        });
        eventCount++;
      } catch (eventError) {
        console.error(`[Google Calendar] Failed to create event for ${medicine.pillName} at ${dose.time}:`, eventError.message);
        // Collect error but continue with next dose
      }
    }
    
    if (eventCount === 0) {
      throw new Error("Failed to create any events for this medication");
    }
    
    return { success: true, eventsCreated: eventCount, medicineId: medicine._id };

  } catch (error) {
    console.error(`[Google Calendar] Sync failed for medicine ${medicine?.pillName || 'unknown'}:`, error.message);
    throw error; // Re-throw so caller knows sync failed
  }
};
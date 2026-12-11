# 💊 MedSync AI

An AI-powered medication adherence and health companion designed to help patients take the right medication on time, understand their medical reports, and manage their health safely.

---

## ❗ Problem

Medication non-adherence and misunderstood health information are major barriers to effective treatment:

- **Missed or mismanaged doses:** Patients juggling multiple prescriptions often struggle to remember schedules, dosages, and timing.
- **Hidden drug conflicts:** Taking multiple medications without automated conflict checks increases the risk of harmful drug interactions.
- **Complex medical jargon:** Lab reports and prescription instructions are often written at a reading level that is difficult for patients to understand.
- **Language barriers:** Non-native speakers frequently receive critical dosage directions and medical summaries only in English.
- **Connectivity gaps:** Many health apps stop working reliably when users lose internet access.

---

## 💡 Solution

**MedSync AI** brings medication tracking, safety checks, AI assistance, and accessible health communication together in one full-stack platform:

- It centralizes daily medication schedules, streaks, and real-time reminders (including Google Calendar sync) so patients stay consistent.
- It automatically screens medications for potential drug interactions and provides AI health agents for guided Q&A.
- It parses uploaded medical reports into clear insights, scores their readability, and lets users chat directly with their report data.
- It translates medication instructions and report analyses between **English** and **Hindi** while preserving clinical terminology, and continues queuing actions offline until the connection returns.

---

## ✨ Features

### Medication Management & Adherence
- **Daily Schedule & Dashboard:** View today's medications, mark doses taken, and monitor adherence stats and streaks.
- **Medication CRUD & Bulk Input:** Add, update, and manage prescriptions individually or in bulk.
- **Drug Interaction Checker:** Automatically flags potential interactions between medications.
- **Real-Time Notifications & Reminders:** Instant in-app alerts via Socket.IO along with automated email reminders.
- **Google Calendar Sync:** Push medication schedules directly to Google Calendar via OAuth2.

### AI Health & Report Intelligence
- **AI Health Agents:** Multi-agent chat for medication questions, general health guidance, personal health context, and triage support.
- **Medical Report Analysis:** Upload PDF reports to extract structured, AI-driven summaries and insights.
- **Interactive Report Chat:** Ask follow-up questions grounded in your analyzed medical reports.

### Multilingual & Accessibility
- **Multilingual Support (`en`, `hi`):** Switch UI language and auto-translate medication instructions, report analyses, and AI chats between English and Hindi with medical terminology preservation.
- **Readability Checker:** Evaluates medical text using Flesch-Kincaid / Flesch Reading Ease scores, displays color-coded difficulty indicators, and suggests simplifications.
- **Customizable Preferences:** Configure preferred language, auto-translation, readability badge visibility, and target reading level.

### History & Reminders
- **Dose History Calendar:** A month view of what was taken, skipped and missed on each day, for all medicines or one.
- **Edit, Delete & Snooze:** Change a medicine's schedule, delete it, or snooze a reminder for 5 to 60 minutes.
- **Reminders Survive a Restart:** Today's reminders are rebuilt from the database when the server starts.

### Reliability & Security
- **Deployment:** Settings are read from the environment. See [DEPLOY.md](DEPLOY.md) for hosting on free services.
- **Offline Support & Sync:** Local offline database and action queue that automatically sync changes once back online.
- **Authentication & Health Profile:** JWT authentication, Google OAuth login, OTP verification, and dedicated user health profiles.

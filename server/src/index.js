import express from "express";
import dotenv from "dotenv";
import path from "path";
import cors from "cors";
import mongoose from "mongoose";
import { createServer } from "http";
import { Server } from "socket.io";
import jwt from "jsonwebtoken";
import MedicineRoutes from './routes/medicineRoutes.js';
import authRoutes from "../src/routes/auth.js";
import { startReminderJobs } from "./services/reminderScheduler.js";
import { getAllowedOrigins } from "./utils/clientOrigins.js";
import { applyDefaultTimeZone } from "./utils/timeZone.js";
import notificationRoutes from "./routes/notificationRoutes.js";
import healthRoutes from "./routes/healthRoutes.js"
import agentsRoutes from "./routes/agentsRoutes.js";
import calendarSyncRoutes from "./routes/calendarSyncRoutes.js";
import reportRoutes from "./routes/reportRoutes.js";
import translationRoutes from "./routes/translationRoutes.js";
import languageRoutes from "./routes/languageRoutes.js";
import preferencesRoutes from "./routes/preferencesRoutes.js";
import oauthRoutes from "./routes/oauth.js";
import analyticsRoutes from "./routes/analytics.js";
import caregiverRoutes from "./routes/caregiverRoutes.js";
import { calculateStreakDays } from "./api/streakController.js";
import authMiddleware from "./middlewares/authMiddleware.js";
import { startAdherenceJobs } from "./services/caregiverReportService.js";
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.join(__dirname, '../.env') });

// Dose times, reminders and the end of a day are read in one time zone:
// India Standard Time, unless TZ names another zone. This runs before any
// date is read, so a host that runs in UTC needs no extra setting.
const appTimeZone = applyDefaultTimeZone();

const app = express();
const httpServer = createServer(app);

// The website addresses that may call this server. Set CLIENT_ORIGINS on a
// host (comma-separated). Without it, only local development is allowed.
const allowedOrigins = getAllowedOrigins();

// Initialize Socket.IO with CORS settings
const io = new Server(httpServer, {
  cors: {
    origin: allowedOrigins,
    methods: ['GET', 'POST'],
    credentials: true
  }
});

// ── Socket.IO JWT auth middleware ──────────────────────────────────────────
// Runs before every connection; rejects sockets with missing/invalid tokens.
io.use((socket, next) => {
  try {
    // Client sends token via auth object (preferred) or query param (fallback)
    const token =
      socket.handshake.auth?.token ||
      socket.handshake.query?.token;

    if (!token || token === "null" || token === "undefined" || token.trim() === "") {
      return next(new Error("Authentication token missing"));
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    socket.user = decoded; // available in all event handlers as socket.user
    next();
  } catch (err) {
    if (err.name === "TokenExpiredError") {
      return next(new Error("Token expired"));
    }
    return next(new Error("Invalid token"));
  }
});

// Make io instance available globally for notification controller
global.io = io;

app.use(cors({
  origin: allowedOrigins,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: true,
}));
app.use(express.json());

app.use("/api/agents", agentsRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/notification", notificationRoutes);
app.use("/api/medicine", MedicineRoutes);
app.use("/api/health", healthRoutes);
app.use("/api/oauth", oauthRoutes);
app.use("/api/calendar", calendarSyncRoutes);
app.use("/api/report", reportRoutes);
app.use("/api/translate", translationRoutes);
app.use("/api/languages", languageRoutes);
app.use("/api/preferences", preferencesRoutes);
app.use("/api/analytics", analyticsRoutes);
app.use("/api/caregiver", caregiverRoutes);
// The streak is read for the signed-in user (from the login token).
app.post("/api/streak", authMiddleware, calculateStreakDays);
app.post("/api/medicine/streak", authMiddleware, calculateStreakDays);

// Test route
app.get("/", (req, res) => {
  res.send("Backend is running...");
});

// Health check for the hosting platform: 200 once the database is connected.
// It reports nothing about the data.
app.get("/healthz", (req, res) => {
  const databaseReady = mongoose.connection.readyState === 1;
  res.status(databaseReady ? 200 : 503).json({ ok: databaseReady });
});

// Listen on this machine only unless HOST says otherwise. On a hosting
// platform or in a container that must accept outside traffic, set
// HOST=0.0.0.0 in the environment.
const HOST = process.env.HOST || "127.0.0.1";
const PORT = process.env.PORT || 8080;

const start = async () => {
  // Stop with a clear message when a required setting is missing, so a
  // hosting platform shows the reason instead of a server that never answers.
  for (const name of ["MONGO_URI", "JWT_SECRET"]) {
    if (!process.env[name]) {
      console.error(`Missing setting: ${name}. Add it to server/.env or to the host's variables.`);
      process.exit(1);
    }
  }

  await mongoose.connect(process.env.MONGO_URI)
    .then(() => {
      httpServer.listen(PORT, HOST, () => {
        console.log(`Server running on http://${HOST}:${PORT}`);
        console.log("WebSocket server initialized");
      });

      console.log(`Allowed website origins: ${allowedOrigins.join(", ")}`);
      // Dose times are read in this time zone (India Standard Time unless TZ is set).
      console.log(`Time zone: ${appTimeZone}, now ${new Date().toString()}`);

      // Marks missed doses and sends caregiver summaries: now, then hourly.
      startAdherenceJobs();

      // Dose reminders for every user: now, and again when a new day begins.
      // This is what brings the reminders back after a restart.
      startReminderJobs();
    })
    .catch(err => {
      // Without the database nothing works: exit so the host restarts the server.
      console.error("Could not start the server:", err.message);
      process.exit(1);
    });

  // Socket.IO connection handling
  io.on('connection', (socket) => {
    console.log('Client connected:', socket.id, '| user:', socket.user?.id);

    // Join user to their personal room for targeted notifications.
    // The room is always the signed-in user's own (from the verified token),
    // whatever id the client sends.
    socket.on('join-user', () => {
      const userId = socket.user?.id;
      if (!userId) return;
      socket.join(`user-${userId}`);
      console.log(`User ${userId} joined their notification room`);
    });

    socket.on('disconnect', () => {
      console.log('Client disconnected:', socket.id);
    });
  });
};

start();
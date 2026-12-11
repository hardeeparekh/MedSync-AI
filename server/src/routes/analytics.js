import express from "express";
import { getUserAnalytics } from "../api/analyticsController.js";
import authMiddleware from "../middlewares/authMiddleware.js";

const router = express.Router();

// Analytics are read for the signed-in user (from the login token).
router.use(authMiddleware);

router.get("/", getUserAnalytics);
// Kept for older links. The id must match the signed-in user.
router.get("/:userId", getUserAnalytics);

export default router;

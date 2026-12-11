import express from "express";
import { translate, getSupportedLanguages } from "../api/translationController.js";
import authMiddleware from "../middlewares/authMiddleware.js";

const router = express.Router();

// Translating uses the translation or AI service's free allowance, so it is
// for signed-in users only. The site sends the login token with these calls.
// Translate single text or batch (if texts[] is provided)
router.post("/", authMiddleware, translate);
router.post("/batch", authMiddleware, translate);

// Supported languages: public, the language switcher needs it before sign-in
router.get("/supported", getSupportedLanguages);

export default router;

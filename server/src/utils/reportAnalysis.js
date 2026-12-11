import express from "express";
import mongoose from "mongoose";
import pdfParse from "pdf-parse";
import dotenv from "dotenv";
import { createChatModel, messageText } from "./aiModel.js";
import Report from "./../models/ReportModel.js";
import User from "./../models/User.js";
import translationService from "../services/translationService.js";
import readabilityChecker from "./readabilityChecker.js";
import path from "path";
import fs from "fs";

dotenv.config();

const app = express();
app.use(express.json());

// The AI service (Gemini or Groq) and its models are chosen in aiModel.js.
// The Groq model this file used before was shut down by Groq on July 17, 2026.
const model = createChatModel("main");

// Deletes the temporary upload. Safe to call more than once.
const removeUploadedFile = (file) => {
  if (!file || !file.path) return;
  try {
    fs.unlinkSync(file.path);
  } catch (err) {
    if (err.code !== "ENOENT") console.warn("Could not delete uploaded file:", err.message);
  }
};

// Route 1️⃣: Upload PDF and analyze it
// Needs authMiddleware and the upload middleware in front of it.
export const generateAnalysis = async (req, res) => {
  try {
    // The report belongs to the signed-in user (from the login token).
    const userId = String(req.user.id);

    if (!req.file) {
      return res.status(400).json({ error: "No file uploaded" });
    }

    const looksLikePdf =
      req.file.mimetype === "application/pdf" || /\.pdf$/i.test(req.file.originalname || "");
    if (!looksLikePdf) {
      return res.status(400).json({ error: "Please upload a PDF file." });
    }

    const dataBuffer = await pdfParse(fs.readFileSync(req.file.path));
    const extractedText = dataBuffer.text;

    const prompt = `
Your are a health report analyser. User provide a health report to you and you need to analyse the report and generate the crisp analysis of the report that contain the import all the numeric values and also make sure if some values is less or higher than usual than tell him alert and suggest the solution to improve that condition.
And if the report contain any logs then analyse the logs and find the pettern and mention that pattern in the analysis. Also if there is some medicines with same pattern than also inculde this all the pattens in one or two sentences.

If provided report is not related to health then tell him that this is not any health report so please provide the health report and not analyse that non-health report.Do not provide unnecessary thingd like name age etc just give consise and crisp analysis like report conclusion critical conditons and suugestions according the condition. Try to consise the report in at max two peregraph so give importance to the critical observations 

Make sure your analysis is crisp and concise so that user can grasp all the important things and improvements in a simple and short way.

Report Text:
${extractedText}
`;

    const response = await model.invoke(prompt);
    const analysisText = messageText(response);

    // Determine languages and translate if needed
    const originalLanguage = await translationService.detectLanguage(extractedText || analysisText);
    const targetLanguage = await resolveTargetLanguage(userId, req.query.language || req.body?.language);
    let translatedAnalysis = null;

    if (targetLanguage && targetLanguage !== originalLanguage) {
      // translateText resolves to { success, translatedText, ... }: keep only the text, and only when it worked
      const translation = await translationService.translateText(analysisText, targetLanguage, "medical");
      translatedAnalysis = translation.success ? translation.translatedText : null;
    }

    // Readability score for the original analysis
    const readabilityScore = readabilityChecker.analyzeReadability(analysisText, originalLanguage || "en");

    const newReport = new Report({
      filename: req.file.originalname,
      reportText: extractedText,
      analysis: analysisText,
      translatedAnalysis: translatedAnalysis ? { [targetLanguage]: translatedAnalysis } : undefined,
      originalLanguage: originalLanguage || "en",
      readabilityScore,
      userId,
    });

    const savedReport = await newReport.save();

    res.status(201).json({
      message: "Health Report Analyzed and Saved Successfully",
      reportId: savedReport._id, // Send back the ID of the new document
      analysis: savedReport.analysis,
      translatedAnalysis: translatedAnalysis || undefined,
      readabilityScore,
      language: targetLanguage || originalLanguage || "en",
    });
  } catch (err) {
    console.error("Error analyzing report:", err.message);
    res.status(500).json({ error: "Error analyzing report" });
  } finally {
    // The upload is only needed to read its text.
    removeUploadedFile(req.file);
  }
};


// Route 2️⃣: Chat with the uploaded report
// Needs authMiddleware in front of it. Only the owner's report is found.
export const pdfQ = async (req, res) => {
  try {
    const { question, reportId } = req.body || {};

    if (typeof question !== "string" || !question.trim()) {
      return res.status(400).json({ error: "A question is required." });
    }
    if (!reportId || !mongoose.isValidObjectId(reportId)) {
      return res.status(400).json({ error: "A valid report is required." });
    }

    const report = await Report.findOne({ _id: reportId, userId: String(req.user.id) });
    if (!report) {
      return res.status(404).json({ error: "Report not found" });
    }

    const chatPrompt = `
    You are a helpful AI assistant analyzing a medical report.
    make sure answer is consise and answer is to the point and at mex in two to three lines so that it not become the hectic to undertand.
    Also make answer related to health domain related. If user ask other than health related question then tell him thah that is out of my domain and give answer from the given document text. Not mention who are you just solve the user query.
    Answer the question based on the report below.
    
    Report:
    ${report.reportText}
    Report Analysis:
    ${report.analysis}
    
    Question:
    ${question}
    `;
    
    const response = await model.invoke(chatPrompt);
    
    res.json({
      reply: messageText(response),
    });
  } catch (err) {
    console.error("Error answering report question:", err.message);
    res.status(500).json({ error: "Error answering the question" });
  }
};

// Route 3️⃣: Translate stored analysis by report id and target language
// Needs authMiddleware in front of it. Only the owner's report is found.
export const translateReportAnalysis = async (req, res) => {
  try {
    const { id, language } = req.params;
    const targetLang = language;

    if (!targetLang) {
      return res.status(400).json({ error: "Target language is required" });
    }
    if (!mongoose.isValidObjectId(id)) {
      return res.status(404).json({ error: "Report not found" });
    }

    const report = await Report.findOne({ _id: id, userId: String(req.user.id) });
    if (!report) {
      return res.status(404).json({ error: "Report not found" });
    }

    // If already translated and cached
    if (report.translatedAnalysis) {
      if (report.translatedAnalysis.get && report.translatedAnalysis.get(targetLang)) {
        return res.status(200).json({
          reportId: id,
          translatedAnalysis: report.translatedAnalysis.get(targetLang),
          language: targetLang,
        });
      }
      if (!report.translatedAnalysis.get && report.translatedAnalysis[targetLang]) {
        return res.status(200).json({
          reportId: id,
          translatedAnalysis: report.translatedAnalysis[targetLang],
          language: targetLang,
        });
      }
    }

    // translateText resolves to { success, translatedText, ... }; a failed one returns the English text, which must not be saved as the translation
    const translation = await translationService.translateText(report.analysis, targetLang, "medical");
    if (!translation.success) {
      return res.status(502).json({ error: "Could not translate the report right now. Please try again." });
    }
    const translatedText = translation.translatedText;

    // Persist translation
    if (report.translatedAnalysis && report.translatedAnalysis.set) {
      report.translatedAnalysis.set(targetLang, translatedText);
    } else {
      const update = report.translatedAnalysis || {};
      update[targetLang] = translatedText;
      report.translatedAnalysis = update;
    }

    await report.save();

    res.status(200).json({
      reportId: id,
      translatedAnalysis: translatedText,
      language: targetLang,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Error translating report analysis" });
  }
};

// Route 4️⃣: Get readability for a stored report
// Needs authMiddleware in front of it. Only the owner's report is found.
export const getReportReadability = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(404).json({ error: "Report not found" });
    }
    const report = await Report.findOne({ _id: id, userId: String(req.user.id) });

    if (!report) {
      return res.status(404).json({ error: "Report not found" });
    }

    const language = report.originalLanguage || "en";
    const readability = report.readabilityScore || readabilityChecker.analyzeReadability(report.analysis, language);

    // Persist if it was missing
    if (!report.readabilityScore) {
      report.readabilityScore = readability;
      await report.save();
    }

    res.status(200).json({
      reportId: id,
      readabilityScore: readability,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Error fetching readability score" });
  }
};

// Helper: resolve target language from request or user preference
const resolveTargetLanguage = async (userId, requestedLanguage) => {
  if (requestedLanguage) return requestedLanguage;
  if (!userId) return null;
  const user = await User.findById(userId).lean();
  return user?.preferredLanguage || null;
};


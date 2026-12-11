import express from 'express';
import generateReport from '../api/reportController.js';
import { generateAnalysis, pdfQ, translateReportAnalysis, getReportReadability } from '../utils/reportAnalysis.js';
import authMiddleware from '../middlewares/authMiddleware.js';
import { uploadReportFile } from '../middlewares/reportUpload.js';

const router = express.Router();

// Reports hold health information: every route needs a login token and
// works only on the signed-in user's own data.
router.use(authMiddleware);

// Generate adherence report PDF
router.post('/', generateReport);

// Analyze uploaded report (multipart form, PDF in the "file" field)
router.post('/analyze', uploadReportFile, generateAnalysis);

// Chat with a stored report
router.post('/chat', pdfQ);

// Translate stored report analysis
router.get('/:id/translate/:language', translateReportAnalysis);

// Readability for stored report analysis
router.get('/:id/readability', getReportReadability);

export default router;

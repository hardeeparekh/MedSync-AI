import express from 'express';
import medical_model_modelCall  from '../utils/medical_model.js';
import emergency_model_modelCall  from '../utils/emergency_model.js';
import medicine_model_modelCall  from '../utils/medicine_model.js';
import personal_health_model_modelCall  from '../utils/personal_health_model.js';
import Report from '../models/ReportModel.js';

import {generateAnalysis, pdfQ} from '../utils/reportAnalysis.js'
import authMiddleware from '../middlewares/authMiddleware.js';
import bindAuthenticatedUser from '../middlewares/bindAuthenticatedUser.js';
import { uploadReportFile } from '../middlewares/reportUpload.js';
const router = express.Router();

// The agents read the user's medicines, reports and past conversations, so
// every route needs a login token.
router.use(authMiddleware);

// The agent handlers read `user.id` from the body. bindAuthenticatedUser
// replaces it with the id from the token.
router.post('/medical', bindAuthenticatedUser, medical_model_modelCall);
router.post('/emergency', bindAuthenticatedUser, emergency_model_modelCall);
router.post('/medicine', bindAuthenticatedUser, medicine_model_modelCall);
router.post('/personal-health', bindAuthenticatedUser, personal_health_model_modelCall);

router.post("/upload", uploadReportFile, generateAnalysis);
router.post("/chat", pdfQ);

// The signed-in user's analyzed reports
router.post('/reports', async (req, res) => {
    try {
        const reports = await Report.find({ userId: String(req.user.id) });
        res.json({ reports });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

export default router;

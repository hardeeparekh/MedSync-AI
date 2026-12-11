import express from 'express';
import { addMedication, checkInteractions } from '../api/addMedicineController.js';
import { todaysMedication } from '../api/todaysMedicineController.js';
import { medicineStatus } from '../api/statusMedicineController.js';
import { updateMedicineStock } from '../api/stockMedicineController.js';
import { bulkAddMedicine } from '../api/bulkMedicineController.js';
import { getAdherenceStats } from '../api/streakController.js';
import { getDoseCalendar } from '../api/calendarMedicineController.js';
import { deleteMedication, getMedicine, listMedicines, updateMedication } from '../api/manageMedicineController.js';
import authMiddleware from '../middlewares/authMiddleware.js';
import { uploadPrescriptionFile } from '../middlewares/prescriptionUpload.js';
import { scanPrescriptionFile, confirmPrescription } from '../api/prescriptionController.js';

const router = express.Router();

// Every medicine route needs a login token. The user is derived from the
// JWT, not from the request body.
router.use(authMiddleware);

router.post('/add', addMedication);
router.post('/bulk', bulkAddMedicine);
router.post('/today', todaysMedication);
router.post('/status', medicineStatus);

// Set the doses left, for example after a refill (body: { medId, stockCount })
router.post('/stock', updateMedicineStock);

// Adherence figures for the last N days (body: { days }, default 30)
router.post('/stats', getAdherenceStats);

router.post('/check-interactions', checkInteractions);

// Every medicine of the user, the ones not scheduled today included
router.get('/list', listMedicines);

// Dose history day by day (query: from, to as YYYY-MM-DD, optional medId)
router.get('/calendar', getDoseCalendar);

// Scan a prescription photo or PDF (multipart, "file" field). Answers with
// medicine drafts for the user to check; nothing is saved.
router.post('/prescription/scan', uploadPrescriptionFile, scanPrescriptionFile);
// Save the checked drafts and set their reminders (body: { medicines, doctorName })
router.post('/prescription/confirm', confirmPrescription);

// Read, edit or delete one medicine. These come last so that the fixed
// paths above are never read as an id.
router.get('/:id', getMedicine);
router.put('/:id', updateMedication);
router.delete('/:id', deleteMedication);

export default router;

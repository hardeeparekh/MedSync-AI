import crypto from 'crypto';
import NodeCache from 'node-cache';
import User from '../models/User.js';
import HealthProfile from '../models/HealthProfile.js';
import Medication from '../models/medicineModel.js';
import axios from 'axios';
import { buildReportPdfBuffer } from '../utils/pdfReportBuilder.js';

const reportCache = new NodeCache({ stdTTL: 900, checkperiod: 120 }); // 15 min TTL
const FILE_ID_PATTERN = /^[a-f0-9]{48}$/;

const formatAdherenceHistory = async (allMedi, startDate, endDate) => {
    const historyLog = [];
    allMedi.forEach(med => {
        med.adherenceHistory.forEach(h=>{
            const historyDate = new Date(h.date);
            if(historyDate>=startDate && historyDate<=endDate){
                historyLog.push({
                    historyDate: historyDate.toDateString(),
                    historyTime: h.time,
                    historyStatus: h.status,
                    historyTakenAt: h.takenAt ? new Date(h.takenAt).toLocaleString() : 'N/A',
                });
            }
        });
    });

    return historyLog.sort((a, b) => new Date(a.historyDate) - new Date(b.historyDate));
}

const calculateReportMetrics = async (allMedi, startDate, endDate) => {
    let totalScheduledDoses = 0;
    let totalTakenDoses = 0;

    //call and check the condition for each medi
    const medicationPerformance = allMedi.map(med => {
        const relavantHistory = med.adherenceHistory.filter(h => {
            const historyDate = new Date(h.date);
            return historyDate >= startDate && historyDate <= endDate;
        });

        const scheduled = relavantHistory.length;
        const taken = relavantHistory.filter(h => h.status === 'taken').length;
        const missed = scheduled - taken;

        totalScheduledDoses += scheduled;
        totalTakenDoses += taken;

        return{
            pillName: med.pillName,
            pillDescription: med.pillDescription || ' ',
            dosageAmount: med.dosageAmount,
            frequency: med.frequency,
            medicationAdherenceRate: scheduled>0 ? Math.round((taken / scheduled) * 100) : 100,
            missedDosesCountForPill: missed,
        }
    })

    const totalMissedDoses = totalScheduledDoses - totalTakenDoses;
    const overallAdherenceRate = totalScheduledDoses > 0 ? Math.round((totalTakenDoses / totalScheduledDoses) * 100) : 100;

    return{
        overallAdherenceRate,
        totalScheduledDoses,
        totalTakenDoses,
        totalMissedDoses,
        medications: medicationPerformance, //detailed report of each medi in the array form 
    }
}

const getUserAndHealthData = async (userId) => {
    const user = await User.findById(userId).lean();

    const profile = await HealthProfile.findOne({user: userId}).lean();

    if (!user) {
        throw new Error("User not found");
    }

    return{
        userName: user.name,
        userEmail: user.email,
        age: profile?.age || 'N/A',
        gender: profile?.gender || 'N/A',
        weight: profile?.weight ? `${profile.weight} kg` : 'N/A', //add formate
        height: profile?.height ? `${profile.height} cm` : 'N/A',
    };
}


const generateReport = async (req, res) => {
    try{
        // The user comes from the login token (authMiddleware), never from the body.
        const userId = String(req.user.id);
        const requestedPeriod = Number.parseInt(req.body?.periodInDays, 10);
        // time period for which we generate the report (1 to 365 days, default 30)
        const periodInDays = Number.isFinite(requestedPeriod) ? Math.min(365, Math.max(1, requestedPeriod)) : 30;

        const startDate = new Date();
        const endDate = new Date();
        startDate.setDate(endDate.getDate()-periodInDays);

        const allMedi = await Medication.find({userId}).lean();
        const patientInfo = await getUserAndHealthData(userId);

        const reportMatrix = await calculateReportMetrics(allMedi, startDate, endDate);
        const adherenceHistory = await formatAdherenceHistory(allMedi, startDate, endDate);

        const JsonPayload = {
            ...patientInfo,
            reportPeriod: `${startDate.toLocaleDateString()} - ${endDate.toLocaleDateString()}`,
            generationDate: endDate.toLocaleDateString(),
            ...reportMatrix,
            adherenceHistory,
        };

        const reportApiKey = (process.env.REPORT_API || '').trim();
        const hasExternalReportApi = Boolean(reportApiKey) && !/^your_/i.test(reportApiKey);

        let downloadUrl;
        if (hasExternalReportApi) {
            const apiUrl = 'https://rest.apitemplate.io/v2/create-pdf';
            const response = await axios.post(apiUrl, JsonPayload, {
                headers: {
                    'X-API-KEY': reportApiKey,
                },
                params: {
                    template_id: process.env.REPORT_TEMPLATE_ID,
                    export_type: 'json',
                }
            });

            downloadUrl = response.data.download_url;
            if (!downloadUrl) {
                console.error("PDF generation succeeded but no download_url was returned.", response.data);
                throw new Error("Failed to retrieve PDF download link.");
            }
        } else {
            const pdfBuffer = buildReportPdfBuffer(JsonPayload);
            const fileId = crypto.randomBytes(24).toString('hex');
            reportCache.set(fileId, pdfBuffer);
            const forwardedProto = req.get('x-forwarded-proto')?.split(',')[0]?.trim();
            const protocol = forwardedProto || req.protocol;
            downloadUrl = `${protocol}://${req.get('host')}/api/report/download/${fileId}`;
        }

        res.status(200).json({
            success: true,
            message: "Report generated successfully!",
            downloadUrl: downloadUrl
        })

    }catch(err){
        console.error("Error generating report:", err.response ? err.response.data : err.message);
        res.status(500).json({ success: false, message: "Server error while generating report" });
    }
}

export const downloadGeneratedReport = (req, res) => {
    const { fileId } = req.params;
    if (!FILE_ID_PATTERN.test(String(fileId || ''))) {
        return res.status(400).json({ success: false, message: "Invalid report ID" });
    }

    const pdfBuffer = reportCache.get(fileId);
    if (!pdfBuffer) {
        return res.status(404).json({ success: false, message: "Report expired or not found" });
    }

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="medremind-report.pdf"');
    res.setHeader('Content-Length', pdfBuffer.length);
    return res.send(pdfBuffer);
};

export default generateReport;
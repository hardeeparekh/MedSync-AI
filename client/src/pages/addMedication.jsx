import React, { useState, useEffect } from 'react';
import {
  Plus, Trash2, Clock, Pill, Calendar, Check, ArrowLeft,
  Sparkles, AlertCircle, Save, RotateCcw, Copy, Languages
} from 'lucide-react';
import { useMedicine } from '../context/medicationContext';
import { useNotification } from '../context/notificationContext';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useLanguage } from '../hooks/useTranslation.js';
import BulkMedicineInput from '../components/BulkMedicineInput';
import PrescriptionScanner from '../components/PrescriptionScanner';
import Button from '../components/Button';
import Loader from '../components/Loader';
import InteractionWarning from '../components/InteractionWarning';


// An empty form
const blankMedication = () => ({
  pillName: "",
  pillDescription: "",
  dosageDays: [],
  dosageTimes: [],
  dosageAmount: "",
  frequency: "",
  startDate: new Date().toISOString().split('T')[0],
  endDate: "",
  caregiverReportDays: 7,
  stockCount: ""
});

// A stored date ("2026-01-07T00:00:00.000Z") as the "2026-01-07" a date field needs
const toDateField = (value) => (value ? String(value).slice(0, 10) : "");

/**
 * Adds a medicine, or edits one when the address has ?edit=<medicine id>.
 */
export default function MedicationEntryForm() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const editId = searchParams.get('edit');
  const isEditing = Boolean(editId);
  const { sendNotification } = useNotification();
  const { medication, setMedication, addMedication, getMedicine, updateMedication } = useMedicine();
  const { translateText, supportedLanguages } = useLanguage();
  const [editLoading, setEditLoading] = useState(isEditing);
  const [editError, setEditError] = useState("");

  const [currentTime, setCurrentTime] = useState({
    time: "",
    remindBefore: "15m",
    remindAfter: "30m"
  });
  const [showJson, setShowJson] = useState(false);
  const [translationPreviews, setTranslationPreviews] = useState({});
  const [isTranslating, setIsTranslating] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false); 
  // Drug interaction details from the server, shown in a warning before saving
  const [interaction, setInteraction] = useState(null);
  const weekDays = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  const reminderOptions = ["5m", "10m", "15m", "30m", "1h"];
  const [mode, setMode] = useState(() => localStorage.getItem("medMode") || "single");
  useEffect(() => {
    localStorage.setItem("medMode", mode);
  }, [mode]);

  // Edit mode: fill the form with the medicine. The form is emptied again
  // when the page is left, so "Add" never opens with another medicine in it.
  useEffect(() => {
    if (!isEditing) return undefined;

    let cancelled = false;
    setEditLoading(true);
    setEditError("");

    getMedicine(editId)
      .then((result) => {
        if (cancelled) return;
        if (!result) {
          setEditError("Please log in again to edit this medicine.");
        } else if (result.offline) {
          setEditError("You are offline. Editing a medicine needs a connection.");
        } else if (!result.ok || !result.data?.data) {
          setEditError(result.data?.message || "Could not load this medicine.");
        } else {
          const med = result.data.data;
          setMedication({
            pillName: med.pillName || "",
            pillDescription: med.pillDescription || "",
            dosageDays: Array.isArray(med.dosageDays) ? med.dosageDays : [],
            dosageTimes: (med.dosageTimes || []).map((dose) => ({
              time: dose.time,
              remindBefore: dose.remindBefore || "15m",
              remindAfter: dose.remindAfter || "30m"
            })),
            dosageAmount: med.dosageAmount || "",
            frequency: med.frequency || "",
            startDate: toDateField(med.startDate),
            endDate: toDateField(med.endDate),
            caregiverReportDays: med.caregiverReportDays ?? 7,
            stockCount: Number.isInteger(med.stockCount) ? String(med.stockCount) : ""
          });
        }
      })
      .catch((error) => {
        console.error('Error loading the medicine:', error);
        if (!cancelled) setEditError("Could not reach the server. Please try again.");
      })
      .finally(() => {
        if (!cancelled) setEditLoading(false);
      });

    return () => {
      cancelled = true;
      setMedication(blankMedication());
    };
  }, [isEditing, editId, getMedicine, setMedication]);

  // In edit mode the form is always the single entry form
  const activeMode = isEditing ? "single" : mode;
  // 🌐 Debounced translation preview
  useEffect(() => {
    if (!medication.pillDescription || medication.pillDescription.trim().length === 0) {
      setTranslationPreviews({});
      return;
    }

    const delayTimer = setTimeout(async () => {
      setIsTranslating(true);
      try {
        const previews = {};
        for (const lang of supportedLanguages.filter(l => l.code !== 'en')) {
          const translated = await translateText(medication.pillDescription, lang.code, 'medication');
          previews[lang.code] = translated;
        }
        setTranslationPreviews(previews);
      } catch (error) {
        console.error('Translation preview error:', error);
      } finally {
        setIsTranslating(false);
      }
    }, 1000); // 1 second debounce

    return () => clearTimeout(delayTimer);
  }, [medication.pillDescription]);

  const handleInputChange = (field, value) => {
    setMedication(prev => ({ ...prev, [field]: value }));
  };

  const handleDayToggle = (day) => {
    setMedication(prev => ({
      ...prev,
      dosageDays: prev.dosageDays.includes(day)
        ? prev.dosageDays.filter(d => d !== day)
        : [...prev.dosageDays, day]
    }));
  };

  const addDosageTime = () => {
    if (!currentTime.time) { alert("Please select a time"); return; }
    if (medication.dosageTimes.some(dose => dose.time === currentTime.time)) {
      alert(`The dosage time ${currentTime.time} is already on the list`);
      return;
    }
    const newTime = { ...currentTime, status: "pending", takenAt: null };
    setMedication(prev => ({ ...prev, dosageTimes: [...prev.dosageTimes, newTime] }));
    setCurrentTime({ time: "", remindBefore: "15m", remindAfter: "30m" });
  };

  const removeDosageTime = (index) => {
    setMedication(prev => ({
      ...prev,
      dosageTimes: prev.dosageTimes.filter((_, i) => i !== index)
    }));
  };

  // Doses in stock as typed. Empty means stock is not tracked.
  const stockText = String(medication.stockCount ?? "").trim();

  const getFinalObject = () => ({

    pillName: medication.pillName,
    pillDescription: medication.pillDescription,
    dosageDays: medication.dosageDays,
    dosageTimes: medication.dosageTimes,
    dosageAmount: medication.dosageAmount,
    frequency: medication.frequency,
    startDate: new Date(medication.startDate),
    endDate: medication.endDate ? new Date(medication.endDate) : null,
    caregiverReportDays: Number(medication.caregiverReportDays) || 7,
    stockCount: stockText === "" ? null : Number(stockText),
    adherenceHistory: []
  });

  // Saves the medication. `overrideInteractionWarning` is true only after
  // the user has read the drug interaction warning and chosen to continue.
  const submitMedication = async (overrideInteractionWarning = false) => {
    setIsSubmitting(true);
    try {
      const result = isEditing
        ? await updateMedication(
          editId,
          {
            pillName: medication.pillName,
            pillDescription: medication.pillDescription,
            dosageDays: medication.dosageDays,
            dosageTimes: medication.dosageTimes.map(dose => ({
              time: dose.time,
              remindBefore: dose.remindBefore,
              remindAfter: dose.remindAfter
            })),
            dosageAmount: medication.dosageAmount,
            frequency: medication.frequency,
            startDate: medication.startDate,
            endDate: medication.endDate || null,
            caregiverReportDays: Number(medication.caregiverReportDays) || 7,
            stockCount: stockText === "" ? null : Number(stockText)
          },
          { overrideInteractionWarning }
        )
        : await addMedication({ overrideInteractionWarning });

      if (!result) {
        alert(isEditing ? "Please log in again to edit this medication." : "Please log in again to add a medication.");
        return;
      }

      if (result.offline) {
        setInteraction(null);
        if (isEditing) {
          // An edit is not kept for later: it could overwrite newer changes.
          alert("You are offline. Save your changes when you are back online.");
          return;
        }
        alert("You are offline. The medication is saved on this device and will be sent when you are back online.");
        setMedication(blankMedication());
        navigate('/dashboard');
        return;
      }

      // The server found an interaction with a medicine already on the list
      if (result.status === 409 && result.data?.interactionDetected) {
        setInteraction(result.data);
        return;
      }

      if (!result.ok) {
        alert(result.data?.message || "Could not save the medication. Please try again.");
        return;
      }

      setInteraction(null);

      if (isEditing) {
        // Leaving the page empties the form (see the edit effect above)
        navigate('/medications');
        return;
      }

      setShowJson(true);
      // Navigate back to dashboard after successful submission.
      // The form is emptied so the next "Add" starts blank.
      setTimeout(() => {
        setMedication(blankMedication());
        navigate('/dashboard');
      }, 2000);
    } catch (error) {
      console.error('Error saving medication:', error);
      alert("Could not reach the server. Please check your connection and try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = async () => {
    if (!medication.pillName) {
      alert("Please enter pill name");
      return;
    }
    if (medication.dosageDays.length === 0) {
      alert("Please select at least one day");
      return;
    }
    if (medication.dosageTimes.length === 0) {
      alert("Please add at least one dosage time");
      return;
    }
    const reportDays = Number(medication.caregiverReportDays ?? 7);
    if (!Number.isInteger(reportDays) || reportDays < 1 || reportDays > 90) {
      alert("Caregiver report interval must be a whole number of days from 1 to 90");
      return;
    }
    if (stockText !== "") {
      const stock = Number(stockText);
      if (!Number.isInteger(stock) || stock < 0 || stock > 100000) {
        alert("Doses in stock must be a whole number from 0 to 100000, or left empty");
        return;
      }
    }

    await submitMedication(false);
  };

  const resetForm = () => {
    setMedication(blankMedication());
    setShowJson(false);
    setInteraction(null);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <div className="max-w-4xl mx-auto p-6 space-y-6">

        {/* Header */}
        <header className="flex items-center justify-between">
          <div className="flex items-center space-x-4">
            <button
              onClick={() => navigate(isEditing ? "/medications" : "/dashboard")}
              aria-label="Back"
              className="p-3 bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900 rounded-xl shadow-sm transition-colors group"
            >
              <ArrowLeft className="w-6 h-6 group-hover:-translate-x-1 transition-transform" />
            </button>
            <div>
              <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">
                {isEditing ? "Edit Medication" : "Add New Medication"}
              </h1>
              <p className="text-slate-500">
                {isEditing ? "Change the schedule or details. The dose history is kept." : "Create a new medication schedule"}
              </p>
            </div>
          </div>

          {/* Mode Toggle (adding only) */}
          <div className={`flex flex-wrap gap-2 mb-6 ${isEditing ? 'hidden' : ''}`}>
            <button
              onClick={() => setMode("single")}
              className={`px-4 py-2 rounded-xl text-sm font-medium transition-colors ${
                mode === "single"
                  ? "bg-teal-600 text-white shadow-sm"
                  : "bg-white border border-slate-300 text-slate-700 hover:bg-slate-50"
              }`}
            >
              Single Entry
            </button>

            <button
              onClick={() => setMode("bulk")}
              className={`px-4 py-2 rounded-xl text-sm font-medium transition-colors ${
                mode === "bulk"
                  ? "bg-teal-600 text-white shadow-sm"
                  : "bg-white border border-slate-300 text-slate-700 hover:bg-slate-50"
              }`}
            >
              Bulk Add (AI)
            </button>

            <button
              onClick={() => setMode("scan")}
              className={`px-4 py-2 rounded-xl text-sm font-medium transition-colors ${
                mode === "scan"
                  ? "bg-teal-600 text-white shadow-sm"
                  : "bg-white border border-slate-300 text-slate-700 hover:bg-slate-50"
              }`}
            >
              Scan Prescription
            </button>
          </div>

          <div className="flex items-center space-x-3">
            <div className="w-12 h-12 bg-teal-50 rounded-xl flex items-center justify-center">
              <Pill className="w-6 h-6 text-teal-600" />
            </div>
          </div>
        </header>

        {/* Edit mode: loading, or the reason the medicine could not be loaded */}
        {isEditing && editLoading && (
          <div className="flex items-center justify-center py-12">
            <Loader size="lg" color="orange" />
          </div>
        )}
        {isEditing && editError && (
          <div role="alert" className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-3">
            {editError}
          </div>
        )}

        {/* Main Form Card */}
        {activeMode === "single" && !(isEditing && (editLoading || editError)) && (
        <div className="bg-white rounded-2xl p-6 sm:p-8 border border-slate-200 shadow-sm space-y-8">


          {/* Pill Name */}
          <div>
            <label className="flex items-center gap-2 text-sm font-medium text-slate-700 mb-2">
              <Pill size={18} />
              Pill Name <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={medication.pillName}
              onChange={e => handleInputChange('pillName', e.target.value)}
              placeholder="e.g., Aspirin, Metformin"
              className="w-full px-4 py-3 bg-white border border-slate-300 text-slate-900 placeholder:text-slate-400 rounded-xl focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 transition"
            />
          </div>

          {/* Description */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              Description
            </label>
            <textarea
              value={medication.pillDescription}
              onChange={e => handleInputChange('pillDescription', e.target.value)}
              rows={3}
              placeholder="Notes about this medication..."
              className="w-full px-4 py-3 bg-white border border-slate-300 text-slate-900 placeholder:text-slate-400 rounded-xl focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 transition resize-none"
            />

            {/* 🌐 Translation Preview */}
            {medication.pillDescription && medication.pillDescription.trim().length > 0 && (
              <div className="mt-3 space-y-2">
                <div className="flex items-center gap-2 text-sky-700 text-sm">
                  <Languages className="w-4 h-4" />
                  <span className="font-medium">Translation Preview</span>
                  {isTranslating && (
                    <div className="flex items-center gap-1">
                      <Loader size="sm" color="blue" />
                      <span className="text-xs text-slate-500">translating...</span>
                    </div>
                  )}
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {supportedLanguages.filter(l => l.code !== 'en').map(lang => (
                    <div
                      key={lang.code}
                      className="bg-sky-50 rounded-xl p-3 border border-sky-200"
                    >
                      <div className="flex items-center gap-2 mb-2">
                        <span className="text-xs font-medium text-sky-700">{lang.nativeName}</span>
                        <span className="text-xs text-slate-500">({lang.code.toUpperCase()})</span>
                      </div>
                      <div className="text-sm text-slate-700">
                        {isTranslating ? (
                          <div className="h-4 w-24 bg-slate-200 rounded animate-pulse"></div>
                        ) : (
                          typeof translationPreviews[lang.code] === 'object'
                            ? (translationPreviews[lang.code]?.translatedText || medication.pillDescription)
                            : (translationPreviews[lang.code] || medication.pillDescription)
                        )}
                      </div>
                    </div>
                  ))}
                </div>
                <p className="text-xs text-slate-500 italic">
                  ℹ️ Translations will be automatically saved when you create the medication
                </p>
              </div>
            )}
          </div>

          {/* Dosage Amount & Frequency */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Dosage Amount
              </label>
              <input
                type="text"
                value={medication.dosageAmount}
                onChange={e => handleInputChange('dosageAmount', e.target.value)}
                placeholder="e.g., 500mg, 2 tablets"
                className="w-full px-4 py-3 bg-white border border-slate-300 text-slate-900 placeholder:text-slate-400 rounded-xl focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 transition"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Frequency
              </label>
              <input
                type="text"
                value={medication.frequency}
                onChange={e => handleInputChange('frequency', e.target.value)}
                placeholder="e.g., 2 times a day"
                className="w-full px-4 py-3 bg-white border border-slate-300 text-slate-900 placeholder:text-slate-400 rounded-xl focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 transition"
              />
            </div>
          </div>

          {/* Days Selection */}
          <div>
            <label className="flex items-center gap-2 text-sm font-medium text-slate-700 mb-3">
              <Calendar size={18} />
              Select Days <span className="text-red-500">*</span>
            </label>
            <div className="flex flex-wrap gap-2">
              {weekDays.map(day => (
                <button
                  key={day}
                  onClick={() => handleDayToggle(day)}
                  className={`px-4 py-2 rounded-xl text-sm font-medium transition-colors duration-200 ${medication.dosageDays.includes(day)
                      ? 'bg-teal-600 text-white shadow-sm'
                      : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-50'
                    }`}
                >
                  {day.slice(0, 3)}
                </button>
              ))}
            </div>
          </div>

          {/* Dosage Times */}
          <div>
            <label className="flex items-center gap-2 text-sm font-medium text-slate-700 mb-3">
              <Clock size={18} />
              Dosage Times <span className="text-red-500">*</span>
            </label>

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 mb-4 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Time</label>
                  <input
                    type="time"
                    value={currentTime.time}
                    onChange={e => setCurrentTime(prev => ({ ...prev, time: e.target.value }))}
                    className="w-full px-3 py-2 bg-white border border-slate-300 text-slate-900 rounded-xl focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Remind Before</label>
                  <select
                    value={currentTime.remindBefore}
                    onChange={e => setCurrentTime(prev => ({ ...prev, remindBefore: e.target.value }))}
                    className="w-full px-3 py-2 bg-white border border-slate-300 text-slate-900 rounded-xl focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20"
                  >
                    {reminderOptions.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Remind After</label>
                  <select
                    value={currentTime.remindAfter}
                    onChange={e => setCurrentTime(prev => ({ ...prev, remindAfter: e.target.value }))}
                    className="w-full px-3 py-2 bg-white border border-slate-300 text-slate-900 rounded-xl focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20"
                  >
                    {reminderOptions.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                  </select>
                </div>
              </div>

              <button
                onClick={addDosageTime}
                className="w-full py-2.5 bg-white border border-teal-300 text-teal-700 font-medium rounded-xl flex items-center justify-center gap-2 hover:bg-teal-50 transition-colors"
              >
                <Plus size={20} /> Add Time
              </button>
            </div>

            {medication.dosageTimes.length > 0 && (
              <div className="space-y-2">
                {medication.dosageTimes.map((time, index) => (
                  <div
                    key={index}
                    className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between gap-4"
                  >
                    <div className="text-slate-600">
                      <span className="font-semibold text-slate-900">{time.time}</span>
                      <span className="text-sm ml-3">Before: {time.remindBefore} | After: {time.remindAfter}</span>
                    </div>
                    <button
                      onClick={() => removeDosageTime(index)}
                      className="text-red-600 hover:bg-red-50 p-2 rounded-lg transition-colors"
                    >
                      <Trash2 size={18} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Start & End Dates */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Start Date <span className="text-red-500">*</span>
              </label>
              <input
                type="date"
                value={medication.startDate}
                onChange={e => handleInputChange('startDate', e.target.value)}
                className="w-full px-4 py-3 bg-white border border-slate-300 text-slate-900 rounded-xl focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                End Date (Optional)
              </label>
              <input
                type="date"
                value={medication.endDate}
                onChange={e => handleInputChange('endDate', e.target.value)}
                className="w-full px-4 py-3 bg-white border border-slate-300 text-slate-900 rounded-xl focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20"
              />
            </div>
          </div>

          {/* Caregiver report interval */}
          <div>
            <label htmlFor="caregiverReportDays" className="block text-sm font-medium text-slate-700 mb-2">
              Caregiver report every (days)
            </label>
            <input
              id="caregiverReportDays"
              type="number"
              min={1}
              max={90}
              step={1}
              value={medication.caregiverReportDays ?? 7}
              onChange={e => handleInputChange('caregiverReportDays', e.target.value)}
              className="w-full md:w-1/2 px-4 py-3 bg-white border border-slate-300 text-slate-900 placeholder:text-slate-400 rounded-xl focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 transition-colors"
            />
            <p className="text-slate-500 text-sm mt-2">
              How often your caregiver gets an email with the doses taken, skipped and missed for this medicine.
              The default is 7 days. Nothing is sent unless you added a caregiver and agreed to share
              (at sign up, or under Settings).
            </p>
          </div>

          {/* Doses in stock */}
          <div>
            <label htmlFor="stockCount" className="block text-sm font-medium text-slate-700 mb-2">
              Doses in stock (optional)
            </label>
            <input
              id="stockCount"
              type="number"
              min={0}
              max={100000}
              step={1}
              value={medication.stockCount ?? ""}
              onChange={e => handleInputChange('stockCount', e.target.value)}
              placeholder="e.g., 30"
              className="w-full md:w-1/2 px-4 py-3 bg-white border border-slate-300 text-slate-900 placeholder:text-slate-400 rounded-xl focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 transition-colors"
            />
            <p className="text-slate-500 text-sm mt-2">
              How many doses you have now. Each dose you mark as taken uses one, and you get a refill
              reminder 5 days before they run out. Leave it empty if you do not want stock tracked.
            </p>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-col sm:flex-row gap-3 pt-4">
            <button
            onClick={handleSubmit}
            disabled={isSubmitting}
            className={`flex-1 py-3.5 font-semibold text-base text-white rounded-xl flex items-center justify-center gap-2 transition-colors shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/40 ${
              isSubmitting
                ? "bg-teal-600 opacity-50 cursor-not-allowed"
                : "bg-teal-600 hover:bg-teal-700"
            }`}
          >
            <Check size={24} />
            {isSubmitting
              ? (isEditing ? "Saving..." : "Submitting...")
              : (isEditing ? "Save Changes" : "Create Medication Entry")}
          </button>
            {isEditing ? (
              <button
                onClick={() => navigate('/medications')}
                className="px-8 py-3.5 bg-white border border-slate-300 text-slate-700 font-medium rounded-xl hover:bg-slate-50 transition-colors"
              >
                Cancel
              </button>
            ) : (
              <button
                onClick={resetForm}
                className="px-8 py-3.5 bg-white border border-slate-300 text-slate-700 font-medium rounded-xl hover:bg-slate-50 transition-colors"
              >
                Reset
              </button>
            )}
          </div>
        </div>
        )}

        {activeMode === "scan" && (
          <div className="bg-white rounded-2xl p-6 sm:p-8 border border-slate-200 shadow-sm">
            <PrescriptionScanner />
          </div>
        )}

        {activeMode === "bulk" && (
          <div className="bg-white rounded-2xl p-6 sm:p-8 border border-slate-200 shadow-sm">
            <BulkMedicineInput />
          </div>
        )}


        {/* JSON Preview */}
        {showJson && (
          <div className="mt-8 bg-white rounded-2xl p-6 border border-slate-200 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-slate-900">✨ Final Medication Object</h3>
              <button
                onClick={() => {
                  navigator.clipboard.writeText(JSON.stringify(getFinalObject(), null, 2));
                  alert("Copied!");
                }}
                className="px-4 py-2 bg-teal-600 text-white font-medium rounded-xl hover:bg-teal-700 transition-colors shadow-sm"
              >
                Copy JSON
              </button>
            </div>
            <pre className="text-slate-800 text-sm overflow-x-auto bg-slate-50 border border-slate-200 p-4 rounded-xl">
              {JSON.stringify(getFinalObject(), null, 2)}
            </pre>
            <div className="mt-4 p-4 bg-amber-50 border border-amber-200 rounded-xl">
              <p className="text-amber-700 text-sm">
                📝 <strong>Ready to use!</strong> Copy this object and send it to backend/context.
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Drug interaction warning: shown when the server refuses the save */}
      {interaction && (
        <InteractionWarning
          interactions={interaction.interactions || []}
          highestSeverity={interaction.highestSeverity}
          blocked={interaction.blocked === true}
          onCancel={() => setInteraction(null)}
          onOverride={() => {
            setInteraction(null);
            submitMedication(true);
          }}
        />
      )}
    </div>
  );
}
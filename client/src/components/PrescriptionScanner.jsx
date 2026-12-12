import React, { useState } from "react";
import { Camera, FileText, Upload, Trash2, Plus, AlertTriangle, CheckCircle, XCircle, Clock } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { API_BASE_URL } from "../config.js";
import Loader from "./Loader";

const ACCEPT = ".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp";
const MAX_BYTES = 10 * 1024 * 1024;
const WEEK_DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

const readToken = () => {
  const token = localStorage.getItem("token");
  return token && token !== "null" && token !== "undefined" && token.trim() !== "" ? token : null;
};

async function readJson(res) {
  try {
    return await res.json();
  } catch {
    return {};
  }
}

/**
 * Upload a prescription photo or PDF. A model on the server reads the
 * medicines; the user checks the list and then sets the reminders.
 */
export default function PrescriptionScanner() {
  const navigate = useNavigate();
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [scanning, setScanning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [scan, setScan] = useState(null); // { doctorName, notes, seconds, model }
  const [drafts, setDrafts] = useState([]);
  const [result, setResult] = useState(null);

  const chooseFile = (event) => {
    const chosen = event.target.files?.[0];
    event.target.value = "";
    if (!chosen) return;
    if (chosen.size > MAX_BYTES) {
      setError("The file is larger than 10 MB.");
      return;
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(chosen);
    setPreviewUrl(chosen.type.startsWith("image/") ? URL.createObjectURL(chosen) : "");
    setError("");
    setScan(null);
    setDrafts([]);
    setResult(null);
  };

  const runScan = async () => {
    const token = readToken();
    if (!token) {
      setError("Please log in again.");
      return;
    }
    if (!file) return;
    setScanning(true);
    setError("");
    setResult(null);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch(`${API_BASE_URL}/api/medicine/prescription/scan`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: form,
      });
      const data = await readJson(res);
      if (!res.ok || !data.success) {
        setError(data.message || `Could not read the prescription (HTTP ${res.status}).`);
        return;
      }
      setScan({ doctorName: data.doctorName || "", notes: data.notes || "", seconds: data.seconds, model: data.model });
      setDrafts(data.drafts.map((d, i) => ({ ...d, key: i, override: false })));
    } catch {
      setError("Could not reach the server. Please check your connection.");
    } finally {
      setScanning(false);
    }
  };

  const updateDraft = (key, changes) =>
    setDrafts((list) => list.map((d) => (d.key === key ? { ...d, ...changes } : d)));

  const updateMed = (key, field, value) =>
    setDrafts((list) =>
      list.map((d) => (d.key === key ? { ...d, medication: { ...d.medication, [field]: value } } : d))
    );

  const setTimes = (key, dosageTimes) => {
    const sorted = [...dosageTimes].sort((a, b) => a.time.localeCompare(b.time));
    setDrafts((list) =>
      list.map((d) =>
        d.key === key
          ? {
              ...d,
              medication: {
                ...d.medication,
                dosageTimes: sorted,
                frequency: sorted.length === 1 ? "1 time a day" : `${sorted.length} times a day`,
              },
            }
          : d
      )
    );
  };

  const selected = drafts.filter((d) => d.include);

  const confirm = async () => {
    const token = readToken();
    if (!token) {
      setError("Please log in again.");
      return;
    }
    for (const d of selected) {
      if (!d.medication.pillName.trim()) return setError("Every selected medicine needs a name.");
      if (d.medication.dosageTimes.length === 0) return setError(`${d.medication.pillName}: add at least one time.`);
      if (d.medication.dosageDays.length === 0) return setError(`${d.medication.pillName}: select at least one day.`);
    }
    setSaving(true);
    setError("");
    try {
      const res = await fetch(`${API_BASE_URL}/api/medicine/prescription/confirm`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          doctorName: scan?.doctorName || "",
          medicines: selected.map((d) => ({ ...d.medication, overrideInteractionWarning: d.override === true })),
        }),
      });
      const data = await readJson(res);
      if (res.status >= 500 || (!data.added && !data.failed)) {
        setError(data.message || "Could not save the medicines.");
        return;
      }
      // Keep the ones that were not saved on screen, so they can be fixed.
      const failedKeys = new Map((data.failed || []).map((f) => [selected[f.index]?.key, f]));
      setDrafts((list) =>
        list
          .filter((d) => !d.include || failedKeys.has(d.key))
          .map((d) => (failedKeys.has(d.key) ? { ...d, serverError: failedKeys.get(d.key) } : { ...d, serverError: null }))
      );
      setResult({ added: data.added || [], failed: data.failed || [] });
    } catch {
      setError("Could not reach the server. Please check your connection.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Step 1: choose the file */}
      <div className="rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/70 p-6 text-center space-y-4">
        <div className="flex justify-center gap-3 text-teal-600">
          <Camera className="w-8 h-8" />
          <FileText className="w-8 h-8" />
        </div>
        <p className="text-slate-600 text-sm sm:text-base">
          Upload a photo or PDF of the doctor's prescription. The medicines, doses and times are read for you to check.
        </p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <label className="cursor-pointer px-5 py-2.5 rounded-xl bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 font-medium shadow-sm transition-colors flex items-center justify-center gap-2">
            <Upload size={18} /> Choose photo or PDF
            <input type="file" accept={ACCEPT} onChange={chooseFile} className="hidden" data-testid="rx-file" />
          </label>
          <label className="cursor-pointer px-5 py-2.5 rounded-xl bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 font-medium shadow-sm transition-colors flex items-center justify-center gap-2 sm:hidden">
            <Camera size={18} /> Take a photo
            <input type="file" accept="image/*" capture="environment" onChange={chooseFile} className="hidden" />
          </label>
        </div>
        {file && (
          <div className="space-y-3 pt-2">
            {previewUrl ? (
              <img src={previewUrl} alt="Prescription" className="mx-auto max-h-72 rounded-xl border border-slate-200 shadow-sm" />
            ) : (
              <p className="text-slate-600 text-sm flex items-center justify-center gap-2">
                <FileText size={16} /> {file.name}
              </p>
            )}
            <button
              type="button"
              onClick={runScan}
              disabled={scanning}
              className={`px-8 py-3 rounded-xl font-semibold text-white shadow-sm transition-colors ${
                scanning ? "bg-teal-600 opacity-50 cursor-not-allowed" : "bg-teal-600 hover:bg-teal-700"
              }`}
            >
              {scanning ? "Reading the prescription..." : "Scan prescription"}
            </button>
            {scanning && (
              <div className="flex items-center justify-center gap-2 text-slate-500 text-sm">
                <Loader size="sm" color="orange" /> The model runs on the server. This can take up to a minute.
              </div>
            )}
          </div>
        )}
      </div>

      {error && (
        <div role="alert" className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-3 text-sm">
          {error}
        </div>
      )}

      {result && result.added.length > 0 && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-4">
          <span className="flex items-center gap-2 text-sm font-medium">
            <CheckCircle size={18} className="text-emerald-600 shrink-0" /> Reminders set for {result.added.map((m) => m.pillName).join(", ")}.
          </span>
          <button
            type="button"
            onClick={() => navigate("/dashboard")}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium transition-colors"
          >
            Go to dashboard
          </button>
        </div>
      )}

      {/* Step 2: check what was read */}
      {drafts.length > 0 && (
        <div className="space-y-4">
          <div className="bg-amber-50 border border-amber-200 text-amber-800 rounded-xl px-4 py-3 text-sm">
            Please check every medicine against the prescription before setting reminders. Reading handwriting can go wrong.
            {scan?.doctorName ? ` Doctor: ${scan.doctorName}.` : ""}
            {scan?.seconds !== undefined ? ` Read in ${scan.seconds}s by ${scan.model}.` : ""}
          </div>

          {drafts.map((d) => (
            <DraftCard
              key={d.key}
              draft={d}
              onInclude={(include) => updateDraft(d.key, { include })}
              onOverride={() => updateDraft(d.key, { override: true, serverError: null })}
              onField={(field, value) => updateMed(d.key, field, value)}
              onTimes={(t) => setTimes(d.key, t)}
            />
          ))}

          {scan?.notes && <p className="text-slate-600 text-sm">Doctor's notes: {scan.notes}</p>}

          <button
            type="button"
            onClick={confirm}
            disabled={saving || selected.length === 0}
            className={`w-full py-3.5 font-semibold text-base text-white rounded-xl flex items-center justify-center gap-2 shadow-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/40 ${
              saving || selected.length === 0
                ? "bg-teal-600 opacity-50 cursor-not-allowed"
                : "bg-teal-600 hover:bg-teal-700"
            }`}
          >
            <Clock size={20} />
            {saving ? "Setting reminders..." : `Set reminders for ${selected.length} medicine${selected.length === 1 ? "" : "s"}`}
          </button>
        </div>
      )}
    </div>
  );
}

function DraftCard({ draft, onInclude, onOverride, onField, onTimes }) {
  const med = draft.medication;
  const [newTime, setNewTime] = useState("");
  const serverError = draft.serverError;

  const addTime = () => {
    if (!newTime || med.dosageTimes.some((t) => t.time === newTime)) return;
    onTimes([...med.dosageTimes, { time: newTime, remindBefore: "15m", remindAfter: "30m" }]);
    setNewTime("");
  };

  const toggleDay = (day) =>
    onField("dosageDays", med.dosageDays.includes(day) ? med.dosageDays.filter((x) => x !== day) : WEEK_DAYS.filter((x) => x === day || med.dosageDays.includes(x)));

  return (
    <div
      className={`rounded-2xl border p-5 space-y-4 transition-colors ${
        draft.include ? "border-teal-300 bg-white shadow-sm" : "border-slate-200 bg-slate-50 opacity-75"
      }`}
      data-testid="rx-draft"
    >
      <div className="flex items-start gap-3">
        <input
          type="checkbox"
          checked={draft.include}
          onChange={(e) => onInclude(e.target.checked)}
          className="mt-2.5 w-5 h-5 accent-teal-600 rounded"
          aria-label="Set a reminder for this medicine"
        />
        <div className="flex-1 grid grid-cols-1 md:grid-cols-2 gap-3">
          <label className="text-sm font-medium text-slate-700">
            Medicine
            <input
              value={med.pillName}
              onChange={(e) => onField("pillName", e.target.value)}
              className="mt-1 w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 font-semibold focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20"
            />
          </label>
          <label className="text-sm font-medium text-slate-700">
            Dose
            <input
              value={med.dosageAmount}
              onChange={(e) => onField("dosageAmount", e.target.value)}
              className="mt-1 w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20"
            />
          </label>
        </div>
        {draft.confidence === "low" && (
          <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-700 whitespace-nowrap">
            Check this
          </span>
        )}
      </div>

      {med.pillDescription && <p className="text-sm text-slate-600 ml-8">{med.pillDescription}</p>}

      <div className="ml-8 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium text-slate-600 mr-1">Times:</span>
          {med.dosageTimes.map((t) => (
            <span key={t.time} className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-teal-50 border border-teal-200 text-teal-800 text-sm font-medium">
              {t.time}
              <button type="button" onClick={() => onTimes(med.dosageTimes.filter((x) => x.time !== t.time))} aria-label={`Remove ${t.time}`}>
                <Trash2 size={14} className="text-red-500 hover:text-red-700" />
              </button>
            </span>
          ))}
          <input
            type="time"
            value={newTime}
            onChange={(e) => setNewTime(e.target.value)}
            className="px-2.5 py-1 bg-white border border-slate-300 rounded-lg text-slate-900 text-sm focus:outline-none focus:border-teal-500"
          />
          <button
            type="button"
            onClick={addTime}
            className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 transition-colors"
            aria-label="Add time"
          >
            <Plus size={16} />
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {WEEK_DAYS.map((day) => (
            <button
              type="button"
              key={day}
              onClick={() => toggleDay(day)}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
                med.dosageDays.includes(day) ? "bg-teal-600 text-white shadow-sm" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {day.slice(0, 3)}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-4 text-sm font-medium text-slate-600">
          <label>
            Start{" "}
            <input
              type="date"
              value={med.startDate}
              onChange={(e) => onField("startDate", e.target.value)}
              className="ml-1 px-2.5 py-1 bg-white border border-slate-300 rounded-lg text-slate-900 font-normal focus:outline-none focus:border-teal-500"
            />
          </label>
          <label>
            End{" "}
            <input
              type="date"
              value={med.endDate || ""}
              onChange={(e) => onField("endDate", e.target.value)}
              className="ml-1 px-2.5 py-1 bg-white border border-slate-300 rounded-lg text-slate-900 font-normal focus:outline-none focus:border-teal-500"
            />
          </label>
        </div>

        {draft.warnings?.map((w) => (
          <p key={w} className="text-xs text-amber-700 flex items-start gap-1.5">
            <AlertTriangle size={14} className="mt-0.5 shrink-0 text-amber-600" /> {w}
          </p>
        ))}

        {serverError && (
          <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2 flex flex-wrap items-center gap-2">
            <XCircle size={16} className="shrink-0 text-red-600" /> {serverError.error}
            {serverError.interactions?.length > 0 && (
              <span className="text-red-800">
                ({serverError.interactions.map((i) => [i.drug1, i.drug2].filter(Boolean).join(" + ")).join("; ")})
              </span>
            )}
            {serverError.interactionDetected && !serverError.blocked && (
              <button
                type="button"
                onClick={onOverride}
                className="px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold transition-colors"
              >
                I understand, add anyway
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

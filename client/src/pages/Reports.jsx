import { API_BASE_URL } from "../config.js";
import React, { useState, useEffect } from "react";
import { useLanguage } from "../hooks/useTranslation";
import { Globe } from "lucide-react";

const Reports = () => {
  const [period, setPeriod] = useState(30); // default 30 days
  const [loading, setLoading] = useState(false);
  const [downloadUrl, setDownloadUrl] = useState(null);
  const [error, setError] = useState(null);
  const [selectedLanguage, setSelectedLanguage] = useState("en");
  const { language, supportedLanguages } = useLanguage();

  useEffect(() => {
    setSelectedLanguage(language);
  }, [language]);

  const handleGenerateReport = async () => {
    setLoading(true);
    setDownloadUrl(null);
    setError(null);

    try {
      const token = localStorage.getItem("token");
      const user = JSON.parse(localStorage.getItem("user"));
      const userId = user?.id || user?._id;
      const res = await fetch(`${API_BASE_URL}/api/report`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ 
          periodInDays: period, 
          userId,
          language: selectedLanguage 
        }),
      });

      const data = await res.json();

      if (data.success) {
        setDownloadUrl(data.downloadUrl);
      } else {
        setError(data.message || "Failed to generate report");
      }
    } catch (err) {
      console.error(err);
      setError("Server error while generating report");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen p-8 bg-slate-50 text-slate-900">
      <h2 className="text-3xl font-semibold tracking-tight text-center text-slate-900 mb-8">
        📝 Generate Medication Report
      </h2>

      <div className="max-w-md mx-auto bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
        <label className="block mb-2 text-sm font-medium text-slate-700">
          Select period (days):
        </label>
        <input
          type="number"
          min={1}
          value={period}
          onChange={(e) => setPeriod(e.target.value)}
          className="w-full px-3 py-2 bg-white border border-slate-300 text-slate-900 placeholder:text-slate-400 rounded-xl focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 mb-4"
        />

        <label className="block mb-2 text-sm font-medium text-slate-700">
          Report language:
        </label>
        <div className="flex items-center gap-2 mb-4">
          <Globe size={18} className="text-teal-600" />
          <select
            value={selectedLanguage}
            onChange={(e) => setSelectedLanguage(e.target.value)}
            className="flex-1 px-3 py-2 bg-white border border-slate-300 text-slate-900 placeholder:text-slate-400 rounded-xl focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20"
          >
            {supportedLanguages.map((lang) => (
              <option key={lang.code} value={lang.code}>
                {lang.nativeName} ({lang.name})
              </option>
            ))}
          </select>
        </div>

        <button
          onClick={handleGenerateReport}
          className="w-full bg-teal-600 hover:bg-teal-700 text-white font-medium py-2.5 px-4 rounded-xl shadow-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/40 disabled:opacity-50"
          disabled={loading}
        >
          {loading ? "Generating..." : "Generate Report"}
        </button>

        {downloadUrl && (
          <a
            href={downloadUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-4 inline-block w-full text-center bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 font-medium py-2.5 px-4 rounded-xl transition-colors"
          >
            Download PDF
          </a>
        )}

        {error && (
          <p className="mt-4 px-3 py-2 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm font-medium text-center">{error}</p>
        )}
      </div>
    </div>
  );
};

export default Reports;
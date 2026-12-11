import { API_BASE_URL } from "../config.js";
import React, { useState } from "react";
import axios from "axios";


export default function BulkMedicineInput() {
  const [text, setText] = useState("");
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async () => {
    if (!text.trim()) {
      alert("Please enter at least one medicine");
      return;
    }

    // The server identifies the user from the login token.
    const token = localStorage.getItem("token");
    if (!token || token === "null" || token === "undefined") {
      alert("User info missing. Please login again.");
      return;
    }

    setLoading(true);
    try {
      const res = await axios.post(
        `${API_BASE_URL}/api/medicine/bulk`,
        { text },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      setResult(res.data);

      const added = res.data?.successCount ?? 0;
      const notAdded = res.data?.failed?.length ?? 0;
      if (added === 0) {
        alert("No medicines were added. See the errors below.");
      } else if (notAdded > 0) {
        alert(`${added} added, ${notAdded} not added. See the errors below.`);
      } else {
        alert("Bulk add successful!");
      }
    } catch (err) {
      console.error("Bulk Add Error:", err);
      if (err.response?.data?.failed) {
        setResult(err.response.data);
      }
      alert(err.response?.data?.message || "Bulk add failed");
    } finally {
      setLoading(false);
    }
  };

  const resetForm = () => {
    setText("");
    setResult(null);
  };

  return (
    <div className="space-y-4">
      <textarea
        rows={12}
        placeholder={`Paracetamol 500mg morning and night for 5 days
Aspirin 75mg once daily starting from 07-Jan-2026
Metformin 500mg twice daily from Monday to Friday until 14-Jan-2026
`}
        className="w-full px-4 py-3 bg-white border border-slate-300 text-slate-900 placeholder:text-slate-400 rounded-xl focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 transition"
        value={text}
        onChange={(e) => setText(e.target.value)}
      />

      {/* Action Buttons */}
      <div className="flex flex-col sm:flex-row gap-3">
        <button
          onClick={handleSubmit}
          disabled={loading}
          className="flex-1 py-3.5 bg-teal-600 hover:bg-teal-700 text-white font-semibold text-base rounded-xl flex items-center justify-center gap-2 transition-colors shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/40 disabled:opacity-50"
        >
          {loading ? "Processing..." : "Create Medication Entries"}
        </button>

        <button
          onClick={resetForm}
          className="px-8 py-3.5 bg-white border border-slate-300 text-slate-700 font-medium rounded-xl hover:bg-slate-50 transition-colors"
        >
          Reset
        </button>
      </div>

      {/* Result / Preview */}
      {result && (
        <div className="mt-4 bg-white rounded-2xl p-6 border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-slate-900">✨ Bulk Add Result</h3>
            <button
              onClick={() => {
                navigator.clipboard.writeText(JSON.stringify(result, null, 2));
                alert("Copied!");
              }}
              className="px-4 py-2 bg-teal-600 text-white font-medium rounded-xl hover:bg-teal-700 transition-colors shadow-sm"
            >
              Copy JSON
            </button>
          </div>

          <pre className="text-slate-800 text-sm overflow-x-auto bg-slate-50 border border-slate-200 p-4 rounded-xl">
            {JSON.stringify(result, null, 2)}
          </pre>

          {result.failed && result.failed.length > 0 && (
            <div className="mt-4 p-4 bg-red-50 border border-red-200 rounded-xl text-red-700 text-sm">
              <strong>Errors:</strong>
              <ul className="list-disc ml-5 mt-2">
                {result.failed.map((err, idx) => (
                  <li key={idx}>
                    {err.line ? err.line : "Invalid entry"} — {err.error}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Pill, Plus, Pencil, Trash2, CalendarDays, Clock, AlertCircle } from 'lucide-react';
import { useMedicine } from '../context/medicationContext.jsx';
import Loader from '../components/Loader';

const SHORT_DAYS = {
  Monday: 'Mon', Tuesday: 'Tue', Wednesday: 'Wed', Thursday: 'Thu',
  Friday: 'Fri', Saturday: 'Sat', Sunday: 'Sun'
};

// A stored date ("2026-01-07T00:00:00.000Z") as "7 Jan 2026"
const formatDate = (value) => {
  if (!value) return '';
  const [year, month, day] = String(value).slice(0, 10).split('-').map(Number);
  if (!year || !month || !day) return '';
  return new Date(year, month - 1, day).toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });
};

/**
 * Every medicine of the user, with Edit, Delete and a link to its dose history.
 */
export default function Medications() {
  const navigate = useNavigate();
  const { listMedicines, deleteMedication } = useMedicine();

  const [medicines, setMedicines] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(null); // the medicine about to be deleted
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await listMedicines();
      if (!result) {
        setError('Please log in to see your medicines.');
      } else if (result.offline) {
        setError('You are offline. Your medicines will load when you are back online.');
      } else if (!result.ok) {
        setError(result.data?.message || 'Could not load your medicines.');
      } else {
        setMedicines(Array.isArray(result.data?.data) ? result.data.data : []);
      }
    } catch (err) {
      console.error('Error loading medicines:', err);
      setError('Could not reach the server. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [listMedicines]);

  useEffect(() => {
    load();
  }, [load]);

  const handleDelete = async () => {
    if (!confirmDelete) return;
    setDeleting(true);
    try {
      const result = await deleteMedication(confirmDelete._id);
      if (!result) {
        setError('Please log in again to delete a medicine.');
      } else if (result.offline) {
        setError('You are offline. Delete the medicine when you are back online.');
      } else if (!result.ok) {
        setError(result.data?.message || 'Could not delete the medicine. Please try again.');
      } else {
        setMedicines((prev) => prev.filter((med) => med._id !== confirmDelete._id));
        setError('');
      }
    } catch (err) {
      console.error('Error deleting the medicine:', err);
      setError('Could not reach the server. Please try again.');
    } finally {
      setDeleting(false);
      setConfirmDelete(null);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <div className="max-w-4xl mx-auto p-4 sm:p-6 space-y-6">

        <header className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center space-x-4">
            <button
              onClick={() => navigate('/dashboard')}
              aria-label="Back to the dashboard"
              className="p-2.5 bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900 rounded-xl shadow-sm transition-all group"
            >
              <ArrowLeft className="w-6 h-6 group-hover:-translate-x-1 transition-transform" />
            </button>
            <div>
              <h1 className="text-3xl font-semibold tracking-tight text-slate-900">
                My Medicines
              </h1>
              <p className="text-slate-500">Edit a schedule, delete a medicine, or open its dose history</p>
            </div>
          </div>
          <button
            onClick={() => navigate('/addMedication')}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl font-medium bg-teal-600 hover:bg-teal-700 text-white shadow-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/40"
          >
            <Plus className="w-5 h-5" />
            Add medicine
          </button>
        </header>

        {error && (
          <div role="alert" className="flex items-start gap-2 bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-3">
            <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader size="lg" color="orange" />
          </div>
        ) : medicines.length === 0 && !error ? (
          <div className="bg-white rounded-2xl p-10 border border-slate-200 shadow-sm text-center">
            <Pill className="w-14 h-14 text-slate-300 mx-auto mb-4" />
            <p className="text-slate-500">You have not added a medicine yet.</p>
          </div>
        ) : (
          <ul className="space-y-4">
            {medicines.map((med) => {
              const stockTracked = Number.isInteger(med.stockCount);
              return (
                <li key={med._id} className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-xl font-semibold text-slate-900 break-words">{med.pillName}</h2>
                        {!med.active && (
                          <span className="px-2 py-0.5 rounded-md text-xs bg-slate-100 text-slate-600 border border-slate-200">
                            Course ended
                          </span>
                        )}
                        {med.lowStock && (
                          <span className="px-2 py-0.5 rounded-md text-xs bg-amber-50 text-amber-700 border border-amber-200">
                            Refill soon
                          </span>
                        )}
                      </div>

                      {(med.dosageAmount || med.frequency) && (
                        <p className="text-slate-500 text-sm">
                          {[med.dosageAmount, med.frequency].filter(Boolean).join(' • ')}
                        </p>
                      )}

                      <p className="text-slate-600 text-sm flex flex-wrap items-center gap-2">
                        <Clock className="w-4 h-4 text-slate-400" />
                        {(med.dosageTimes || []).map((dose) => dose.time).join(', ') || 'No times'}
                        <span className="text-slate-500">on</span>
                        {(med.dosageDays || []).length === 7
                          ? 'every day'
                          : (med.dosageDays || []).map((day) => SHORT_DAYS[day] || day).join(', ')}
                      </p>

                      <p className="text-slate-500 text-xs">
                        From {formatDate(med.startDate)}
                        {med.endDate ? ` to ${formatDate(med.endDate)}` : ', no end date'}
                        {' • '}
                        {stockTracked ? `${med.stockCount} ${med.stockCount === 1 ? 'dose' : 'doses'} in stock` : 'Stock not tracked'}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        onClick={() => navigate(`/dose-calendar?med=${encodeURIComponent(med._id)}`)}
                        className="flex items-center gap-1 px-3 py-2 rounded-lg text-sm bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 transition-colors"
                      >
                        <CalendarDays className="w-4 h-4" />
                        History
                      </button>
                      <button
                        onClick={() => navigate(`/addMedication?edit=${encodeURIComponent(med._id)}`)}
                        aria-label={`Edit ${med.pillName}`}
                        className="flex items-center gap-1 px-3 py-2 rounded-lg text-sm bg-teal-50 border border-teal-200 text-teal-700 hover:bg-teal-100 transition-colors"
                      >
                        <Pencil className="w-4 h-4" />
                        Edit
                      </button>
                      <button
                        onClick={() => setConfirmDelete(med)}
                        aria-label={`Delete ${med.pillName}`}
                        className="flex items-center gap-1 px-3 py-2 rounded-lg text-sm bg-white border border-red-200 text-red-600 hover:bg-red-50 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                        Delete
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Confirm before deleting: it cannot be undone */}
      {confirmDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="deleteMedicineTitle"
        >
          <div className="bg-white border border-slate-200 rounded-2xl shadow-xl p-6 max-w-md w-full space-y-4">
            <h2 id="deleteMedicineTitle" className="text-xl font-semibold text-slate-900">Delete {confirmDelete.pillName}?</h2>
            <p className="text-slate-600 text-sm">
              This removes the medicine, its reminders and its whole dose history. It cannot be undone.
              To stop a medicine and keep its history, edit it and set an end date instead.
            </p>
            <div className="flex justify-end gap-3">
              <button
                onClick={() => setConfirmDelete(null)}
                disabled={deleting}
                className="px-4 py-2 rounded-xl bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={handleDelete}
                disabled={deleting}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white font-medium shadow-sm transition-colors disabled:opacity-50"
              >
                {deleting ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

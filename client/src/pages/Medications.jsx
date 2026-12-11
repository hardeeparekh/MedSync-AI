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
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 text-white">
      <div className="max-w-4xl mx-auto p-4 sm:p-6 space-y-6">

        <header className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center space-x-4">
            <button
              onClick={() => navigate('/dashboard')}
              aria-label="Back to the dashboard"
              className="p-3 hover:bg-slate-800/50 rounded-xl transition-all group"
            >
              <ArrowLeft className="w-6 h-6 group-hover:-translate-x-1 transition-transform" />
            </button>
            <div>
              <h1 className="text-3xl font-bold bg-gradient-to-r from-orange-400 to-rose-400 bg-clip-text text-transparent">
                My Medicines
              </h1>
              <p className="text-slate-400">Edit a schedule, delete a medicine, or open its dose history</p>
            </div>
          </div>
          <button
            onClick={() => navigate('/addMedication')}
            className="flex items-center gap-2 px-4 py-2 rounded-lg font-semibold bg-gradient-to-r from-orange-500 to-rose-500 hover:from-orange-600 hover:to-rose-600 transition-all"
          >
            <Plus className="w-5 h-5" />
            Add medicine
          </button>
        </header>

        {error && (
          <div role="alert" className="flex items-start gap-2 bg-red-500/15 border border-red-500/40 text-red-200 rounded-xl px-4 py-3">
            <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader size="lg" color="orange" />
          </div>
        ) : medicines.length === 0 && !error ? (
          <div className="bg-slate-900/50 rounded-2xl p-10 border border-slate-800 text-center">
            <Pill className="w-14 h-14 text-slate-600 mx-auto mb-4" />
            <p className="text-slate-400">You have not added a medicine yet.</p>
          </div>
        ) : (
          <ul className="space-y-4">
            {medicines.map((med) => {
              const stockTracked = Number.isInteger(med.stockCount);
              return (
                <li key={med._id} className="bg-slate-900/50 rounded-2xl p-5 border border-slate-800">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-xl font-bold break-words">{med.pillName}</h2>
                        {!med.active && (
                          <span className="px-2 py-0.5 rounded-md text-xs bg-slate-700 text-slate-300 border border-slate-600">
                            Course ended
                          </span>
                        )}
                        {med.lowStock && (
                          <span className="px-2 py-0.5 rounded-md text-xs bg-amber-500/20 text-amber-300 border border-amber-500/40">
                            Refill soon
                          </span>
                        )}
                      </div>

                      {(med.dosageAmount || med.frequency) && (
                        <p className="text-slate-400 text-sm">
                          {[med.dosageAmount, med.frequency].filter(Boolean).join(' • ')}
                        </p>
                      )}

                      <p className="text-slate-300 text-sm flex flex-wrap items-center gap-2">
                        <Clock className="w-4 h-4 text-slate-500" />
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
                        className="flex items-center gap-1 px-3 py-2 rounded-lg text-sm bg-slate-800 border border-slate-600 text-slate-200 hover:bg-slate-700 transition-all"
                      >
                        <CalendarDays className="w-4 h-4" />
                        History
                      </button>
                      <button
                        onClick={() => navigate(`/addMedication?edit=${encodeURIComponent(med._id)}`)}
                        aria-label={`Edit ${med.pillName}`}
                        className="flex items-center gap-1 px-3 py-2 rounded-lg text-sm bg-cyan-500/15 border border-cyan-500/40 text-cyan-300 hover:bg-cyan-500/25 transition-all"
                      >
                        <Pencil className="w-4 h-4" />
                        Edit
                      </button>
                      <button
                        onClick={() => setConfirmDelete(med)}
                        aria-label={`Delete ${med.pillName}`}
                        className="flex items-center gap-1 px-3 py-2 rounded-lg text-sm bg-red-500/15 border border-red-500/40 text-red-300 hover:bg-red-500/25 transition-all"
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="deleteMedicineTitle"
        >
          <div className="bg-slate-900 border border-slate-700 rounded-2xl p-6 max-w-md w-full space-y-4">
            <h2 id="deleteMedicineTitle" className="text-xl font-bold">Delete {confirmDelete.pillName}?</h2>
            <p className="text-slate-300 text-sm">
              This removes the medicine, its reminders and its whole dose history. It cannot be undone.
              To stop a medicine and keep its history, edit it and set an end date instead.
            </p>
            <div className="flex justify-end gap-3">
              <button
                onClick={() => setConfirmDelete(null)}
                disabled={deleting}
                className="px-4 py-2 rounded-lg bg-slate-800 border border-slate-600 text-slate-200 hover:bg-slate-700 transition-all disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={handleDelete}
                disabled={deleting}
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold transition-all disabled:opacity-50"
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

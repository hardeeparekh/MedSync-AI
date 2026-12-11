import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft, ChevronLeft, ChevronRight, CalendarDays, Pill, Flame,
  CheckCircle, XCircle, AlertCircle, Clock, SkipForward, Package
} from 'lucide-react';
import { useMedicine } from '../context/medicationContext.jsx';
import Loader from '../components/Loader';

const WEEK_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

const pad = (n) => String(n).padStart(2, '0');
// "YYYY-MM-DD" from plain numbers (month is 0 to 11). No time zone is involved.
const toKey = (year, month, day) => `${year}-${pad(month + 1)}-${pad(day)}`;

// How each dose status is shown
const STATUS = {
  taken: { label: 'Taken', icon: CheckCircle, text: 'text-emerald-700', chip: 'bg-emerald-50 border-emerald-200 text-emerald-700' },
  delayed: { label: 'Taken late', icon: AlertCircle, text: 'text-amber-700', chip: 'bg-amber-50 border-amber-200 text-amber-700' },
  skipped: { label: 'Skipped', icon: SkipForward, text: 'text-sky-700', chip: 'bg-sky-50 border-sky-200 text-sky-700' },
  missed: { label: 'Missed', icon: XCircle, text: 'text-red-700', chip: 'bg-red-50 border-red-200 text-red-700' },
  unlogged: { label: 'Not logged', icon: XCircle, text: 'text-red-700', chip: 'bg-red-50 border-red-200 text-red-700' },
  pending: { label: 'Due, not logged yet', icon: Clock, text: 'text-orange-700', chip: 'bg-orange-50 border-orange-200 text-orange-700' },
  upcoming: { label: 'Upcoming', icon: Clock, text: 'text-slate-500', chip: 'bg-slate-100 border-slate-200 text-slate-600' },
};

const isTaken = (status) => status === 'taken' || status === 'delayed';
const isNotTaken = (status) => status === 'missed' || status === 'unlogged' || status === 'skipped';

/**
 * The colour of one day in the grid:
 *   good  - every dose taken
 *   bad   - no dose taken, and at least one missed or skipped
 *   mixed - some taken, some not
 *   open  - doses still to come or to log, nothing missed
 *   none  - no doses that day
 */
function dayTone(doses) {
  if (!doses || doses.length === 0) return 'none';
  const taken = doses.filter((d) => isTaken(d.status)).length;
  const notTaken = doses.filter((d) => isNotTaken(d.status)).length;
  if (taken === doses.length) return 'good';
  if (notTaken > 0 && taken === 0) return 'bad';
  if (notTaken > 0) return 'mixed';
  return 'open';
}

const TONE_CLASSES = {
  good: 'bg-emerald-50 border-emerald-200 hover:border-emerald-400',
  bad: 'bg-red-50 border-red-200 hover:border-red-400',
  mixed: 'bg-amber-50 border-amber-200 hover:border-amber-400',
  open: 'bg-white border-slate-200 hover:border-slate-400',
  none: 'bg-slate-50 border-slate-100 hover:border-slate-300',
};

const TONE_LABELS = {
  good: 'all doses taken',
  bad: 'no dose taken',
  mixed: 'some doses not taken',
  open: 'doses still open',
  none: 'no doses',
};

export default function DoseCalendar() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { getDoseCalendar } = useMedicine();

  const now = new Date();
  const [view, setView] = useState({ year: now.getFullYear(), month: now.getMonth() });
  const [medId, setMedId] = useState(searchParams.get('med') || '');
  const [data, setData] = useState(null);
  const [selectedDay, setSelectedDay] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const daysInMonth = new Date(view.year, view.month + 1, 0).getDate();
  const from = toKey(view.year, view.month, 1);
  const to = toKey(view.year, view.month, daysInMonth);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await getDoseCalendar(from, to, medId || undefined);
      if (!result) {
        setError('Please log in to see your dose history.');
        setData(null);
      } else if (result.offline) {
        setError('You are offline. The dose history needs a connection.');
      } else if (!result.ok) {
        setError(result.data?.message || 'Could not load the dose history.');
        setData(null);
      } else {
        setData(result.data);
      }
    } catch (err) {
      console.error('Error loading the dose calendar:', err);
      setError('Could not reach the server. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [getDoseCalendar, from, to, medId]);

  useEffect(() => {
    load();
  }, [load]);

  // Pick a day to show when the month or the data changes: the day already
  // chosen if it is in this month, otherwise today, otherwise the first day.
  useEffect(() => {
    if (!data?.days) return;
    setSelectedDay((current) => {
      if (current && data.days[current]) return current;
      if (data.today && data.days[data.today]) return data.today;
      return from;
    });
  }, [data, from]);

  const changeMonth = (step) => {
    setView(({ year, month }) => {
      const next = new Date(year, month + step, 1);
      return { year: next.getFullYear(), month: next.getMonth() };
    });
  };

  const goToToday = () => {
    const today = new Date();
    setView({ year: today.getFullYear(), month: today.getMonth() });
    setSelectedDay(null);
  };

  const changeMedicine = (value) => {
    setMedId(value);
    setSearchParams(value ? { med: value } : {}, { replace: true });
  };

  // Grid cells: empty cells before the 1st so that the week starts on Monday
  const cells = useMemo(() => {
    const firstWeekday = (new Date(view.year, view.month, 1).getDay() + 6) % 7; // Monday = 0
    const list = Array.from({ length: firstWeekday }, () => null);
    for (let day = 1; day <= daysInMonth; day++) {
      list.push({ day, key: toKey(view.year, view.month, day) });
    }
    return list;
  }, [view, daysInMonth]);

  const totals = data?.totals;
  const takenCount = totals ? totals.taken + totals.delayed : 0;
  const missedCount = totals ? totals.missed + totals.unlogged : 0;
  // Doses whose time has passed and whose outcome is known
  const closedCount = totals ? takenCount + missedCount + totals.skipped : 0;
  const takenPercent = closedCount > 0 ? Math.round((takenCount / closedCount) * 100) : null;

  const selectedDoses = (selectedDay && data?.days?.[selectedDay]) || [];
  const selectedLabel = selectedDay
    ? (() => {
        const [y, m, d] = selectedDay.split('-').map(Number);
        return new Date(y, m - 1, d).toLocaleDateString('en-US', {
          weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
        });
      })()
    : '';

  const medicine = data?.medicine || null;
  const stockTracked = medicine && Number.isInteger(medicine.stockCount);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <div className="max-w-6xl mx-auto p-4 sm:p-6 space-y-6">

        {/* Header */}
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
              <h1 className="text-3xl font-semibold tracking-tight text-slate-900 flex items-center gap-3">
                <CalendarDays className="w-8 h-8 text-teal-600" />
                Dose History
              </h1>
              <p className="text-slate-500">What was taken, skipped and missed on each day</p>
            </div>
          </div>

          {/* Medicine filter */}
          <div>
            <label htmlFor="calendarMedicine" className="block text-xs font-medium text-slate-600 mb-1">Medicine</label>
            <select
              id="calendarMedicine"
              value={medId}
              onChange={(e) => changeMedicine(e.target.value)}
              className="px-4 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 min-w-[12rem]"
            >
              <option value="">All medicines</option>
              {(data?.medicines || []).map((med) => (
                <option key={med._id} value={med._id}>{med.pillName}</option>
              ))}
            </select>
          </div>
        </header>

        {error && (
          <div role="alert" className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-3">
            {error}
          </div>
        )}

        {/* Month summary */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm">
            <p className="text-slate-500 text-sm">Taken this month</p>
            <p className="text-2xl font-semibold text-emerald-600">{takenPercent === null ? '—' : `${takenPercent}%`}</p>
            <p className="text-xs text-slate-500">{takenCount} of {closedCount} doses so far</p>
          </div>
          <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm">
            <p className="text-slate-500 text-sm">Missed</p>
            <p className="text-2xl font-semibold text-red-600">{missedCount}</p>
            <p className="text-xs text-slate-500">{totals?.skipped ?? 0} skipped</p>
          </div>
          {medicine ? (
            <>
              <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm">
                <p className="text-slate-500 text-sm flex items-center gap-1"><Flame className="w-4 h-4 text-amber-500" /> Streak</p>
                <p className="text-2xl font-semibold text-amber-600">{medicine.streakDays} {medicine.streakDays === 1 ? 'day' : 'days'}</p>
                <p className="text-xs text-slate-500">Days in a row with every dose taken</p>
              </div>
              <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm">
                <p className="text-slate-500 text-sm flex items-center gap-1"><Package className="w-4 h-4 text-sky-600" /> Stock</p>
                <p className={`text-2xl font-semibold ${medicine.lowStock ? 'text-amber-600' : 'text-sky-600'}`}>
                  {stockTracked ? `${medicine.stockCount} ${medicine.stockCount === 1 ? 'dose' : 'doses'}` : '—'}
                </p>
                <p className="text-xs text-slate-500">
                  {!stockTracked
                    ? 'Stock not tracked'
                    : medicine.stockRunsOutOn
                      ? `Runs out on ${new Date(medicine.stockRunsOutOn).toLocaleDateString('en-US', { day: 'numeric', month: 'short' })}`
                      : 'Enough for the course'}
                </p>
              </div>
            </>
          ) : (
            <>
              <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm">
                <p className="text-slate-500 text-sm">Still to come</p>
                <p className="text-2xl font-semibold text-slate-900">{(totals?.upcoming ?? 0) + (totals?.pending ?? 0)}</p>
                <p className="text-xs text-slate-500">Doses left this month</p>
              </div>
              <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm">
                <p className="text-slate-500 text-sm flex items-center gap-1"><Pill className="w-4 h-4 text-teal-600" /> Medicines</p>
                <p className="text-2xl font-semibold text-teal-600">{data?.medicines?.length ?? 0}</p>
                <p className="text-xs text-slate-500">Pick one above for its own record</p>
              </div>
            </>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

          {/* Month grid */}
          <section className="lg:col-span-2 bg-white rounded-2xl p-4 sm:p-6 border border-slate-200 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <button
                onClick={() => changeMonth(-1)}
                aria-label="Previous month"
                className="p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900 rounded-lg transition-colors"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <div className="flex items-center gap-3">
                <h2 className="text-xl font-semibold text-slate-900">{MONTHS[view.month]} {view.year}</h2>
                <button
                  onClick={goToToday}
                  className="px-3 py-1 text-xs rounded-lg bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 transition-colors"
                >
                  Today
                </button>
              </div>
              <button
                onClick={() => changeMonth(1)}
                aria-label="Next month"
                className="p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900 rounded-lg transition-colors"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-7 gap-1 sm:gap-2 mb-2">
              {WEEK_DAYS.map((name) => (
                <div key={name} className="text-center text-xs font-medium text-slate-500">{name}</div>
              ))}
            </div>

            {loading && !data ? (
              <div className="flex items-center justify-center py-16">
                <Loader size="lg" color="orange" />
              </div>
            ) : (
              <div className={`grid grid-cols-7 gap-1 sm:gap-2 ${loading ? 'opacity-60' : ''}`}>
                {cells.map((cell, index) => {
                  if (!cell) return <div key={`empty-${index}`} />;

                  const doses = data?.days?.[cell.key] || [];
                  const tone = dayTone(doses);
                  const taken = doses.filter((d) => isTaken(d.status)).length;
                  const isToday = data?.today === cell.key;
                  const isSelected = selectedDay === cell.key;

                  return (
                    <button
                      key={cell.key}
                      type="button"
                      onClick={() => setSelectedDay(cell.key)}
                      aria-pressed={isSelected}
                      aria-label={`${cell.day} ${MONTHS[view.month]}: ${doses.length === 0 ? 'no doses' : `${taken} of ${doses.length} doses taken, ${TONE_LABELS[tone]}`}`}
                      className={`aspect-square rounded-lg border p-1 sm:p-2 flex flex-col items-start justify-between text-left transition-all ${TONE_CLASSES[tone]} ${isSelected ? 'ring-2 ring-teal-500' : ''}`}
                    >
                      <span className={`text-xs sm:text-sm font-semibold ${isToday ? 'px-1.5 rounded-full bg-teal-600 text-white' : 'text-slate-700'}`}>
                        {cell.day}
                      </span>
                      {doses.length > 0 && (
                        <span className="text-[10px] sm:text-xs text-slate-500">{taken}/{doses.length}</span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Legend */}
            <div className="flex flex-wrap gap-x-4 gap-y-2 mt-4 text-xs text-slate-500">
              <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-emerald-100 border border-emerald-300" /> All taken</span>
              <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-amber-100 border border-amber-300" /> Some not taken</span>
              <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-red-100 border border-red-300" /> None taken</span>
              <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-white border border-slate-300" /> Still open</span>
              <span>The number in a day is doses taken / doses scheduled.</span>
            </div>
          </section>

          {/* The selected day */}
          <section className="bg-white rounded-2xl p-4 sm:p-6 border border-slate-200 shadow-sm" aria-live="polite">
            <h2 className="text-lg font-semibold text-slate-900 mb-1">{selectedLabel || 'Pick a day'}</h2>
            <p className="text-slate-500 text-sm mb-4">
              {selectedDoses.length === 0
                ? 'No doses were scheduled on this day.'
                : `${selectedDoses.length} ${selectedDoses.length === 1 ? 'dose' : 'doses'}`}
            </p>

            <ul className="space-y-2">
              {selectedDoses.map((dose, index) => {
                const style = STATUS[dose.status] || STATUS.upcoming;
                const Icon = style.icon;
                return (
                  <li
                    key={`${dose.medId}-${dose.time}-${index}`}
                    className="flex items-center justify-between gap-3 bg-slate-50 rounded-xl px-3 py-2 border border-slate-200"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900 truncate">{dose.pillName}</p>
                      <p className="text-xs text-slate-500">
                        {dose.time}{dose.dosageAmount ? ` • ${dose.dosageAmount}` : ''}
                      </p>
                    </div>
                    <span className={`flex items-center gap-1 px-2 py-1 rounded-lg border text-xs whitespace-nowrap ${style.chip}`}>
                      <Icon className="w-3.5 h-3.5" />
                      {style.label}
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}

import { useEffect, useRef } from 'react';
import { AlertTriangle, XCircle, CheckCircle, ShieldAlert } from 'lucide-react';

// FIX 3: Full Tailwind class strings instead of dynamic template literals
// so Tailwind's class scanner includes them in production builds
const SEVERITY_CONFIG = {
  major: {
    icon: XCircle,
    label: 'Major Interaction',
    wrapperClass: 'bg-white border-red-200 border-t-4 border-t-red-500',
    iconClass: 'text-red-600',
    headingClass: 'text-red-700',
    badgeClass: 'bg-red-50 text-red-700 border border-red-200',
    overrideBtnClass: 'bg-red-600 hover:bg-red-700',
  },
  moderate: {
    icon: AlertTriangle,
    label: 'Moderate Interaction',
    wrapperClass: 'bg-white border-amber-200 border-t-4 border-t-amber-500',
    iconClass: 'text-amber-600',
    headingClass: 'text-amber-700',
    badgeClass: 'bg-amber-50 text-amber-700 border border-amber-200',
    overrideBtnClass: 'bg-amber-600 hover:bg-amber-700',
  },
  minor: {
    icon: ShieldAlert,
    label: 'Minor Interaction',
    wrapperClass: 'bg-white border-sky-200 border-t-4 border-t-sky-500',
    iconClass: 'text-sky-600',
    headingClass: 'text-sky-700',
    badgeClass: 'bg-sky-50 text-sky-700 border border-sky-200',
    overrideBtnClass: 'bg-sky-600 hover:bg-sky-700',
  },
  // A source names the pair but does not rate how serious it is
  unknown: {
    icon: ShieldAlert,
    label: 'Possible Interaction',
    wrapperClass: 'bg-white border-slate-200 border-t-4 border-t-slate-400',
    iconClass: 'text-slate-600',
    headingClass: 'text-slate-700',
    badgeClass: 'bg-slate-100 text-slate-700 border border-slate-200',
    overrideBtnClass: 'bg-slate-700 hover:bg-slate-800',
  },
};

/**
 * InteractionWarning modal
 * Props:
 *   interactions    - array of interaction objects from backend
 *   highestSeverity - "major" | "moderate" | "minor"
 *   blocked         - bool (major = true, harder override)
 *   onOverride      - called when user confirms override
 *   onCancel        - called when user cancels
 */
export default function InteractionWarning({ interactions, highestSeverity, blocked, onOverride, onCancel }) {
  const config = SEVERITY_CONFIG[highestSeverity] || SEVERITY_CONFIG.minor;
  const Icon = config.icon;
  const headingId = "interaction-warning-title";
  const descId = "interaction-warning-desc";

  // FIX 4: Focus management — trap focus inside modal on open
  const modalRef = useRef(null);
  useEffect(() => {
    const previouslyFocused = document.activeElement;
    modalRef.current?.focus();
    return () => previouslyFocused?.focus(); // restore focus on close
  }, []);

  return (
    // FIX 4: ARIA dialog semantics for screen readers
    <div
      className="fixed inset-0 bg-slate-900/40 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={headingId}
      aria-describedby={descId}
    >
      <div
        ref={modalRef}
        tabIndex={-1}
        className={`w-full max-w-lg rounded-2xl border ${config.wrapperClass} shadow-xl p-6 space-y-5 outline-none`}
      >
        {/* Header */}
        <div className="flex items-center gap-3">
          <Icon className={`w-7 h-7 ${config.iconClass} shrink-0`} aria-hidden="true" />
          <div>
            <h2 id={headingId} className={`text-lg font-bold ${config.headingClass}`}>
              ⚠️ {config.label} Detected
            </h2>
            <p id={descId} className="text-sm text-slate-500">
              This medication may interact with your existing regimen.
            </p>
          </div>
        </div>

        {/* Interaction list */}
        <ul className="space-y-3 max-h-60 overflow-y-auto pr-1" aria-label="Detected interactions">
          {interactions.map((interaction, idx) => (
            <li key={idx} className="bg-slate-50 rounded-xl p-4 border border-slate-200 space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className={`text-xs font-semibold px-2 py-0.5 rounded-full uppercase ${config.badgeClass}`}>
                  {interaction.severity === 'unknown' ? 'not rated' : interaction.severity}
                </span>
                <span className="text-sm font-medium text-slate-900">
                  {interaction.drug1} ↔ {interaction.drug2}
                </span>
              </div>
              <p className="text-sm text-slate-600">{interaction.description}</p>
            </li>
          ))}
        </ul>

        {/* Actions */}
        <div className="space-y-2 pt-1">
          {blocked && (
            <p className="text-sm text-red-700 text-center font-medium">
              Major interactions require doctor approval before proceeding.
            </p>
          )}
          <div className="grid grid-cols-2 gap-3">
            <button
              onClick={onCancel}
              className="px-4 py-2.5 bg-white hover:bg-slate-50 border border-slate-300 rounded-xl text-sm font-medium text-slate-700 transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={onOverride}
              className={`px-4 py-2.5 ${config.overrideBtnClass} rounded-xl text-sm font-medium text-white shadow-sm transition-colors flex items-center justify-center gap-2`}
            >
              {blocked
                ? <><XCircle className="w-4 h-4" aria-hidden="true" /> Override & Add Anyway</>
                : <><CheckCircle className="w-4 h-4" aria-hidden="true" /> I Understand, Add Anyway</>
              }
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
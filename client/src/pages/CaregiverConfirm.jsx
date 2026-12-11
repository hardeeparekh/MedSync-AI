import React, { useState } from 'react';
import { Pill, CheckCircle, AlertCircle, Mail } from 'lucide-react';
import { API_BASE_URL } from '../config.js';

// The token from the link in the confirmation email: /caregiver-confirm#token=...
// It sits after "#", so the browser does not send it to the website's host.
function readToken() {
  const match = /(?:^#|&)token=([a-f0-9]{64})(?:&|$)/.exec(window.location.hash || '');
  return match ? match[1] : null;
}

/**
 * The page a caregiver opens from the confirmation email.
 *
 * The caregiver has no account, so this page needs no login. Nothing happens
 * until they press the button: opening the link alone (which mail scanners
 * also do) confirms nothing.
 */
export default function CaregiverConfirm() {
  const [token] = useState(readToken);
  const [state, setState] = useState('idle'); // idle | busy | done | failed
  const [message, setMessage] = useState('');
  const [patientName, setPatientName] = useState('');

  const confirm = async () => {
    setState('busy');
    setMessage('');
    try {
      const res = await fetch(`${API_BASE_URL}/api/caregiver/confirm`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      });
      const data = await res.json().catch(() => null);

      if (res.ok && data?.success) {
        setPatientName(data.patientName || '');
        setState('done');
        // The token is used up: take it out of the address bar.
        window.history.replaceState(null, '', window.location.pathname);
      } else {
        setState('failed');
        setMessage(data?.message || 'This link is not valid or has expired.');
      }
    } catch (error) {
      console.error('Error confirming the caregiver email:', error);
      setState('failed');
      setMessage('Could not reach the server. Please try again in a moment.');
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl shadow-sm p-8 space-y-6 text-center">
        <div className="flex items-center justify-center space-x-3">
          <div className="w-10 h-10 rounded-xl bg-teal-600 text-white flex items-center justify-center shadow-sm">
            <Pill className="w-6 h-6" />
          </div>
          <span className="text-lg font-semibold text-slate-900">MedRemind</span>
        </div>

        {state === 'done' ? (
          <div className="space-y-3" role="status">
            <CheckCircle className="w-12 h-12 text-emerald-600 mx-auto" />
            <h1 className="text-2xl font-semibold text-slate-900">Email address confirmed</h1>
            <p className="text-slate-600">
              You will receive medication summaries{patientName ? ` from ${patientName}` : ''} by email.
              To stop them, ask {patientName || 'the sender'} to remove you as their caregiver in MedRemind.
            </p>
          </div>
        ) : !token ? (
          <div className="space-y-3" role="alert">
            <AlertCircle className="w-12 h-12 text-amber-600 mx-auto" />
            <h1 className="text-2xl font-semibold text-slate-900">This link is incomplete</h1>
            <p className="text-slate-600">
              Open the link from the confirmation email again, or ask for a new email.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <Mail className="w-12 h-12 text-teal-600 mx-auto" />
            <h1 className="text-2xl font-semibold text-slate-900">Confirm your email address</h1>
            <p className="text-slate-600">
              Someone who uses MedRemind wants to send you a regular summary of the medicine doses
              they took, skipped and missed. Their name is in the email you received.
            </p>
            <p className="text-slate-500 text-sm">
              If you do not know them, close this page. Nothing will be sent to you.
            </p>
            <button
              onClick={confirm}
              disabled={state === 'busy'}
              className="w-full py-3 rounded-xl font-medium bg-teal-600 hover:bg-teal-700 text-white shadow-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/40 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {state === 'busy' ? 'Confirming...' : 'Yes, send me the summaries'}
            </button>
            {state === 'failed' && (
              <p role="alert" className="text-red-700 text-sm">{message}</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

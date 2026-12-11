import { API_BASE_URL } from "../config.js";
import React, { useState, useEffect } from 'react';
import {
  Settings as SettingsIcon,
  Globe,
  Volume2,
  Eye,
  RotateCcw,
  Save,
  ArrowLeft,
  Check,
  AlertCircle,
  Heart
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useLanguage } from '../hooks/useTranslation';
import axios from 'axios';

const EMPTY_CAREGIVER = { name: '', email: '', consent: false };

const READING_LEVELS = [
  { value: 'all', label: 'All levels (Expert content)' },
  { value: 'college', label: 'College/University' },
  { value: 'highschool', label: 'High School' },
  { value: 'middle', label: 'Middle School' },
  { value: 'elementary', label: 'Elementary' }
];

export default function Settings() {
  const navigate = useNavigate();
  const { supportedLanguages } = useLanguage();
  
  const [currentUser, setCurrentUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  
  const [settings, setSettings] = useState({
    preferredLanguage: 'en',
    autoTranslateAll: false,
    showReadabilityScores: true,
    targetReadingLevel: 'highschool'
  });

  const [originalSettings, setOriginalSettings] = useState({});
  const [hasChanges, setHasChanges] = useState(false);

  // Caregiver: the person who receives the medication summary emails
  const [caregiver, setCaregiver] = useState(EMPTY_CAREGIVER);
  const [savedCaregiver, setSavedCaregiver] = useState(EMPTY_CAREGIVER);
  const [caregiverSaving, setCaregiverSaving] = useState(false);
  const [caregiverMessage, setCaregiverMessage] = useState('');
  // Whether the saved caregiver has confirmed their address from the confirmation email
  const [caregiverStatus, setCaregiverStatus] = useState({ verified: false, confirmationPending: false });
  const [resending, setResending] = useState(false);

  // Load the caregiver details of the signed-in user
  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token || token === 'null' || token === 'undefined') return;

    let cancelled = false;
    axios
      .get(`${API_BASE_URL}/api/caregiver`, { headers: { Authorization: `Bearer ${token}` } })
      .then((res) => {
        if (cancelled) return;
        const c = res.data?.caregiver || {};
        const loaded = { name: c.name || '', email: c.email || '', consent: c.consent === true };
        setCaregiver(loaded);
        setSavedCaregiver(loaded);
        setCaregiverStatus({ verified: c.verified === true, confirmationPending: c.confirmationPending === true });
      })
      .catch((error) => {
        if (!cancelled) console.error('Error loading caregiver:', error?.message || error);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const caregiverChanged = JSON.stringify(caregiver) !== JSON.stringify(savedCaregiver);

  // Sends the confirmation email to the caregiver again
  const handleResendConfirmation = async () => {
    setCaregiverMessage('');
    setResending(true);
    try {
      const token = localStorage.getItem('token');
      const res = await axios.post(
        `${API_BASE_URL}/api/caregiver/resend`,
        {},
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setCaregiverMessage(`✅ ${res.data?.message || 'Confirmation email sent.'}`);
    } catch (error) {
      console.error('Error sending the confirmation email:', error?.message || error);
      setCaregiverMessage(`❌ ${error.response?.data?.message || 'Could not send the confirmation email. Please try again.'}`);
    } finally {
      setResending(false);
    }
  };

  const handleSaveCaregiver = async () => {
    setCaregiverMessage('');

    const email = caregiver.email.trim();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setCaregiverMessage('❌ Please enter a valid caregiver email address.');
      return;
    }

    setCaregiverSaving(true);
    try {
      const token = localStorage.getItem('token');
      const res = await axios.put(
        `${API_BASE_URL}/api/caregiver`,
        { name: caregiver.name, email, consent: email ? caregiver.consent : false },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      const c = res.data?.caregiver || {};
      const saved = { name: c.name || '', email: c.email || '', consent: c.consent === true };
      setCaregiver(saved);
      setSavedCaregiver(saved);
      setCaregiverStatus({ verified: c.verified === true, confirmationPending: c.confirmationPending === true });

      if (!saved.email) {
        setCaregiverMessage('✅ Caregiver removed. No summaries will be sent.');
      } else if (saved.consent && c.verified === true) {
        setCaregiverMessage('✅ Caregiver saved. Summaries will be emailed to them.');
      } else if (saved.consent && res.data?.confirmationSent) {
        setCaregiverMessage('✅ Caregiver saved. We emailed them a link to confirm their address. Summaries start once they confirm.');
      } else if (saved.consent) {
        setCaregiverMessage(`✅ Caregiver saved. ${res.data?.confirmationProblem || 'They still need to confirm their address before summaries are sent.'}`);
      } else {
        setCaregiverMessage('✅ Caregiver saved. Sharing is off, so no summaries are sent.');
      }
    } catch (error) {
      console.error('Error saving caregiver:', error?.message || error);
      setCaregiverMessage(`❌ ${error.response?.data?.message || 'Could not save caregiver details. Please try again.'}`);
    } finally {
      setCaregiverSaving(false);
    }
  };

  // Load user settings on mount
  useEffect(() => {
    const storedUser = localStorage.getItem('user');
    if (storedUser) {
      try {
        const parsedUser = JSON.parse(storedUser);
        setCurrentUser(parsedUser);
        
        // Initialize settings from user profile
        setSettings(prev => ({
          ...prev,
          preferredLanguage: parsedUser.preferredLanguage || 'en'
        }));
        
        // Load additional settings from localStorage
        const savedSettings = localStorage.getItem('userSettings');
        if (savedSettings) {
          const parsed = JSON.parse(savedSettings);
          setSettings(prev => ({ ...prev, ...parsed }));
          setOriginalSettings({ ...parsed });
        } else {
          setOriginalSettings({
            preferredLanguage: parsedUser.preferredLanguage || 'en',
            autoTranslateAll: false,
            showReadabilityScores: true,
            targetReadingLevel: 'highschool'
          });
        }
      } catch (error) {
        console.error('Error loading user:', error);
      }
    }
    setLoading(false);
  }, []);

  // A language saved in this browser that the site no longer offers
  // falls back to English.
  useEffect(() => {
    if (!supportedLanguages || supportedLanguages.length === 0) return;
    const codes = supportedLanguages.map(lang => lang.code);
    const toOfferedLanguage = (prev) =>
      prev.preferredLanguage && !codes.includes(prev.preferredLanguage)
        ? { ...prev, preferredLanguage: 'en' }
        : prev;
    setSettings(toOfferedLanguage);
    setOriginalSettings(toOfferedLanguage);
  }, [supportedLanguages]);

  // Check if settings have changed
  useEffect(() => {
    const changed = JSON.stringify(settings) !== JSON.stringify(originalSettings);
    setHasChanges(changed);
  }, [settings, originalSettings]);

  const handleSettingChange = (key, value) => {
    setSettings(prev => ({ ...prev, [key]: value }));
  };

  const handleSaveSettings = async () => {
    setSaving(true);
    setMessage('');
    
    try {
      // Update language preference in backend
      if (settings.preferredLanguage !== originalSettings.preferredLanguage && currentUser) {
        const token = localStorage.getItem('token');
        await axios.put(
          `${API_BASE_URL}/api/languages/user`,
          { preferredLanguage: settings.preferredLanguage },
          { headers: { Authorization: `Bearer ${token}` } }
        );
      }

      // Save other settings to localStorage
      localStorage.setItem('userSettings', JSON.stringify({
        autoTranslateAll: settings.autoTranslateAll,
        showReadabilityScores: settings.showReadabilityScores,
        targetReadingLevel: settings.targetReadingLevel,
        preferredLanguage: settings.preferredLanguage
      }));

      // Update localStorage user if language changed
      if (currentUser && settings.preferredLanguage !== currentUser.preferredLanguage) {
        const updatedUser = { ...currentUser, preferredLanguage: settings.preferredLanguage };
        localStorage.setItem('user', JSON.stringify(updatedUser));
        setCurrentUser(updatedUser);
      }

      setOriginalSettings({ ...settings });
      setMessage('✅ Settings saved successfully!');
      
      setTimeout(() => setMessage(''), 3000);
    } catch (error) {
      console.error('Error saving settings:', error);
      setMessage('❌ Error saving settings. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefaults = () => {
    const defaults = {
      preferredLanguage: currentUser?.preferredLanguage || 'en',
      autoTranslateAll: false,
      showReadabilityScores: true,
      targetReadingLevel: 'highschool'
    };
    setSettings(defaults);
    setHasChanges(false);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-slate-50">
        <div className="animate-spin rounded-full h-12 w-12 border-4 border-teal-600 border-t-transparent"></div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <div className="max-w-2xl mx-auto px-6 py-10 space-y-6">
        
        {/* Header */}
        <header className="flex items-center space-x-4">
          <button 
            onClick={() => navigate("/dashboard")}
            className="p-2.5 bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900 rounded-xl shadow-sm transition-colors group"
          >
            <ArrowLeft className="w-5 h-5 group-hover:-translate-x-0.5 transition-transform" />
          </button>
          <div>
            <h1 className="text-3xl font-semibold tracking-tight text-slate-900">
              Settings
            </h1>
            <p className="text-slate-500">Customize your MedSync experience</p>
            <p className="text-slate-500">Customize your MedRemind experience</p>
          </div>
        </header>

        {/* Message Alert */}
        {message && (
          <div className={`px-4 py-3 rounded-xl flex items-center gap-2 text-sm font-medium ${
            message.includes('✅') 
              ? 'bg-emerald-50 border border-emerald-200 text-emerald-700' 
              : 'bg-red-50 border border-red-200 text-red-700'
          }`}>
            {message.includes('✅') ? (
              <Check className="w-5 h-5" />
            ) : (
              <AlertCircle className="w-5 h-5" />
            )}
            <span>{message}</span>
          </div>
        )}

        {/* Settings Card */}
        <div className="bg-white rounded-2xl p-8 border border-slate-200 shadow-sm space-y-8">
          
          {/* Language Preferences Section */}
          <div>
            <div className="flex items-center gap-3 mb-6">
              <div className="w-10 h-10 bg-sky-50 rounded-xl flex items-center justify-center">
                <Globe className="w-5 h-5 text-sky-600" />
              </div>
              <h2 className="text-lg font-semibold text-slate-900">Language Preferences</h2>
            </div>

            <div className="space-y-4">
              {/* Preferred Language */}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  Preferred Language
                </label>
                <select
                  value={settings.preferredLanguage}
                  onChange={(e) => handleSettingChange('preferredLanguage', e.target.value)}
                  className="w-full px-4 py-3 bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 transition"
                >
                  {supportedLanguages.map(lang => (
                    <option key={lang.code} value={lang.code}>
                      {lang.nativeName} ({lang.name})
                    </option>
                  ))}
                </select>
                <p className="text-slate-500 text-sm mt-2">
                  Display medication instructions and reports in this language
                </p>
              </div>

              {/* Auto-Translate Toggle */}
              <div className="flex items-center justify-between p-4 bg-slate-50 rounded-xl border border-slate-200">
                <div className="flex items-center gap-3">
                  <Volume2 className="w-5 h-5 text-sky-600" />
                  <div>
                    <p className="font-medium text-slate-900">Auto-translate all content</p>
                    <p className="text-slate-500 text-sm">Automatically translate AI responses and analysis</p>
                  </div>
                </div>
                <button
                  onClick={() => handleSettingChange('autoTranslateAll', !settings.autoTranslateAll)}
                  className={`relative w-14 h-8 rounded-full transition-colors ${
                    settings.autoTranslateAll 
                      ? 'bg-teal-600' 
                      : 'bg-slate-300'
                  }`}
                >
                  <div className={`absolute top-1 left-0 w-6 h-6 bg-white rounded-full shadow-sm transition-transform ${
                    settings.autoTranslateAll ? 'translate-x-7' : 'translate-x-1'
                  }`} />
                </button>
              </div>
            </div>
          </div>

          {/* Readability Preferences Section */}
          <div className="pt-6 border-t border-slate-200">
            <div className="flex items-center gap-3 mb-6">
              <div className="w-10 h-10 bg-emerald-50 rounded-xl flex items-center justify-center">
                <Eye className="w-5 h-5 text-emerald-600" />
              </div>
              <h2 className="text-lg font-semibold text-slate-900">Readability Settings</h2>
            </div>

            <div className="space-y-4">
              {/* Show Readability Scores Toggle */}
              <div className="flex items-center justify-between p-4 bg-slate-50 rounded-xl border border-slate-200">
                <div className="flex items-center gap-3">
                  <Eye className="w-5 h-5 text-emerald-600" />
                  <div>
                    <p className="font-medium text-slate-900">Show readability scores</p>
                    <p className="text-slate-500 text-sm">Display reading level badges on reports and analysis</p>
                  </div>
                </div>
                <button
                  onClick={() => handleSettingChange('showReadabilityScores', !settings.showReadabilityScores)}
                  className={`relative w-14 h-8 rounded-full transition-colors ${
                    settings.showReadabilityScores
                      ? 'bg-teal-600'
                      : 'bg-slate-300'
                  }`}
                >
                  <div className={`absolute top-1 left-0 w-6 h-6 bg-white rounded-full shadow-sm transition-transform ${
                    settings.showReadabilityScores ? 'translate-x-7' : 'translate-x-1'
                  }`} />
                </button>
              </div>

              {/* Target Reading Level */}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  Target Reading Level
                </label>
                <select
                  value={settings.targetReadingLevel}
                  onChange={(e) => handleSettingChange('targetReadingLevel', e.target.value)}
                  disabled={!settings.showReadabilityScores}
                  className="w-full px-4 py-3 bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 transition disabled:opacity-50 disabled:cursor-not-allowed disabled:bg-slate-50"
                >
                  {READING_LEVELS.map(level => (
                    <option key={level.value} value={level.value}>
                      {level.label}
                    </option>
                  ))}
                </select>
                <p className="text-slate-500 text-sm mt-2">
                  Adjust medical content complexity to match your comfort level
                </p>
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="pt-6 border-t border-slate-200 flex gap-3">
            <button
              onClick={handleResetDefaults}
              className="flex-1 px-6 py-3 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 font-medium rounded-xl shadow-sm transition-colors flex items-center justify-center gap-2"
            >
              <RotateCcw className="w-5 h-5" />
              Reset to Defaults
            </button>
            <button
              onClick={handleSaveSettings}
              disabled={!hasChanges || saving}
              className={`flex-1 px-6 py-3 font-medium rounded-xl transition-colors flex items-center justify-center gap-2 ${
                hasChanges && !saving
                  ? 'bg-teal-600 hover:bg-teal-700 text-white shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/40'
                  : 'bg-slate-100 text-slate-400 cursor-not-allowed'
              }`}
            >
              {saving ? (
                <>
                  <div className="animate-spin rounded-full h-5 w-5 border-2 border-white border-t-transparent"></div>
                  Saving...
                </>
              ) : (
                <>
                  <Save className="w-5 h-5" />
                  Save Settings
                </>
              )}
            </button>
          </div>

          {/* Unsaved Changes Warning */}
          {hasChanges && (
            <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl flex items-center gap-2 text-amber-700 text-sm font-medium">
              <AlertCircle className="w-5 h-5 text-amber-600" />
              <span>You have unsaved changes</span>
            </div>
          )}
        </div>

        {/* Caregiver Card */}
        <div className="bg-white rounded-2xl p-8 border border-slate-200 shadow-sm space-y-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-rose-50 rounded-xl flex items-center justify-center">
              <Heart className="w-5 h-5 text-rose-600" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-slate-900">Caregiver</h2>
              <p className="text-slate-500 text-sm">
                A family member or caretaker who gets an email summary of the doses you took, skipped and missed.
              </p>
            </div>
          </div>

          <div className="space-y-4">
            <div>
              <label htmlFor="caregiverName" className="block text-sm font-medium text-slate-700 mb-2">
                Caregiver Name
              </label>
              <input
                id="caregiverName"
                type="text"
                maxLength={100}
                value={caregiver.name}
                onChange={(e) => setCaregiver(prev => ({ ...prev, name: e.target.value }))}
                placeholder="e.g., Jane Doe"
                className="w-full px-4 py-3 bg-white border border-slate-300 text-slate-900 placeholder:text-slate-400 rounded-xl focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 transition"
              />
            </div>

            <div>
              <label htmlFor="caregiverEmail" className="block text-sm font-medium text-slate-700 mb-2">
                Caregiver Email
              </label>
              <input
                id="caregiverEmail"
                type="email"
                maxLength={254}
                value={caregiver.email}
                onChange={(e) => setCaregiver(prev => ({ ...prev, email: e.target.value }))}
                placeholder="e.g., jane@example.com"
                className="w-full px-4 py-3 bg-white border border-slate-300 text-slate-900 placeholder:text-slate-400 rounded-xl focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 transition"
              />
              <p className="text-slate-500 text-sm mt-2">
                Clear the email and save to remove your caregiver.
              </p>
            </div>

            {/* Consent toggle */}
            <div className="flex items-center justify-between gap-4 p-4 bg-slate-50 rounded-xl border border-slate-200">
              <div>
                <p className="font-medium text-slate-900">Share my medication summary</p>
                <p className="text-slate-500 text-sm">
                  I agree that MedRemind emails this person a summary of my medicines and doses.
                  Turn this off at any time to stop the emails.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={caregiver.consent}
                aria-label="Share my medication summary with my caregiver"
                onClick={() => setCaregiver(prev => ({ ...prev, consent: !prev.consent }))}
                className={`relative flex-shrink-0 w-14 h-8 rounded-full transition-colors ${
                  caregiver.consent
                    ? 'bg-teal-600'
                    : 'bg-slate-300'
                }`}
              >
                <div className={`absolute top-1 left-0 w-6 h-6 bg-white rounded-full shadow-sm transition-transform ${
                  caregiver.consent ? 'translate-x-7' : 'translate-x-1'
                }`} />
              </button>
            </div>

            <p className="text-slate-500 text-sm">
              How often a summary is sent is set for each medicine when you add it (7 days unless you change it).
            </p>
          </div>

          {caregiverMessage && (
            <div className={`px-4 py-3 rounded-xl flex items-center gap-2 ${
              caregiverMessage.includes('✅')
                ? 'bg-emerald-50 border border-emerald-200 text-emerald-700'
                : 'bg-red-50 border border-red-200 text-red-700'
            }`}>
              {caregiverMessage.includes('✅') ? (
                <Check className="w-5 h-5 flex-shrink-0" />
              ) : (
                <AlertCircle className="w-5 h-5 flex-shrink-0" />
              )}
              <span>{caregiverMessage}</span>
            </div>
          )}

          {/* Has the caregiver confirmed their address? */}
          {savedCaregiver.email && savedCaregiver.consent && (
            caregiverStatus.verified ? (
              <p className="text-emerald-700 text-sm flex items-center gap-2">
                <Check className="w-4 h-4 flex-shrink-0" />
                {savedCaregiver.email} confirmed their address. Summaries are sent to them.
              </p>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 text-sm">
                <span>
                  Waiting for {savedCaregiver.email} to confirm their address. No summary is sent until they do.
                </span>
                <button
                  type="button"
                  onClick={handleResendConfirmation}
                  disabled={resending}
                  className="px-3 py-1 rounded-lg bg-white border border-amber-300 text-amber-700 hover:bg-amber-100 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {resending ? 'Sending...' : 'Send the email again'}
                </button>
              </div>
            )
          )}

          <button
            onClick={handleSaveCaregiver}
            disabled={!caregiverChanged || caregiverSaving}
            className={`w-full px-6 py-3 font-medium rounded-xl transition-colors flex items-center justify-center gap-2 ${
              caregiverChanged && !caregiverSaving
                ? 'bg-teal-600 hover:bg-teal-700 text-white shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/40'
                : 'bg-slate-100 text-slate-400 cursor-not-allowed'
            }`}
          >
            <Save className="w-5 h-5" />
            {caregiverSaving ? 'Saving...' : 'Save Caregiver'}
          </button>
        </div>

        {/* Info Card */}
        <div className="bg-sky-50 rounded-2xl p-6 border border-sky-200">
          <div className="flex gap-4">
            <SettingsIcon className="w-6 h-6 text-sky-600 flex-shrink-0 mt-0.5" />
            <div>
              <h3 className="font-semibold text-slate-900 mb-2">About Your Settings</h3>
              <ul className="text-sm text-slate-600 space-y-1">
                <li>• <strong>Preferred Language:</strong> Used for medication instructions and report generation</li>
                <li>• <strong>Auto-translate:</strong> Automatically translates AI responses and analysis results</li>
                <li>• <strong>Readability Scores:</strong> Shows text complexity indicators on medical content</li>
                <li>• <strong>Reading Level:</strong> Helps tailor content to your comprehension preference</li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

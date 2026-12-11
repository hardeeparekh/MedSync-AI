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
      <div className="flex items-center justify-center min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950">
        <div className="animate-spin rounded-full h-12 w-12 border-4 border-orange-500 border-t-transparent"></div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 text-white">
      <div className="max-w-2xl mx-auto p-6 space-y-6">
        
        {/* Header */}
        <header className="flex items-center space-x-4">
          <button 
            onClick={() => navigate("/dashboard")}
            className="p-3 hover:bg-slate-800/50 rounded-xl transition-all group"
          >
            <ArrowLeft className="w-6 h-6 group-hover:-translate-x-1 transition-transform" />
          </button>
          <div>
            <h1 className="text-3xl font-bold bg-gradient-to-r from-orange-400 to-rose-400 bg-clip-text text-transparent">
              Settings
            </h1>
            <p className="text-slate-400">Customize your MedSync experience</p>
            <p className="text-slate-400">Customize your MedRemind experience</p>
          </div>
        </header>

        {/* Message Alert */}
        {message && (
          <div className={`px-4 py-3 rounded-lg flex items-center gap-2 ${
            message.includes('✅') 
              ? 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-400' 
              : 'bg-red-500/10 border border-red-500/30 text-red-400'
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
        <div className="bg-slate-900/50 backdrop-blur-xl rounded-2xl p-8 border border-slate-800 space-y-8">
          
          {/* Language Preferences Section */}
          <div>
            <div className="flex items-center gap-3 mb-6">
              <div className="w-10 h-10 bg-gradient-to-br from-cyan-500/20 to-blue-500/20 rounded-lg flex items-center justify-center">
                <Globe className="w-6 h-6 text-cyan-400" />
              </div>
              <h2 className="text-xl font-bold">Language Preferences</h2>
            </div>

            <div className="space-y-4">
              {/* Preferred Language */}
              <div>
                <label className="block text-purple-200 font-semibold mb-2">
                  Preferred Language
                </label>
                <select
                  value={settings.preferredLanguage}
                  onChange={(e) => handleSettingChange('preferredLanguage', e.target.value)}
                  className="w-full px-4 py-3 bg-gray-700 bg-opacity-50 border border-cyan-500 border-opacity-30 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-cyan-500 transition"
                >
                  {supportedLanguages.map(lang => (
                    <option key={lang.code} value={lang.code}>
                      {lang.nativeName} ({lang.name})
                    </option>
                  ))}
                </select>
                <p className="text-slate-400 text-sm mt-2">
                  Display medication instructions and reports in this language
                </p>
              </div>

              {/* Auto-Translate Toggle */}
              <div className="flex items-center justify-between p-4 bg-slate-800/50 rounded-lg border border-slate-700">
                <div className="flex items-center gap-3">
                  <Volume2 className="w-5 h-5 text-cyan-400" />
                  <div>
                    <p className="font-semibold">Auto-translate all content</p>
                    <p className="text-slate-400 text-sm">Automatically translate AI responses and analysis</p>
                  </div>
                </div>
                <button
                  onClick={() => handleSettingChange('autoTranslateAll', !settings.autoTranslateAll)}
                  className={`relative w-14 h-8 rounded-full transition-colors ${
                    settings.autoTranslateAll 
                      ? 'bg-gradient-to-r from-cyan-500 to-blue-500' 
                      : 'bg-slate-700'
                  }`}
                >
                  <div className={`absolute top-1 w-6 h-6 bg-white rounded-full transition-transform ${
                    settings.autoTranslateAll ? 'translate-x-7' : 'translate-x-1'
                  }`} />
                </button>
              </div>
            </div>
          </div>

          {/* Readability Preferences Section */}
          <div className="pt-6 border-t border-slate-700">
            <div className="flex items-center gap-3 mb-6">
              <div className="w-10 h-10 bg-gradient-to-br from-green-500/20 to-emerald-500/20 rounded-lg flex items-center justify-center">
                <Eye className="w-6 h-6 text-green-400" />
              </div>
              <h2 className="text-xl font-bold">Readability Settings</h2>
            </div>

            <div className="space-y-4">
              {/* Show Readability Scores Toggle */}
              <div className="flex items-center justify-between p-4 bg-slate-800/50 rounded-lg border border-slate-700">
                <div className="flex items-center gap-3">
                  <Eye className="w-5 h-5 text-green-400" />
                  <div>
                    <p className="font-semibold">Show readability scores</p>
                    <p className="text-slate-400 text-sm">Display reading level badges on reports and analysis</p>
                  </div>
                </div>
                <button
                  onClick={() => handleSettingChange('showReadabilityScores', !settings.showReadabilityScores)}
                  className={`relative w-14 h-8 rounded-full transition-colors ${
                    settings.showReadabilityScores
                      ? 'bg-gradient-to-r from-green-500 to-emerald-500'
                      : 'bg-slate-700'
                  }`}
                >
                  <div className={`absolute top-1 w-6 h-6 bg-white rounded-full transition-transform ${
                    settings.showReadabilityScores ? 'translate-x-7' : 'translate-x-1'
                  }`} />
                </button>
              </div>

              {/* Target Reading Level */}
              <div>
                <label className="block text-purple-200 font-semibold mb-2">
                  Target Reading Level
                </label>
                <select
                  value={settings.targetReadingLevel}
                  onChange={(e) => handleSettingChange('targetReadingLevel', e.target.value)}
                  disabled={!settings.showReadabilityScores}
                  className="w-full px-4 py-3 bg-gray-700 bg-opacity-50 border border-green-500 border-opacity-30 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-green-500 transition disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {READING_LEVELS.map(level => (
                    <option key={level.value} value={level.value}>
                      {level.label}
                    </option>
                  ))}
                </select>
                <p className="text-slate-400 text-sm mt-2">
                  Adjust medical content complexity to match your comfort level
                </p>
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="pt-6 border-t border-slate-700 flex gap-3">
            <button
              onClick={handleResetDefaults}
              className="flex-1 px-6 py-3 bg-slate-700 hover:bg-slate-600 text-white font-semibold rounded-lg transition-all flex items-center justify-center gap-2"
            >
              <RotateCcw className="w-5 h-5" />
              Reset to Defaults
            </button>
            <button
              onClick={handleSaveSettings}
              disabled={!hasChanges || saving}
              className={`flex-1 px-6 py-3 font-semibold rounded-lg transition-all flex items-center justify-center gap-2 ${
                hasChanges && !saving
                  ? 'bg-gradient-to-r from-cyan-500 to-blue-500 hover:from-cyan-600 hover:to-blue-600 text-white'
                  : 'bg-slate-700 text-slate-400 cursor-not-allowed'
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
            <div className="p-4 bg-orange-500/10 border border-orange-500/30 rounded-lg flex items-center gap-2 text-orange-400">
              <AlertCircle className="w-5 h-5" />
              <span>You have unsaved changes</span>
            </div>
          )}
        </div>

        {/* Caregiver Card */}
        <div className="bg-slate-900/50 backdrop-blur-xl rounded-2xl p-8 border border-slate-800 space-y-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-gradient-to-br from-rose-500/20 to-pink-500/20 rounded-lg flex items-center justify-center">
              <Heart className="w-6 h-6 text-rose-400" />
            </div>
            <div>
              <h2 className="text-xl font-bold">Caregiver</h2>
              <p className="text-slate-400 text-sm">
                A family member or caretaker who gets an email summary of the doses you took, skipped and missed.
              </p>
            </div>
          </div>

          <div className="space-y-4">
            <div>
              <label htmlFor="caregiverName" className="block text-purple-200 font-semibold mb-2">
                Caregiver Name
              </label>
              <input
                id="caregiverName"
                type="text"
                maxLength={100}
                value={caregiver.name}
                onChange={(e) => setCaregiver(prev => ({ ...prev, name: e.target.value }))}
                placeholder="e.g., Jane Doe"
                className="w-full px-4 py-3 bg-gray-700 bg-opacity-50 border border-rose-500 border-opacity-30 rounded-lg text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-rose-500 transition"
              />
            </div>

            <div>
              <label htmlFor="caregiverEmail" className="block text-purple-200 font-semibold mb-2">
                Caregiver Email
              </label>
              <input
                id="caregiverEmail"
                type="email"
                maxLength={254}
                value={caregiver.email}
                onChange={(e) => setCaregiver(prev => ({ ...prev, email: e.target.value }))}
                placeholder="e.g., jane@example.com"
                className="w-full px-4 py-3 bg-gray-700 bg-opacity-50 border border-rose-500 border-opacity-30 rounded-lg text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-rose-500 transition"
              />
              <p className="text-slate-400 text-sm mt-2">
                Clear the email and save to remove your caregiver.
              </p>
            </div>

            {/* Consent toggle */}
            <div className="flex items-center justify-between gap-4 p-4 bg-slate-800/50 rounded-lg border border-slate-700">
              <div>
                <p className="font-semibold">Share my medication summary</p>
                <p className="text-slate-400 text-sm">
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
                    ? 'bg-gradient-to-r from-rose-500 to-pink-500'
                    : 'bg-slate-700'
                }`}
              >
                <div className={`absolute top-1 w-6 h-6 bg-white rounded-full transition-transform ${
                  caregiver.consent ? 'translate-x-7' : 'translate-x-1'
                }`} />
              </button>
            </div>

            <p className="text-slate-400 text-sm">
              How often a summary is sent is set for each medicine when you add it (7 days unless you change it).
            </p>
          </div>

          {caregiverMessage && (
            <div className={`px-4 py-3 rounded-lg flex items-center gap-2 ${
              caregiverMessage.includes('✅')
                ? 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-400'
                : 'bg-red-500/10 border border-red-500/30 text-red-400'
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
              <p className="text-emerald-400 text-sm flex items-center gap-2">
                <Check className="w-4 h-4 flex-shrink-0" />
                {savedCaregiver.email} confirmed their address. Summaries are sent to them.
              </p>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-300 text-sm">
                <span>
                  Waiting for {savedCaregiver.email} to confirm their address. No summary is sent until they do.
                </span>
                <button
                  type="button"
                  onClick={handleResendConfirmation}
                  disabled={resending}
                  className="px-3 py-1 rounded-lg bg-amber-500/20 border border-amber-500/40 hover:bg-amber-500/30 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {resending ? 'Sending...' : 'Send the email again'}
                </button>
              </div>
            )
          )}

          <button
            onClick={handleSaveCaregiver}
            disabled={!caregiverChanged || caregiverSaving}
            className={`w-full px-6 py-3 font-semibold rounded-lg transition-all flex items-center justify-center gap-2 ${
              caregiverChanged && !caregiverSaving
                ? 'bg-gradient-to-r from-rose-500 to-pink-500 hover:from-rose-600 hover:to-pink-600 text-white'
                : 'bg-slate-700 text-slate-400 cursor-not-allowed'
            }`}
          >
            <Save className="w-5 h-5" />
            {caregiverSaving ? 'Saving...' : 'Save Caregiver'}
          </button>
        </div>

        {/* Info Card */}
        <div className="bg-gradient-to-br from-blue-500/10 to-cyan-500/10 backdrop-blur-xl rounded-2xl p-6 border border-cyan-500/30">
          <div className="flex gap-4">
            <SettingsIcon className="w-6 h-6 text-cyan-400 flex-shrink-0 mt-1" />
            <div>
              <h3 className="font-semibold mb-2">About Your Settings</h3>
              <ul className="text-sm text-slate-300 space-y-1">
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

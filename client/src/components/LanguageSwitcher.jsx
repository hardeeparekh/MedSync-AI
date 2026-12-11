import React, { useState, useRef, useEffect } from 'react';
import { ChevronDown, Globe } from 'lucide-react';
import { useLanguage } from '../hooks/useTranslation';

export const LanguageSwitcher = ({ className = '' }) => {
  const { language, supportedLanguages, setLanguage, loading } = useLanguage();
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef(null);


  const getNativeLanguageName = (code) => {
    const lang = supportedLanguages.find(l => l.code === code);
    return lang?.nativeName || code.toUpperCase();
  };

  const handleLanguageSelect = (newLanguage) => {
    setLanguage(newLanguage);
    setIsOpen(false);
  };

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  if (loading) {
    return (
      <div className={`flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-100 ${className}`}>
        <Globe size={18} className="text-slate-400" />
        <span className="text-sm text-slate-500">Loading...</span>
      </div>
    );
  }

  return (
    <div ref={dropdownRef} className={`relative inline-block ${className}`}>
      {/* Button */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-700 font-medium text-sm transition-colors duration-200 border border-slate-300 shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/40"
        aria-label="Change language"
        aria-expanded={isOpen}
        aria-haspopup="listbox"
      >
        <Globe size={18} className="text-teal-600" />
        <span>{getNativeLanguageName(language)}</span>
        <ChevronDown
          size={16}
          className={`text-slate-500 transition-transform duration-200 ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {/* Dropdown Menu */}
      {isOpen && (
        <div
          className="absolute right-0 mt-2 w-48 bg-white border border-slate-200 rounded-xl shadow-lg z-50"
          role="listbox"
        >
          <div className="p-2">
            {supportedLanguages.map((lang) => (
              <button
                key={lang.code}
                onClick={() => handleLanguageSelect(lang.code)}
                className={`w-full text-left px-3 py-2 rounded-lg text-sm transition-colors duration-150 ${
                  language === lang.code
                    ? 'bg-teal-50 text-teal-700 font-semibold'
                    : 'text-slate-700 hover:bg-slate-50'
                }`}
                role="option"
                aria-selected={language === lang.code}
              >
                <div className="flex items-center justify-between">
                  <span>{lang.nativeName}</span>
                  {language === lang.code && (
                    <span className="text-teal-600 font-bold">✓</span>
                  )}
                </div>
                <div className="text-xs text-slate-500">{lang.name}</div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

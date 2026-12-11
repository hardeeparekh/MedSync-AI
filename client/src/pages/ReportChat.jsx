import { API_BASE_URL } from "../config.js";
import React, { useState, useEffect, useRef } from 'react';
import { Send, FileText, ChevronDown, User, Bot, Loader, Globe } from 'lucide-react';
import { useLanguage } from '../hooks/useTranslation';
import axios from 'axios';

const ReportChat = () => {
  const [reports, setReports] = useState([]);
  const [selectedReport, setSelectedReport] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [localUser, setLocalUser] = useState(null);
  const [selectedLanguage, setSelectedLanguage] = useState('en');
  const [translatingMessage, setTranslatingMessage] = useState(null);
  const { language, supportedLanguages, translateText } = useLanguage();
  const chatEndRef = useRef(null);

  useEffect(() => {
    const user = JSON.parse(localStorage.getItem("user"));
    if (user) {
      setLocalUser(user);
      fetchReports(user);
    }
    setSelectedLanguage(language);
  }, [language]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // The server reads the user from the login token.
  const authConfig = () => ({
    headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
  });

  const fetchReports = async () => {
    try {
      const response = await axios.post(`${API_BASE_URL}/api/agents/reports`, {}, authConfig());
      setReports(response.data.reports);
    } catch (error) {
      console.error('Error fetching reports:', error);
    }
  };

  const handleSendMessage = async () => {
    if (!input.trim() || !selectedReport || loading) return;

    let questionToSend = input;

    // Translate question if needed
    if (selectedLanguage !== 'en') {
      setTranslatingMessage('Translating question...');
      try {
        questionToSend = await translateText(input, 'en', 'medical');
      } catch (err) {
        console.warn('Translation failed, using original:', err);
      } finally {
        setTranslatingMessage(null);
      }
    }

    const userMessage = {
      role: 'user',
      content: input,
      timestamp: new Date().toISOString(),
      language: selectedLanguage,
    };
    setMessages(prev => [...prev, userMessage]);
    setInput('');
    setLoading(true);

    try {
      const response = await axios.post(`${API_BASE_URL}/api/agents/chat`, {
        question: questionToSend,
        reportId: selectedReport._id
      }, authConfig());

      let replyText = response.data.reply;

      // Translate reply to user's selected language if needed
      if (selectedLanguage !== 'en') {
        try {
          replyText = await translateText(replyText, selectedLanguage, 'medical');
        } catch (err) {
          console.warn('Reply translation failed, showing original:', err);
        }
      }

      const assistantMessage = {
        role: 'assistant',
        content: replyText,
        timestamp: new Date().toISOString(),
        language: selectedLanguage,
      };
      setMessages(prev => [...prev, assistantMessage]);
    } catch (error) {
      const errorMessage = {
        role: 'error',
        content: 'Failed to get response. Please try again.',
        timestamp: new Date().toISOString()
      };
      setMessages(prev => [...prev, errorMessage]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <header className="sticky top-0 z-10 bg-white/90 border-b border-slate-200 px-6 py-4 flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-xl bg-teal-600 text-white flex items-center justify-center shadow-sm"><FileText className="w-5 h-5" /></div>
          <h1 className="text-xl font-semibold text-slate-900">Report Chat</h1>
        </div>
        
        <div className="flex items-center gap-4 flex-1 min-w-fit justify-end">
          {/* Language selector */}
          <div className="flex items-center gap-2 bg-white px-3 py-2 rounded-xl border border-slate-300">
            <Globe size={16} className="text-teal-600" />
            <select
              value={selectedLanguage}
              onChange={(e) => setSelectedLanguage(e.target.value)}
              className="bg-transparent text-slate-700 text-sm focus:outline-none"
            >
              {supportedLanguages.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.nativeName}
                </option>
              ))}
            </select>
          </div>

          {/* Report selector */}
          <div className="relative w-56">
            <select
              value={selectedReport ? selectedReport._id : ''}
              onChange={(e) => {
                const report = reports.find(r => r._id === e.target.value);
                setSelectedReport(report);
                setMessages([]);
              }}
              className="w-full px-4 py-2 bg-white border border-slate-300 text-slate-900 placeholder:text-slate-400 rounded-xl focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 transition-all appearance-none text-sm"
            >
              <option value="" disabled>Select a report to discuss</option>
              {reports.map(report => (
                <option key={report._id} value={report._id}>{report.filename}</option>
              ))}
            </select>
            <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400 pointer-events-none" />
          </div>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto p-4 space-y-4">
        {messages.length === 0 ? (
          <div className="flex items-center justify-center h-full">
            <div className="text-center">
              <div className="w-16 h-16 rounded-2xl bg-teal-50 text-teal-600 flex items-center justify-center mx-auto mb-4"><FileText className="w-8 h-8" /></div>
              <h2 className="text-2xl font-semibold text-slate-900">Select a Report</h2>
              <p className="text-slate-500 mt-1">Choose a report from the dropdown above to start chatting.</p>
            </div>
          </div>
        ) : (
          messages.map((msg, idx) => (
            <div key={idx} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div className={`flex items-start space-x-2 max-w-[80%] ${msg.role === 'user' ? 'flex-row-reverse space-x-reverse' : ''}`}>
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 ${msg.role === 'user' ? 'bg-slate-200 text-slate-600' : 'bg-teal-50 text-teal-600'}`}>
                  {msg.role === 'user' ? <User className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
                </div>
                <div className={`px-3 py-2 rounded-xl ${msg.role === 'user' ? 'bg-teal-600 text-white shadow-sm' : msg.role === 'error' ? 'bg-red-50 border border-red-200 text-red-700' : 'bg-white border border-slate-200 text-slate-800 shadow-sm'}`}>
                  <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">{msg.content}</p>
                  {msg.language && msg.language !== 'en' && (
                    <p className="text-xs opacity-70 mt-1 italic">({supportedLanguages.find(l => l.code === msg.language)?.nativeName || msg.language})</p>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
        {translatingMessage && (
          <div className="flex justify-start">
            <div className="flex items-start space-x-2">
              <div className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 bg-teal-50 text-teal-600">
                <Loader className="w-4 h-4 animate-spin" />
              </div>
              <div className="px-3 py-2 rounded-xl bg-white border border-slate-200 shadow-sm">
                <p className="text-sm text-slate-500 italic">{translatingMessage}</p>
              </div>
            </div>
          </div>
        )}
        <div ref={chatEndRef} />
      </main>

      <footer className="bg-white border-t border-slate-200 p-4">
        <div className="flex items-center space-x-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSendMessage()}
            placeholder={selectedReport ? `Ask about ${selectedReport.filename}...` : "Select a report first..."}
            className="w-full px-4 py-3 bg-white border border-slate-300 text-slate-900 placeholder:text-slate-400 rounded-xl focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 transition-all disabled:bg-slate-50"
            disabled={!selectedReport || loading}
          />
          <button
            onClick={handleSendMessage}
            disabled={!input.trim() || !selectedReport || loading}
            className="px-4 py-3 bg-teal-600 hover:bg-teal-700 text-white font-medium rounded-xl shadow-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/40 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? <Loader className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
          </button>
        </div>
      </footer>
    </div>
  );
};

export default ReportChat;
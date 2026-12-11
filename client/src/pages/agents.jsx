import { API_BASE_URL } from "../config.js";
import React, { useState, useRef, useEffect } from 'react';
import { 
  Brain, Heart, Pill, Activity, Send, Sparkles, 
  ChevronDown, ChevronUp, Loader, User, Bot,
  Zap, Shield, Target, TrendingUp, X, Menu
} from 'lucide-react';

export default function MultiAgentChat() {
  const [activeAgent, setActiveAgent] = useState(0);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [messages, setMessages] = useState({
    0: [],
    1: [],
    2: [],
    3: []
  });
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const chatEndRef = useRef(null);

  const agents = [
    {
      id: 0,
      name: 'Medical Knowledge',
      endpoint: `${API_BASE_URL}/api/agents/medical`,
      icon: Brain,
      chip: 'bg-violet-50 text-violet-600',
      accentColor: 'text-violet-600',
      borderColor: 'border-violet-200',
      description: 'Advanced medical knowledge & research',
      badge: 'General Health',
      complexity: 'Deep Learning Model'
    },
    {
      id: 1,
      name: 'Personal Health',
      endpoint: `${API_BASE_URL}/api/agents/personal-health`,
      icon: Heart,
      chip: 'bg-rose-50 text-rose-600',
      accentColor: 'text-rose-600',
      borderColor: 'border-rose-200',
      description: 'Your personalized health companion',
      badge: 'Context-Aware',
      complexity: 'Memory-Enhanced AI'
    },
    {
      id: 2,
      name: 'Medication Specialist',
      endpoint: `${API_BASE_URL}/api/agents/medicine`,
      icon: Pill,
      chip: 'bg-sky-50 text-sky-600',
      accentColor: 'text-sky-600',
      borderColor: 'border-sky-200',
      description: 'Pharmaceutical intelligence system',
      badge: 'Drug Database',
      complexity: 'Multi-Source Analysis'
    },
    {
      id: 3,
      name: 'Emergency Triage',
      endpoint: `${API_BASE_URL}/api/agents/emergency`,
      icon: Activity,
      chip: 'bg-amber-50 text-amber-600',
      accentColor: 'text-amber-600',
      borderColor: 'border-amber-200',
      description: 'Critical assessment & response',
      badge: 'Real-Time',
      complexity: 'Priority Algorithm'
    }
  ];


  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleAgentChange = (newAgent) => {
    if (newAgent === activeAgent) return;
    setIsTransitioning(true);
    setTimeout(() => {
      setActiveAgent(newAgent);
      setIsTransitioning(false);
    }, 300);
  };

  const handleSendMessage = async () => {
    if (!input.trim() || loading) return;

    const userMessage = {
      role: 'user',
      content: input,
      timestamp: new Date().toISOString()
    };

    setMessages(prev => ({
      ...prev,
      [activeAgent]: [...prev[activeAgent], userMessage]
    }));
    setInput('');
    setLoading(true);

    try {
      // Get the user data from localStorage
      const user = JSON.parse(localStorage.getItem('user') || '{}');
      
      const response = await fetch(agents[activeAgent].endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          // The server identifies the user from the login token
          Authorization: `Bearer ${localStorage.getItem('token')}`,
        },
        body: JSON.stringify({ 
          input: userMessage.content,
          user: user // Display details only; the id comes from the token
        })
      });

      const data = await response.json();

      const assistantMessage = {
        role: 'assistant',
        content: data.output || 'No response received',
        timestamp: new Date().toISOString()
      };

      setMessages(prev => ({
        ...prev,
        [activeAgent]: [...prev[activeAgent], assistantMessage]
      }));
    } catch (error) {
      const errorMessage = {
        role: 'error',
        content: 'Failed to get response. Please try again.',
        timestamp: new Date().toISOString()
      };
      setMessages(prev => ({
        ...prev,
        [activeAgent]: [...prev[activeAgent], errorMessage]
      }));
    } finally {
      setLoading(false);
    }
  };

  const currentAgent = agents[activeAgent];

  return (
    <div className="h-screen bg-slate-50 text-slate-900 relative overflow-hidden">

      <div className="relative z-10 flex h-screen">
        
        {/* Left Sidebar - Agent Cards */}
        <aside className={`${sidebarOpen ? 'w-72' : 'w-0'} bg-white border-r border-slate-200 transition-all duration-300 overflow-hidden flex flex-col`}>
          <div className="p-4 flex-1 flex flex-col">
            {/* Header */}
            <div className="mb-4">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center space-x-2">
                  <div className="w-10 h-10 rounded-xl bg-teal-600 text-white flex items-center justify-center shadow-sm">
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <div>
                    <h1 className="text-lg font-semibold text-slate-900">MedRemind</h1>
                    <p className="text-xs text-slate-500">Multi-Agent AI</p>
                  </div>
                </div>
              </div>
              <div className="flex items-center space-x-2 text-xs">
                <div className="px-2 py-1 bg-emerald-50 text-emerald-700 rounded-md border border-emerald-200 flex items-center space-x-1">
                  <div className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse" />
                  <span>4 Active</span>
                </div>
                <div className="px-2 py-1 bg-slate-50 text-slate-600 rounded-md border border-slate-200 text-xs">
                  Orchestration
                </div>
              </div>
            </div>

            {/* Agent Cards */}
            <div className="flex-1 overflow-y-auto space-y-3 pr-2">
              {agents.map((agent, idx) => (
                <button
                  key={idx}
                  onClick={() => handleAgentChange(idx)}
                  className={`w-full transition-all duration-300 ${
                    idx === activeAgent 
                      ? '' 
                      : 'opacity-80 hover:opacity-100'
                  }`}
                >
                  <div className={`rounded-xl p-3 border transition-colors ${
                    idx === activeAgent 
                      ? 'ring-2 ring-teal-500 bg-teal-50 border-transparent' 
                      : 'bg-white border-slate-200 hover:bg-slate-50'
                  }`}>
                    <div className="flex items-center space-x-2 mb-2">
                      <div className={`w-10 h-10 ${agent.chip} rounded-lg flex items-center justify-center flex-shrink-0`}>
                        <agent.icon className="w-5 h-5" />
                      </div>
                      <div className="text-left flex-1 min-w-0">
                        <h3 className="font-semibold text-sm text-slate-900 truncate">{agent.name}</h3>
                        <p className="text-xs text-slate-500 truncate">{agent.description}</p>
                      </div>
                    </div>
                    
                    <div className="flex items-center justify-between text-xs">
                      <span className={`px-2 py-0.5 ${agent.accentColor} bg-white rounded-md border ${agent.borderColor}`}>
                        {agent.badge}
                      </span>
                      <div className="flex items-center space-x-1">
                        <Zap className={`w-3 h-3 ${agent.accentColor}`} />
                        <span className="text-slate-500 text-xs">{messages[idx].length}</span>
                      </div>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </aside>

        {/* Vertical Slider - Separate from cards */}
        <div className="w-12 bg-white border-r border-slate-200 flex items-center justify-center relative">
          {/* Track Line */}
          <div className="absolute w-0.5 h-3/4 bg-slate-200 rounded-full">
            <div 
              className="w-0.5 bg-teal-500 rounded-full transition-all duration-700"
              style={{ height: `${((activeAgent + 1) / 4) * 100}%` }}
            />
          </div>

          {/* Agent Position Indicators */}
          <div className="absolute h-3/4 flex flex-col justify-between">
            {agents.map((agent, idx) => (
              <button
                key={idx}
                onClick={() => handleAgentChange(idx)}
                className={`w-3 h-3 rounded-full transition-all duration-300 ${
                  idx === activeAgent 
                    ? 'bg-teal-600 ring-4 ring-teal-100 scale-125' 
                    : 'bg-slate-300 scale-100 hover:scale-125 hover:bg-slate-400'
                }`}
              />
            ))}
          </div>

          {/* Navigation Buttons */}
          <div className="absolute bottom-4 flex flex-col space-y-2">
            <button
              onClick={() => handleAgentChange(Math.max(0, activeAgent - 1))}
              disabled={activeAgent === 0}
              className={`p-1.5 rounded-lg transition-all ${
                activeAgent === 0 
                  ? 'bg-slate-50 text-slate-300 cursor-not-allowed' 
                  : 'bg-white border border-slate-200 hover:bg-slate-100 text-slate-600'
              }`}
            >
              <ChevronUp className="w-4 h-4" />
            </button>
            <button
              onClick={() => handleAgentChange(Math.min(3, activeAgent + 1))}
              disabled={activeAgent === 3}
              className={`p-1.5 rounded-lg transition-all ${
                activeAgent === 3 
                  ? 'bg-slate-50 text-slate-300 cursor-not-allowed' 
                  : 'bg-white border border-slate-200 hover:bg-slate-100 text-slate-600'
              }`}
            >
              <ChevronDown className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Main Chat Area */}
        <main className="flex-1 flex flex-col min-w-0">
          
          {/* Agent Header - Compact */}
          <header className={`bg-white/90 border-b border-slate-200 px-4 py-3 transition-all duration-500 ${isTransitioning ? 'opacity-0' : 'opacity-100'}`}>
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-3 flex-1 min-w-0">
                <button onClick={() => setSidebarOpen(!sidebarOpen)} className="p-2 text-slate-600 hover:bg-slate-100 rounded-lg transition-all lg:hidden">
                  {sidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
                </button>
                <div className={`w-12 h-12 ${currentAgent.chip} rounded-xl flex items-center justify-center flex-shrink-0`}>
                  <currentAgent.icon className="w-6 h-6" />
                </div>
                <div className="min-w-0 flex-1">
                  <h2 className="text-xl font-semibold text-slate-900 truncate">{currentAgent.name}</h2>
                  <p className="text-slate-500 text-xs truncate">{currentAgent.description}</p>
                </div>
              </div>

              <div className="flex items-center space-x-2 flex-shrink-0">
                <div className={`px-3 py-1.5 ${currentAgent.chip} rounded-lg text-xs font-medium`}>
                  #{activeAgent + 1}
                </div>
                <button onClick={() => window.location.href = '/dashboard'} className="px-3 py-1.5 bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded-lg text-xs font-medium transition-colors hidden sm:block">
                  Dashboard
                </button>
              </div>
            </div>
          </header>

          {/* Messages Area - Optimized height */}
          <div className={`flex-1 overflow-y-auto px-4 py-3 space-y-3 transition-all duration-500 ${isTransitioning ? 'opacity-0 scale-95' : 'opacity-100 scale-100'}`}>
            {messages[activeAgent].length === 0 ? (
              <div className="flex items-center justify-center h-full">
                <div className="text-center space-y-3 max-w-md px-4">
                  <div className={`w-16 h-16 ${currentAgent.chip} rounded-2xl flex items-center justify-center mx-auto`}>
                    <currentAgent.icon className="w-8 h-8" />
                  </div>
                  <h3 className="text-xl font-semibold text-slate-900">Start Conversation</h3>
                  <p className="text-slate-500 text-sm">Ask me anything about {currentAgent.description.toLowerCase()}</p>
                  <div className="grid grid-cols-1 gap-2 mt-4">
                    {activeAgent === 0 && (
                      <>
                        <button onClick={() => setInput("What are the symptoms of diabetes?")} className="px-3 py-2 bg-white border border-slate-200 text-slate-700 hover:border-teal-300 hover:bg-teal-50 rounded-lg text-xs text-left transition-colors">
                          "What are the symptoms of diabetes?"
                        </button>
                        <button onClick={() => setInput("Explain cardiovascular disease")} className="px-3 py-2 bg-white border border-slate-200 text-slate-700 hover:border-teal-300 hover:bg-teal-50 rounded-lg text-xs text-left transition-colors">
                          "Explain cardiovascular disease"
                        </button>
                      </>
                    )}
                    {activeAgent === 1 && (
                      <>
                        <button onClick={() => setInput("Track my blood pressure")} className="px-3 py-2 bg-white border border-slate-200 text-slate-700 hover:border-teal-300 hover:bg-teal-50 rounded-lg text-xs text-left transition-colors">
                          "Track my blood pressure"
                        </button>
                        <button onClick={() => setInput("Show my health trends")} className="px-3 py-2 bg-white border border-slate-200 text-slate-700 hover:border-teal-300 hover:bg-teal-50 rounded-lg text-xs text-left transition-colors">
                          "Show my health trends"
                        </button>
                      </>
                    )}
                    {activeAgent === 2 && (
                      <>
                        <button onClick={() => setInput("What are side effects of aspirin?")} className="px-3 py-2 bg-white border border-slate-200 text-slate-700 hover:border-teal-300 hover:bg-teal-50 rounded-lg text-xs text-left transition-colors">
                          "What are side effects of aspirin?"
                        </button>
                        <button onClick={() => setInput("Check drug interactions")} className="px-3 py-2 bg-white border border-slate-200 text-slate-700 hover:border-teal-300 hover:bg-teal-50 rounded-lg text-xs text-left transition-colors">
                          "Check drug interactions"
                        </button>
                      </>
                    )}
                    {activeAgent === 3 && (
                      <>
                        <button onClick={() => setInput("I have chest pain")} className="px-3 py-2 bg-white border border-slate-200 text-slate-700 hover:border-teal-300 hover:bg-teal-50 rounded-lg text-xs text-left transition-colors">
                          "I have chest pain"
                        </button>
                        <button onClick={() => setInput("Severe headache assessment")} className="px-3 py-2 bg-white border border-slate-200 text-slate-700 hover:border-teal-300 hover:bg-teal-50 rounded-lg text-xs text-left transition-colors">
                          "Severe headache assessment"
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <>
                {messages[activeAgent].map((msg, idx) => (
                  <div key={idx} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                    <div className={`flex items-start space-x-2 max-w-[80%] ${msg.role === 'user' ? 'flex-row-reverse space-x-reverse' : ''}`}>
                      <div className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 ${
                        msg.role === 'user' 
                          ? 'bg-slate-200 text-slate-600' 
                          : currentAgent.chip
                      }`}>
                        {msg.role === 'user' ? <User className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
                      </div>
                      <div className={`flex-1 ${msg.role === 'user' ? 'items-end' : 'items-start'} flex flex-col min-w-0`}>
                        <div className={`px-3 py-2 rounded-xl ${
                          msg.role === 'user' 
                            ? 'bg-teal-600 text-white shadow-sm' 
                            : msg.role === 'error'
                            ? 'bg-red-50 border border-red-200 text-red-700'
                            : 'bg-white border border-slate-200 text-slate-800 shadow-sm'
                        }`}>
                          <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">{msg.content}</p>
                        </div>
                        <span className="text-xs text-slate-500 mt-1 px-1">
                          {new Date(msg.timestamp).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
                <div ref={chatEndRef} />
              </>
            )}
          </div>

          {/* Input Area - Compact */}
          <div className="bg-white border-t border-slate-200 px-4 py-3">
            <div className="flex items-end space-x-2">
              <div className="flex-1 relative">
                <textarea
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSendMessage();
                    }
                  }}
                  placeholder={`Ask ${currentAgent.name}...`}
                  rows="2"
                  className="w-full px-3 py-2 bg-white border border-slate-300 text-slate-900 placeholder:text-slate-400 rounded-xl focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 transition-all resize-none text-sm"
                  disabled={loading}
                />
              </div>
              <button
                onClick={handleSendMessage}
                disabled={!input.trim() || loading}
                className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-xl font-medium shadow-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/40 disabled:opacity-50 disabled:cursor-not-allowed flex items-center space-x-2 h-[52px] flex-shrink-0"
              >
                {loading ? (
                  <Loader className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                <span className="hidden sm:inline">Send</span>
              </button>
            </div>
            <p className="text-xs text-slate-500 mt-1.5 text-center">
              {currentAgent.complexity} • Secure & Private
            </p>
          </div>
        </main>
      </div>
    </div>
  );
}
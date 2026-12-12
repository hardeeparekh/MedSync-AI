import { API_BASE_URL } from "../config.js";
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { GoogleLogin } from '@react-oauth/google';
import { Pill, Heart, Clock, TrendingUp, Sparkles, ArrowRight, Shield, Zap, Mail } from 'lucide-react';

const EMPTY_FORM = {
  name: "", email: "", password: "",
  // Optional: the person who gets the medication summary emails
  caregiverName: "", caregiverEmail: "", caregiverConsent: false,
};

export default function LandingPage() {
  const [isLogin, setIsLogin] = useState(true);
  const [mousePosition, setMousePosition] = useState({ x: 0, y: 0 });
  const [form, setForm] = useState(EMPTY_FORM);
  const navigate = useNavigate();

  useEffect(() => {
    const handleMouseMove = (e) => {
      setMousePosition({ x: e.clientX, y: e.clientY });
    };
    window.addEventListener('mousemove', handleMouseMove);
    return () => window.removeEventListener('mousemove', handleMouseMove);
  }, []);

  const handleChange = (e) => {
    const { name, type, checked, value } = e.target;
    setForm({ ...form, [name]: type === "checkbox" ? checked : value });
  };

  // Helper: extracts token from various possible response shapes
  const extractToken = (data) => {
    return data.token || data.accessToken || data.jwt || data.data?.token || null;
  };

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    try {
      const res = await fetch(`${API_BASE_URL}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: form.email, password: form.password })
      });

      const data = await res.json();

      // FIX 1: was `res.error` (always undefined) — now correctly uses `!res.ok`
      if (!res.ok) {
        alert("Login failed: " + (data.message || "Invalid credentials"));
        return;
      }

      // FIX 2: safely extract token regardless of response shape
      const token = extractToken(data);
      if (!token) {
        console.error("No token found in response. Keys received:", Object.keys(data));
        alert("Login failed: Server did not return a token.");
        return;
      }

      // FIX 3: store raw token (no "Bearer " prefix) — prefix is added at request time
      localStorage.setItem("token", token);
      localStorage.setItem("user", JSON.stringify(data.user ?? {}));

      console.log("Login successful:", data.user);
      navigate("/dashboard");
    } catch (error) {
      alert("Login failed: " + error.message);
    }
  };

  const handleGoogleSuccess = async (credentialResponse) => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/auth/google`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ credential: credentialResponse.credential })
      });
      const data = await res.json();
      if (res.ok && data.token) {
        localStorage.setItem("token", data.token);
        localStorage.setItem("user", JSON.stringify(data.user));
        navigate("/dashboard");
      } else {
        alert("Google Login failed: " + (data.message || "Unknown error"));
      }
    } catch (err) {
      alert("An error occurred during Google Login: " + err.message);
    }
  };

    const handleSignupSubmit = async (e) => {
    e.preventDefault();
    // A caregiver email is only stored together with consent to share.
    if ((form.caregiverEmail || "").trim() && !form.caregiverConsent) {
      alert("Please tick the box to agree to share your medication summary with your caregiver, or clear the caregiver email.");
      return;
    }
    try {
      const res = await fetch(`${API_BASE_URL}/api/auth/signup`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });

      const data = await res.json();

      if (!res.ok) {
        alert("Signup failed: " + (data.message || "Please try again"));
        return;
      }

      // Backend sends OTP first — hand off to /signup where OTP UI lives
      if (data.requiresVerification) {
        alert("We've sent a 6-digit code to " + data.email + ". Enter it on the next page.");
        navigate("/signup?email=" + encodeURIComponent(data.email));
        return;
      }

      // Fallback: legacy flow where token comes back directly
      const token = extractToken(data);
      if (!token) {
        console.error("No token found in signup response. Keys received:", Object.keys(data));
        alert("Signup failed: Server did not return a token.");
        return;
      }

      localStorage.setItem("token", token);
      localStorage.setItem("user", JSON.stringify(data.user ?? {}));
      navigate("/health");
    } catch (error) {
      alert("Signup failed: " + error.message);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 overflow-x-hidden relative scroll-smooth">

      {/* Header */}
      <nav className="sticky top-0 z-20 px-6 py-4 flex justify-between items-center bg-white/90 border-b border-slate-200">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-xl bg-teal-600 text-white flex items-center justify-center shadow-sm">
            <Pill className="w-6 h-6" />
          </div>
          <span className="text-lg font-semibold text-slate-900">
            MedRemind
          </span>
        </div>
        <div className="hidden md:flex items-center space-x-8">
          <a href="#features" className="text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors">Features</a>
          <a href="#about" className="text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors">About</a>
          <a href="#contact" className="text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors">Contact</a>
        </div>
      </nav>

      {/* Main Content */}
      <div className="relative z-10 max-w-7xl mx-auto px-6 py-16 grid lg:grid-cols-2 gap-12 items-center">
        
        {/* Left Side - Hero Content */}
        <div className="space-y-8">
          <div className="inline-flex items-center space-x-2 bg-teal-50 px-4 py-2 rounded-full border border-teal-200">
            <Sparkles className="w-4 h-4 text-teal-600" />
            <span className="text-sm font-medium text-teal-700">MedRemind 2026</span>
          </div>

          <h1 className="text-5xl md:text-6xl font-semibold tracking-tight leading-tight text-slate-900">
            Your Health,
            <br />
            <span className="text-teal-600">
              Simplified
            </span>
          </h1>

          <p className="text-lg text-slate-600 leading-relaxed">
            Never miss a dose again. MedRemind combines intelligent medication tracking with AI-powered health assistance to keep you on track.
          </p>

          {/* Feature Pills */}
          <div className="flex flex-wrap gap-3">
            <div className="flex items-center space-x-2 bg-white px-4 py-2 rounded-full border border-slate-200 shadow-sm text-slate-700">
              <Clock className="w-4 h-4 text-teal-600" />
              <span className="text-sm">Smart Reminders</span>
            </div>
            <div className="flex items-center space-x-2 bg-white px-4 py-2 rounded-full border border-slate-200 shadow-sm text-slate-700">
              <TrendingUp className="w-4 h-4 text-sky-600" />
              <span className="text-sm">Track Progress</span>
            </div>
            <div className="flex items-center space-x-2 bg-white px-4 py-2 rounded-full border border-slate-200 shadow-sm text-slate-700">
              <Zap className="w-4 h-4 text-amber-600" />
              <span className="text-sm">AI Assistant</span>
            </div>
          </div>
        </div>

        {/* Right Side - Auth Card */}
        <div className="lg:justify-self-end w-full max-w-md">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            {/* Tabs */}
            <div className="flex border-b border-slate-200 bg-slate-50">
              <button
                onClick={() => {
                  setIsLogin(true);
                  setForm(EMPTY_FORM);
                }}
                className={`flex-1 px-6 py-4 text-sm font-medium transition-all ${
                  isLogin
                    ? 'bg-white text-teal-700 border-b-2 border-teal-600'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                Log In
              </button>
              <button
                onClick={() => {
                  setIsLogin(false);
                  setForm(EMPTY_FORM);
                }}
                className={`flex-1 px-6 py-4 text-sm font-medium transition-all ${
                  !isLogin
                    ? 'bg-white text-teal-700 border-b-2 border-teal-600'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                Sign Up
              </button>
            </div>

            {/* Form */}
            <form onSubmit={isLogin ? handleLoginSubmit : handleSignupSubmit} className="p-8 space-y-6">
              {!isLogin && (
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">Full Name</label>
                  <input
                    type="text"
                    name="name"
                    value={form.name}
                    onChange={handleChange}
                    placeholder="John Doe"
                    required
                    className="w-full px-4 py-3 bg-white border border-slate-300 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 transition-colors"
                  />
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Email</label>
                <input
                  type="email"
                  name="email"
                  value={form.email}
                  onChange={handleChange}
                  placeholder="you@example.com"
                  required
                  className="w-full px-4 py-3 bg-white border border-slate-300 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 transition-colors"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Password</label>
                <input
                  type="password"
                  name="password"
                  value={form.password}
                  onChange={handleChange}
                  placeholder="••••••••"
                  required
                  className="w-full px-4 py-3 bg-white border border-slate-300 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 transition-colors"
                />
              </div>

              {/* Caregiver (optional), the same fields as on the Sign Up page */}
              {!isLogin && (
                <fieldset className="space-y-4 p-4 bg-slate-50 border border-slate-200 rounded-xl">
                  <legend className="px-2 text-sm font-semibold text-slate-900">Caregiver (optional)</legend>
                  <p className="text-xs text-slate-500">
                    A family member or friend who gets an email summary of the doses you took, skipped and missed.
                    They first get one email asking them to confirm their address.
                  </p>
                  <div>
                    <label htmlFor="landingCaregiverName" className="block text-sm font-medium text-slate-700 mb-1.5">Caregiver Name</label>
                    <input
                      id="landingCaregiverName"
                      type="text"
                      name="caregiverName"
                      value={form.caregiverName}
                      onChange={handleChange}
                      maxLength={100}
                      className="w-full px-4 py-3 bg-white border border-slate-300 text-slate-900 placeholder:text-slate-400 rounded-xl focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 transition-colors"
                    />
                  </div>
                  <div>
                    <label htmlFor="landingCaregiverEmail" className="block text-sm font-medium text-slate-700 mb-1.5">Caregiver Email</label>
                    <input
                      id="landingCaregiverEmail"
                      type="email"
                      name="caregiverEmail"
                      value={form.caregiverEmail}
                      onChange={handleChange}
                      placeholder="caregiver@example.com"
                      className="w-full px-4 py-3 bg-white border border-slate-300 text-slate-900 placeholder:text-slate-400 rounded-xl focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 transition-colors"
                    />
                  </div>
                  <label className="flex items-start space-x-3 text-sm text-slate-600">
                    <input
                      type="checkbox"
                      name="caregiverConsent"
                      checked={form.caregiverConsent}
                      onChange={handleChange}
                      className="mt-1 w-4 h-4 rounded border-slate-300 accent-teal-600 focus:ring-teal-500/40"
                    />
                    <span>I agree to share my medication summary with this caregiver. I can stop it any time under Settings.</span>
                  </label>
                </fieldset>
              )}

              {isLogin && (
                <div className="flex items-center justify-between text-sm">
                  <label className="flex items-center space-x-2">
                    <input type="checkbox" className="w-4 h-4 rounded border-slate-300 accent-teal-600 focus:ring-teal-500/40" />
                    <span className="text-slate-600">Remember me</span>
                  </label>
                  <a href="#" className="font-medium text-teal-700 hover:text-teal-800 transition-colors">
                    Forgot password?
                  </a>
                </div>
              )}

              <button 
                type="submit"
                className="w-full bg-teal-600 hover:bg-teal-700 text-white font-medium py-3 rounded-xl shadow-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/40 disabled:opacity-50 flex items-center justify-center space-x-2 group"
              >
                <span>{isLogin ? 'Log In' : 'Create Account'}</span>
                <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
              </button>

              <div className="relative">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-slate-200"></div>
                </div>
                <div className="relative flex justify-center text-sm">
                  <span className="px-4 bg-white text-slate-500">Or continue with</span>
                </div>
              </div>

              <div className="flex flex-col items-center justify-center">
                <GoogleLogin
                  onSuccess={handleGoogleSuccess}
                  onError={() => alert("Google Login Failed")}
                  theme="outline"
                  shape="pill"
                  text={isLogin ? "signin_with" : "signup_with"}
                  width="350"
                />
              </div>
            </form>
          </div>

          {/* Trust Badges */}
          <div className="mt-6 flex items-center justify-center space-x-6 text-slate-500 text-sm">
            <div className="flex items-center space-x-2">
              <Shield className="w-4 h-4" />
              <span>Secure</span>
            </div>
            <div className="flex items-center space-x-2">
              <Heart className="w-4 h-4" />
              <span>HIPAA Compliant</span>
            </div>
          </div>
        </div>
      </div>

      {/* Features Section */}
      <section id="features" className="relative z-10 max-w-7xl mx-auto px-6 py-20 border-t border-slate-200">
        <div className="text-center max-w-3xl mx-auto mb-16">
          <div className="inline-flex items-center space-x-2 bg-teal-50 px-4 py-2 rounded-full border border-teal-200 mb-4">
            <Zap className="w-4 h-4 text-teal-600" />
            <span className="text-sm font-medium text-teal-700">Intelligent Healthcare</span>
          </div>
          <h2 className="text-3xl md:text-4xl font-semibold tracking-tight text-slate-900 mb-4">
            Everything you need to stay on top of your health
          </h2>
          <p className="text-slate-600 text-lg">
            Smart reminders, AI-driven insights, multi-lingual translation, and medical interactions tracking designed to keep you safe and healthy.
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-8">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm hover:shadow-md hover:border-teal-200 transition-all">
            <div className="w-12 h-12 bg-teal-50 rounded-xl flex items-center justify-center mb-4 text-teal-600">
              <Clock className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-semibold text-slate-900 mb-2">Smart Reminders</h3>
            <p className="text-slate-600 text-sm leading-relaxed">
              Timely reminders across web push and real-time websockets ensure you never miss your pills or treatment schedule.
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm hover:shadow-md hover:border-sky-200 transition-all">
            <div className="w-12 h-12 bg-sky-50 rounded-xl flex items-center justify-center mb-4 text-sky-600">
              <TrendingUp className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-semibold text-slate-900 mb-2">Adherence & Analytics</h3>
            <p className="text-slate-600 text-sm leading-relaxed">
              Track dosage streaks, visual adherence charts, and health logs to share with your healthcare providers.
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm hover:shadow-md hover:border-rose-200 transition-all">
            <div className="w-12 h-12 bg-rose-50 rounded-xl flex items-center justify-center mb-4 text-rose-600">
              <Sparkles className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-semibold text-slate-900 mb-2">Multi-Agent AI Insights</h3>
            <p className="text-slate-600 text-sm leading-relaxed">
              Get drug interaction checks, dosage advice, lab report analyses, and 24/7 personalized care navigation.
            </p>
          </div>
        </div>
      </section>

      {/* About Section */}
      <section id="about" className="relative z-10 max-w-7xl mx-auto px-6 py-20 border-t border-slate-200">
        <div className="grid lg:grid-cols-2 gap-12 items-center">
          <div>
            <h2 className="text-3xl md:text-4xl font-semibold tracking-tight text-slate-900 mb-6">
              Empowering Patients with Intelligent Medical Coordination
            </h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              MedRemind is built to tackle poor medication adherence and missed prescriptions—one of the leading causes of preventable health complications worldwide.
            </p>
            <p className="text-slate-600 leading-relaxed mb-6">
              Our platform connects calendar synchronization, lab report parsing, and multi-agent health intelligence into a seamless, accessible experience.
            </p>
            <div className="flex items-center space-x-6 text-sm text-slate-700">
              <div className="flex items-center space-x-2">
                <Shield className="w-5 h-5 text-emerald-600" />
                <span>Encrypted & Private</span>
              </div>
              <div className="flex items-center space-x-2">
                <Heart className="w-5 h-5 text-rose-600" />
                <span>Patient Centric</span>
              </div>
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-2xl p-8 shadow-sm">
            <h3 className="text-2xl font-semibold mb-4 text-teal-700">Our Mission</h3>
            <p className="text-slate-600 leading-relaxed">
              To make medication adherence effortless, informed, and accessible to everyone regardless of language barriers or medical complexity.
            </p>
          </div>
        </div>
      </section>

      {/* Contact Section */}
      <section id="contact" className="relative z-10 max-w-7xl mx-auto px-6 py-20 border-t border-slate-200">
        <div className="relative overflow-hidden rounded-3xl border border-teal-100 bg-gradient-to-br from-teal-50 via-white to-sky-50 px-6 py-14 md:px-12 text-center shadow-sm">
          <div className="pointer-events-none absolute -top-16 -right-16 h-56 w-56 rounded-full bg-teal-200/30 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-20 -left-16 h-56 w-56 rounded-full bg-sky-200/30 blur-3xl" />
          <div className="relative max-w-2xl mx-auto space-y-6">
            <span className="inline-flex items-center rounded-full bg-teal-100 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-teal-800">
              Contact us
            </span>
            <h2 className="text-3xl md:text-4xl font-semibold tracking-tight text-slate-900">Get in Touch</h2>
            <p className="text-slate-600 leading-relaxed">
              Have questions, feedback, or need assistance? Reach out to our team and we will get back to you within one business day.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
              <a
                href="mailto:support@medremind.ai"
                className="inline-flex items-center gap-2 rounded-full bg-teal-700 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-teal-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 focus-visible:ring-offset-2 transition-colors"
              >
                <Mail className="w-4 h-4" />
                support@medremind.ai
              </a>
              <a
                href="#features"
                className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-6 py-3 text-sm font-semibold text-slate-700 hover:border-teal-200 hover:text-teal-700 transition-colors"
              >
                Explore features
                <ArrowRight className="w-4 h-4" />
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="relative z-10 border-t border-slate-200 bg-white">
        <div className="max-w-7xl mx-auto px-6 py-12 grid gap-10 md:grid-cols-3">
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <div className="w-9 h-9 rounded-xl bg-teal-700 flex items-center justify-center text-white">
                <Pill className="w-5 h-5" />
              </div>
              <span className="text-lg font-semibold text-slate-900">MedRemind</span>
            </div>
            <p className="text-sm text-slate-600 leading-relaxed max-w-xs">
              Smarter medication reminders, adherence tracking and AI health insights, in your language.
            </p>
          </div>
          <div>
            <h4 className="text-sm font-semibold text-slate-900 mb-3">Explore</h4>
            <ul className="space-y-2 text-sm text-slate-600">
              <li><a href="#features" className="hover:text-teal-700 transition-colors">Features</a></li>
              <li><a href="#about" className="hover:text-teal-700 transition-colors">About</a></li>
              <li><a href="#contact" className="hover:text-teal-700 transition-colors">Contact</a></li>
            </ul>
          </div>
          <div>
            <h4 className="text-sm font-semibold text-slate-900 mb-3">Support</h4>
            <ul className="space-y-2 text-sm text-slate-600">
              <li>
                <a href="mailto:support@medremind.ai" className="inline-flex items-center gap-2 hover:text-teal-700 transition-colors">
                  <Mail className="w-4 h-4" /> support@medremind.ai
                </a>
              </li>
              <li className="inline-flex items-center gap-2"><Shield className="w-4 h-4 text-emerald-600" /> Encrypted &amp; private</li>
            </ul>
          </div>
        </div>
        <div className="border-t border-slate-100">
          <div className="max-w-7xl mx-auto px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
            <p>© 2026 MedRemind. All rights reserved.</p>
            <p>Not a substitute for professional medical advice.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
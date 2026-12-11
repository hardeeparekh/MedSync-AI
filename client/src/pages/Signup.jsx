import { API_BASE_URL } from "../config.js";
import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { GoogleLogin } from '@react-oauth/google';
import OTPInput from "../components/OTPInput";

export default function Signup() {
  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    // Optional: the person who receives the medication summary emails
    caregiverName: "",
    caregiverEmail: "",
    caregiverConsent: false,
  });
  const [step, setStep] = useState(1); // 1: Info, 2: OTP
  const [otp, setOtp] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [resendTimer, setResendTimer] = useState(0);
  const navigate = useNavigate();

  const [backupCodes, setBackupCodes] = useState([]);

  const handleChange = (e) => {
    const { name, type, checked, value } = e.target;
    setForm({ ...form, [name]: type === "checkbox" ? checked : value });
  };

  const handleSignupSubmit = async (e) => {
    e.preventDefault();
    setError("");

    // A caregiver email is only stored together with consent to share.
    if (form.caregiverEmail.trim() && !form.caregiverConsent) {
      setError("Please tick the box to agree to share your medication summary with your caregiver, or clear the caregiver email.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/auth/signup`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (res.ok && data.requiresVerification) {
        setStep(2);
      } else {
        setError(data.message || "Signup failed");
      }
    } catch (err) {
      setError("An error occurred during signup");
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOTP = async (e) => {
    if (e) e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`${API_BASE_URL}/api/auth/verify-otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: form.email, otp }),
      });
      const data = await res.json();
      if (res.ok && data.token) {
        localStorage.setItem("token", data.token);
        localStorage.setItem("user", JSON.stringify(data.user));
        if (data.backupCodes) {
          setBackupCodes(data.backupCodes);
          setStep(3); // Show backup codes
        } else {
          navigate("/dashboard");
        }
      } else {
        setError(data.message || "Verification failed");
      }
    } catch (err) {
      setError("An error occurred during verification");
    } finally {
      setLoading(false);
    }
  };

  const handleResendOTP = async () => {
    if (resendTimer > 0) return;
    setError("");
    try {
      const res = await fetch(`${API_BASE_URL}/api/auth/resend-otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: form.email }),
      });
      const data = await res.json();
      if (res.ok) {
        setResendTimer(60);
        const timer = setInterval(() => {
          setResendTimer((prev) => {
            if (prev <= 1) {
              clearInterval(timer);
              return 0;
            }
            return prev - 1;
          });
        }, 1000);
      } else {
        setError(data.message || "Failed to resend OTP");
      }
    } catch (err) {
      setError("An error occurred");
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
        setError(data.message || "Google Login failed");
      }
    } catch (err) {
      setError("An error occurred during Google Login");
    }
  };

  return (
    <div className="flex items-center justify-center min-h-screen bg-slate-50 text-slate-900 p-4">
      <div className="bg-white p-8 sm:p-10 rounded-2xl w-full max-w-md shadow-sm border border-slate-200 my-6">
        {step === 1 ? (
          <form onSubmit={handleSignupSubmit}>
            <h2 className="text-2xl font-semibold tracking-tight mb-6 text-center text-slate-900">Join MedRemind</h2>
            {error && <div className="bg-red-50 border border-red-200 text-red-700 p-3 rounded-xl mb-4 text-sm">{error}</div>}
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Full Name</label>
                <input
                  name="name"
                  placeholder="John Doe"
                  className="w-full px-4 py-3 rounded-xl bg-white border border-slate-300 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 transition-colors"
                  onChange={handleChange}
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Email Address</label>
                <input
                  name="email"
                  type="email"
                  placeholder="john@example.com"
                  className="w-full px-4 py-3 rounded-xl bg-white border border-slate-300 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 transition-colors"
                  onChange={handleChange}
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Password</label>
                <input
                  name="password"
                  type="password"
                  placeholder="••••••••"
                  className="w-full px-4 py-3 rounded-xl bg-white border border-slate-300 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 transition-colors"
                  onChange={handleChange}
                  required
                />
              </div>

              {/* Caregiver (optional) */}
              <div className="pt-4 border-t border-slate-200 space-y-4">
                <div>
                  <p className="text-sm font-semibold text-slate-900">Caregiver (optional)</p>
                  <p className="text-xs text-slate-500 mt-1">
                    A family member or caretaker who gets an email summary of the doses you took, skipped and missed.
                    You can change or remove this later in Settings.
                  </p>
                </div>
                <div>
                  <label htmlFor="caregiverName" className="block text-sm font-medium text-slate-700 mb-1.5">Caregiver Name</label>
                  <input
                    id="caregiverName"
                    name="caregiverName"
                    value={form.caregiverName}
                    placeholder="Jane Doe"
                    maxLength={100}
                    className="w-full px-4 py-3 bg-white border border-slate-300 text-slate-900 placeholder:text-slate-400 rounded-xl focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 transition-colors"
                    onChange={handleChange}
                  />
                </div>
                <div>
                  <label htmlFor="caregiverEmail" className="block text-sm font-medium text-slate-700 mb-1.5">Caregiver Email</label>
                  <input
                    id="caregiverEmail"
                    name="caregiverEmail"
                    type="email"
                    value={form.caregiverEmail}
                    placeholder="jane@example.com"
                    maxLength={254}
                    className="w-full px-4 py-3 bg-white border border-slate-300 text-slate-900 placeholder:text-slate-400 rounded-xl focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 transition-colors"
                    onChange={handleChange}
                  />
                </div>
                <label className="flex items-start gap-3 text-sm text-slate-600 cursor-pointer">
                  <input
                    name="caregiverConsent"
                    type="checkbox"
                    checked={form.caregiverConsent}
                    onChange={handleChange}
                    className="mt-1 h-4 w-4 rounded border-slate-300 accent-teal-600 focus:ring-2 focus:ring-teal-500/40"
                  />
                  <span>
                    I agree that MedRemind emails this person a summary of my medicines and the doses I took, skipped and missed.
                    They first get one email asking them to confirm their address.
                  </span>
                </label>
              </div>
            </div>
            <button 
              type="submit" 
              disabled={loading}
              className="mt-8 w-full py-3 bg-teal-600 hover:bg-teal-700 text-white font-medium rounded-xl shadow-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/40 disabled:opacity-50"
            >
              {loading ? "Creating Account..." : "Sign Up"}
            </button>

            <div className="mt-6 flex flex-col items-center">
              <div className="w-full flex items-center mb-6">
                <div className="flex-1 h-px bg-slate-200"></div>
                <span className="px-3 text-xs text-slate-400 font-medium uppercase tracking-wide">OR</span>
                <div className="flex-1 h-px bg-slate-200"></div>
              </div>
              
              <GoogleLogin
                onSuccess={handleGoogleSuccess}
                onError={() => setError("Google Signup Failed")}
                theme="outline"
                shape="pill"
                text="signup_with"
                width="350"
              />
            </div>
            <p className="mt-6 text-center text-sm text-slate-600">
              Already have an account? <a href="/login" className="text-teal-700 font-medium hover:underline">Login</a>
            </p>
          </form>
        ) : step === 2 ? (
          <div>
            <h2 className="text-2xl font-semibold tracking-tight mb-2 text-center text-slate-900">Verify Email</h2>
            <p className="text-slate-600 text-center mb-8">We've sent a code to <span className="text-slate-900 font-medium">{form.email}</span></p>
            
            {error && <div className="bg-red-50 border border-red-200 text-red-700 p-3 rounded-xl mb-6 text-sm">{error}</div>}
            
            <OTPInput onComplete={(code) => setOtp(code)} />
            
            <button 
              onClick={handleVerifyOTP}
              disabled={loading || otp.length < 6}
              className="mt-4 w-full py-3 bg-teal-600 hover:bg-teal-700 text-white font-medium rounded-xl shadow-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/40 disabled:opacity-50"
            >
              {loading ? "Verifying..." : "Verify OTP"}
            </button>
            
            <div className="mt-8 text-center">
              <p className="text-sm text-slate-500">Didn't receive the code?</p>
              <button 
                onClick={handleResendOTP}
                disabled={resendTimer > 0}
                className={`mt-2 font-medium ${resendTimer > 0 ? 'text-slate-400 cursor-not-allowed' : 'text-teal-700 hover:underline'}`}
              >
                {resendTimer > 0 ? `Resend code in ${resendTimer}s` : "Resend OTP"}
              </button>
            </div>
            
            <button 
              onClick={() => setStep(1)}
              className="mt-6 w-full text-sm text-slate-500 hover:text-slate-800"
            >
              ← Back to Sign Up
            </button>
          </div>
        ) : (
          <div className="text-center">
            <div className="mb-4 flex justify-center">
              <div className="bg-emerald-50 p-3 rounded-full">
                <svg className="w-12 h-12 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7"></path>
                </svg>
              </div>
            </div>
            <h2 className="text-2xl font-semibold tracking-tight mb-2 text-slate-900">Account Verified!</h2>
            <p className="text-slate-600 mb-6">Your backup codes are listed below. Please save them in a safe place.</p>
            
            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 grid grid-cols-1 gap-2 mb-8">
              {backupCodes.map((code, i) => (
                <code key={i} className="text-lg font-mono text-slate-800">{code}</code>
              ))}
            </div>

            <button 
              onClick={() => navigate("/dashboard")}
              className="w-full py-3 bg-teal-600 hover:bg-teal-700 text-white font-medium rounded-xl shadow-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/40 disabled:opacity-50"
            >
              Go to Dashboard
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
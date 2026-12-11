import { API_BASE_URL } from "../config.js";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { GoogleLogin } from '@react-oauth/google';

export default function Login() {
  const [form, setForm] = useState({ email: "", password: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`${API_BASE_URL}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form)
      });
      
      const data = await res.json();
      
      if (!res.ok) {
        if (data.requiresVerification) {
          setError("Account not verified. Please sign up again to receive a new code.");
          // Optionally redirect to a dedicated verification page if we had one
        } else {
          setError(data.message || "Login failed");
        }
        return;
      }

      if (data.token) {
        localStorage.setItem("token", data.token);
        localStorage.setItem("user", JSON.stringify(data.user));
        navigate("/dashboard");
      }
    } catch (err) {
      setError("An error occurred during login");
    } finally {
      setLoading(false);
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
      <div className="bg-white p-8 sm:p-10 rounded-2xl w-full max-w-md shadow-sm border border-slate-200">
        <form onSubmit={handleSubmit}>
          <h2 className="text-2xl font-semibold tracking-tight mb-6 text-center text-slate-900">Welcome Back</h2>
          
          {error && <div className="bg-red-50 border border-red-200 text-red-700 p-3 rounded-xl mb-4 text-sm">{error}</div>}
          
          <div className="space-y-4">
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
          </div>
          
          <button 
            type="submit"
            disabled={loading}
            className="mt-8 w-full py-3 bg-teal-600 hover:bg-teal-700 text-white font-medium rounded-xl shadow-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/40 disabled:opacity-50"
          >
            {loading ? "Logging in..." : "Login"}
          </button>

          <div className="mt-6 flex flex-col items-center">
            <div className="w-full flex items-center mb-6">
              <div className="flex-1 h-px bg-slate-200"></div>
              <span className="px-3 text-xs text-slate-400 font-medium uppercase tracking-wide">OR</span>
              <div className="flex-1 h-px bg-slate-200"></div>
            </div>
            
            <GoogleLogin
              onSuccess={handleGoogleSuccess}
              onError={() => setError("Google Login Failed")}
              theme="outline"
              shape="pill"
              text="continue_with"
              width="350"
            />
          </div>
          
          <p className="mt-6 text-center text-sm text-slate-600">
            Don't have an account? <a href="/signup" className="text-teal-700 font-medium hover:underline">Sign Up</a>
          </p>
        </form>
      </div>
    </div>
  );
}
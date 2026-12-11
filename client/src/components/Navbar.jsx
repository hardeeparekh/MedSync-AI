import React from "react";
import { Link, useNavigate } from "react-router-dom";
import { LanguageSwitcher } from "./LanguageSwitcher";
import LanguageSettings from "./LanguageSettings";
import { Settings } from "lucide-react";

export default function Navbar() {
  const navigate = useNavigate();

  const handleLogout = () => {
    localStorage.removeItem("token"); // remove JWT
    navigate("/login"); 
  };

  return (
    <nav className="sticky top-0 z-30 flex justify-between items-center bg-white/90 border-b border-slate-200 text-slate-900 px-6 py-3">
      <div className="flex space-x-1">
        <Link to="/dashboard" className="px-3 py-2 rounded-lg text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors">Dashboard</Link>
        <Link to="/health" className="px-3 py-2 rounded-lg text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors">Health</Link>
      </div>
      <div className="flex items-center space-x-4">
        <LanguageSwitcher />
        <LanguageSettings />
        <button
          onClick={() => navigate("/settings")}
          className="p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 rounded-lg transition-colors"
          title="Settings"
        >
          <Settings className="w-5 h-5" />
        </button>
        <button
          onClick={handleLogout}
          className="px-4 py-2 rounded-xl text-sm font-medium text-red-600 hover:bg-red-50 transition-colors"
        >
          Logout
        </button>
      </div>
    </nav>
  );
}
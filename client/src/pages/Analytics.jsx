import { API_BASE_URL } from "../config.js";
import React, { useState, useEffect } from 'react';
import { 
  TrendingUp, TrendingDown, Calendar, Clock, Pill, AlertCircle,
  CheckCircle, XCircle, BarChart3, PieChart, Activity, Target,
  Award, Zap, ChevronDown, Filter, Download, Info, ArrowUp, ArrowDown, ArrowLeft
} from 'lucide-react';
import { 
  LineChart, Line, BarChart as ReBarChart, Bar, PieChart as RePieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer 
} from 'recharts';
import { useNavigate } from 'react-router-dom';


// Move StatCard outside component to prevent recreation on every render
const StatCard = ({ title, value, subtitle, icon: Icon, trend, color = 'orange' }) => {
  const colorMap = {
    orange: 'bg-teal-50 text-teal-600',
    green: 'bg-emerald-50 text-emerald-600',
    blue: 'bg-sky-50 text-sky-600',
    purple: 'bg-violet-50 text-violet-600',
    red: 'bg-red-50 text-red-600',
    amber: 'bg-amber-50 text-amber-600'
  };

  return (
    <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm hover:shadow-md transition-shadow">
      <div className="flex items-start justify-between mb-4">
        <div className={`w-12 h-12 ${colorMap[color]} rounded-xl flex items-center justify-center`}>
          <Icon className="w-6 h-6" />
        </div>
        {trend && (
          <div className={`flex items-center space-x-1 px-2 py-1 rounded-lg ${trend.isPositive ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}`}>
            {trend.isPositive ? <ArrowUp className="w-4 h-4" /> : <ArrowDown className="w-4 h-4" />}
            <span className="text-xs font-bold">{Math.abs(trend.change)}%</span>
          </div>
        )}
      </div>
      <div className="space-y-1">
        <h3 className="text-3xl font-semibold text-slate-900">{value}</h3>
        <p className="text-slate-600 text-sm font-medium">{title}</p>
        {subtitle && <p className="text-xs text-slate-500">{subtitle}</p>}
      </div>
    </div>
  );
};

// Move CustomTooltip outside component and fix CSS
const CustomTooltip = ({ active, payload, label }) => {
  if (active && payload && payload.length) {
    return (
      <div className="bg-white px-3 py-2 rounded-xl border border-slate-200 shadow-lg text-xs text-slate-900 space-y-1">
        <p className="font-semibold">{label}</p>
        {payload.map((entry, index) => (
          <p key={index} style={{ color: entry.color }}>
            {entry.name}: {entry.value}
          </p>
        ))}
      </div>
    );
  }
  return null;
};

export default function Analytics() {
  const navigate = useNavigate();
  const [dateRange, setDateRange] = useState('30days');
  const [selectedMedicine, setSelectedMedicine] = useState('all');
  const [showFilters, setShowFilters] = useState(false);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // The server reads the user from the login token.
    const token = localStorage.getItem("token");
    if (!token || token === "null" || token === "undefined") {
      console.warn("Not signed in");
      setLoading(false);
      return;
    }

    // "7days" | "30days" | "90days" -> 7 | 30 | 90. Anything else uses 30.
    const days = Number.parseInt(dateRange, 10) || 30;
    let cancelled = false;

    fetch(`${API_BASE_URL}/api/analytics?days=${days}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((apiData) => {
        if (cancelled) return;
        setData(apiData);
        setLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        console.error(err);
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [dateRange]);

  // Downloads the numbers on this page as a CSV file.
  const handleExport = () => {
    if (!data) return;

    const quote = (value) => `"${String(value).replace(/"/g, '""')}"`;
    const statuses = ['taken', 'delayed', 'skipped', 'missed', 'pending'];
    const rows = [
      ['Period', ...statuses.map((s) => s[0].toUpperCase() + s.slice(1))],
      [`Last ${data.periodDays || 30} days`, ...statuses.map((s) => data[s] || 0)],
      ...Object.entries(data.byDay || {}).map(([day, counts]) => [
        day,
        ...statuses.map((s) => counts?.[s] || 0),
      ]),
    ];
    const csv = rows.map((row) => row.map(quote).join(',')).join('\r\n');

    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `medremind-analytics-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-16 w-16 border-4 border-teal-600 border-t-transparent mx-auto mb-4"></div>
          <p className="text-slate-600 text-lg font-medium">Loading analytics...</p>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-center">
          <AlertCircle className="w-16 h-16 text-slate-400 mx-auto mb-4" />
          <p className="text-slate-600 text-lg font-medium">No analytics data available</p>
        </div>
      </div>
    );
  }

  const skippedDoses = data.skipped || 0;
  const totalDoses = data.taken + data.missed + data.delayed + data.pending + skippedDoses;
  const adherenceRate = totalDoses > 0 ? ((data.taken / totalDoses) * 100).toFixed(1) : 0;

  const statusDistribution = [
    { name: 'Taken', value: data.taken, color: '#0d9488' },
    { name: 'Missed', value: data.missed, color: '#ef4444' },
    { name: 'Delayed', value: data.delayed, color: '#f59e0b' },
    { name: 'Skipped', value: skippedDoses, color: '#8b5cf6' },
    { name: 'Pending', value: data.pending, color: '#0ea5e9' }
  ];

  const barData = Object.entries(data.byDay || {}).map(([dayKey, counts]) => {
    // If dayKey is already a weekday name like "Mon", "Tue", keep it; otherwise format date
    const isIsoDate = !isNaN(Date.parse(dayKey)) && dayKey.includes('-');
    const label = isIsoDate
      ? new Date(dayKey).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
      : dayKey;

    return {
      date: label,
      taken: counts?.taken || 0,
      missed: counts?.missed || 0,
      delayed: counts?.delayed || 0,
      skipped: counts?.skipped || 0,
      pending: counts?.pending || 0
    };
  });

  // Enhanced insights logic with better feedback for all adherence levels
  const insights = [];
  
  if (data.taken > 0 && totalDoses > 0) {
    const takenPercentage = ((data.taken / totalDoses) * 100).toFixed(0);
    if (takenPercentage >= 90) {
      insights.push({
        type: 'success',
        icon: Award,
        title: 'Excellent Adherence!',
        description: `You've taken ${takenPercentage}% of your medications. Outstanding commitment to your health!`,
        action: 'Keep it up'
      });
    } else if (takenPercentage >= 70) {
      insights.push({
        type: 'success',
        icon: Target,
        title: 'Good Progress!',
        description: `You've taken ${takenPercentage}% of your medications. You're doing well - keep building this habit!`,
        action: 'Improve consistency'
      });
    } else if (takenPercentage >= 50) {
      insights.push({
        type: 'info',
        icon: Activity,
        title: 'Room for Improvement',
        description: `You've taken ${takenPercentage}% of your medications. Setting reminders can help you stay on track.`,
        action: 'Set reminders'
      });
    } else {
      insights.push({
        type: 'warning',
        icon: AlertCircle,
        title: 'Needs Attention',
        description: `You've taken ${takenPercentage}% of your medications. Let's work on improving your adherence.`,
        action: 'Create schedule'
      });
    }
  }

  if (data.missed > 0) {
    insights.push({
      type: 'warning',
      icon: AlertCircle,
      title: 'Missed Doses Detected',
      description: `You've missed ${data.missed} dose${data.missed > 1 ? 's' : ''}. Consider setting additional reminders.`,
      action: 'Add reminders'
    });
  }

  if (data.delayed > 0) {
    insights.push({
      type: 'info',
      icon: Clock,
      title: 'Delayed Medications',
      description: `${data.delayed} dose${data.delayed > 1 ? 's were' : ' was'} taken late. Try to maintain consistent timing.`,
      action: 'Adjust schedule'
    });
  }

  if (insights.length === 0) {
    insights.push({
      type: 'info',
      icon: Zap,
      title: 'Getting Started',
      description: 'Keep tracking your medications to see personalized insights here.',
      action: 'Add medication'
    });
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 p-6 lg:p-8 space-y-6">
      
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex items-center gap-4">
          <button
            onClick={() => navigate(-1)}
            className="p-2.5 bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900 rounded-xl shadow-sm transition-colors group"
          >
            <ArrowLeft className="w-5 h-5 group-hover:-translate-x-0.5 transition-transform" />
          </button>
          <div>
            <h1 className="text-3xl font-semibold tracking-tight text-slate-900 flex items-center gap-3">
              <div className="w-10 h-10 bg-teal-600 text-white rounded-xl flex items-center justify-center shadow-sm">
                <BarChart3 className="w-6 h-6" />
              </div>
              Analytics Dashboard
            </h1>
            <p className="text-slate-500 mt-1">Comprehensive insights into your medication adherence</p>
          </div>
        </div>
        
        <div className="flex items-center gap-3">
          <button 
            onClick={() => setShowFilters(!showFilters)}
            className="flex items-center gap-2 px-4 py-2.5 bg-white hover:bg-slate-50 rounded-xl border border-slate-300 shadow-sm transition-colors font-medium text-slate-700"
          >
            <Filter className="w-5 h-5" />
            <span>Filters</span>
            <ChevronDown className={`w-4 h-4 transition-transform ${showFilters ? 'rotate-180' : ''}`} />
          </button>
          
          <button
            onClick={handleExport}
            title="Download these numbers as a CSV file"
            className="flex items-center gap-2 px-4 py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl transition-colors font-medium shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/40"
          >
            <Download className="w-5 h-5" />
            <span>Export</span>
          </button>
        </div>
      </div>

      {/* Filters Panel */}
      {showFilters && (
        <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-4">
          <h3 className="font-semibold text-slate-900 flex items-center gap-2">
            <Filter className="w-5 h-5 text-teal-600" />
            Filter Options
          </h3>
          <div className="grid md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">Date Range</label>
              <select 
                value={dateRange}
                onChange={(e) => setDateRange(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-xl px-4 py-2.5 text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 transition"
              >
                <option value="7days">Last 7 Days</option>
                <option value="30days">Last 30 Days</option>
                <option value="90days">Last 90 Days</option>
                <option value="custom">Custom Range</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">Medication</label>
              <select 
                value={selectedMedicine}
                onChange={(e) => setSelectedMedicine(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-xl px-4 py-2.5 text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 transition"
              >
                <option value="all">All Medications</option>
              </select>
            </div>
          </div>
        </div>
      )}

      {/* Key Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <StatCard
          title="Overall Adherence"
          value={`${adherenceRate}%`}
          subtitle={`${data.taken} of ${totalDoses} doses`}
          icon={Target}
          color="green"
        />
        <StatCard
          title="Doses Taken"
          value={data.taken}
          subtitle="Successfully completed"
          icon={CheckCircle}
          color="blue"
        />
        <StatCard
          title="Missed Doses"
          value={data.missed}
          subtitle="Needs attention"
          icon={XCircle}
          color="red"
        />
        <StatCard
          title="Delayed Doses"
          value={data.delayed}
          subtitle="Taken late"
          icon={Clock}
          color="amber"
        />
      </div>

      {/* Charts Section */}
      <div className="grid lg:grid-cols-2 gap-6">
        
        {/* Status Distribution Pie Chart */}
        <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h3 className="font-semibold text-slate-900 text-lg">Overall Adherence</h3>
              <p className="text-sm text-slate-500 mt-0.5">Status distribution breakdown</p>
            </div>
            <PieChart className="w-6 h-6 text-violet-600" />
          </div>
          <div className="flex items-center justify-center">
            <ResponsiveContainer width="100%" height={300}>
              <RePieChart>
                <Pie
                  data={statusDistribution}
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={90}
                  paddingAngle={5}
                  dataKey="value"
                  label={({ name, value, percent }) => {
                    if (value === 0) return null;
                    return `${name}: ${value} (${(percent * 100).toFixed(0)}%)`;
                  }}
                >
                  {statusDistribution.map((entry, index) => (
                    <Cell 
                      key={`cell-${index}`} 
                      fill={entry.value === 0 ? '#e2e8f0' : entry.color}
                      style={{ cursor: 'pointer' }}
                    />
                  ))}
                </Pie>
                <Tooltip content={<CustomTooltip />} />
                <Legend
                  verticalAlign="bottom"
                  iconType="circle"
                  wrapperStyle={{ color: '#64748b', fontWeight: 500 }}
                />
              </RePieChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Weekly Trend Bar Chart */}
        <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h3 className="font-semibold text-slate-900 text-lg">Weekly Medication Trend</h3>
              <p className="text-sm text-slate-500 mt-0.5">Daily breakdown over time</p>
            </div>
            <Activity className="w-6 h-6 text-sky-600" />
          </div>
          <ResponsiveContainer width="100%" height={300}>
            <ReBarChart data={barData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis 
                dataKey="date" 
                stroke="#64748b" 
                style={{ fontSize: '12px', fontWeight: 500 }}
              />
              <YAxis 
                stroke="#64748b" 
                style={{ fontSize: '12px', fontWeight: 500 }}
              />
              <Tooltip content={<CustomTooltip />} />
              <Legend wrapperStyle={{ color: '#64748b', fontWeight: 500 }} />
              <Bar dataKey="taken" fill="#0d9488" radius={[6, 6, 0, 0]} minPointSize={5} />
              <Bar dataKey="missed" fill="#ef4444" radius={[6, 6, 0, 0]} minPointSize={5} />
              <Bar dataKey="delayed" fill="#f59e0b" radius={[6, 6, 0, 0]} minPointSize={5} />
              <Bar dataKey="skipped" fill="#8b5cf6" radius={[6, 6, 0, 0]} minPointSize={5} />
              <Bar dataKey="pending" fill="#0ea5e9" radius={[6, 6, 0, 0]} minPointSize={5} />
            </ReBarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Summary Stats */}
      <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
        <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 bg-teal-50 rounded-xl flex items-center justify-center">
              <CheckCircle className="w-5 h-5 text-teal-600" />
            </div>
            <h3 className="font-semibold text-slate-900">Taken</h3>
          </div>
          <p className="text-3xl font-semibold text-slate-900 mb-2">{data.taken}</p>
          <div className="w-full bg-slate-100 rounded-full h-2">
            <div 
              className="bg-teal-500 h-2 rounded-full transition-all"
              style={{ width: `${totalDoses > 0 ? (data.taken / totalDoses * 100) : 0}%` }}
            />
          </div>
        </div>

        <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 bg-red-50 rounded-xl flex items-center justify-center">
              <XCircle className="w-5 h-5 text-red-600" />
            </div>
            <h3 className="font-semibold text-slate-900">Missed</h3>
          </div>
          <p className="text-3xl font-semibold text-slate-900 mb-2">{data.missed}</p>
          <div className="w-full bg-slate-100 rounded-full h-2">
            <div 
              className="bg-red-500 h-2 rounded-full transition-all"
              style={{ width: `${totalDoses > 0 ? (data.missed / totalDoses * 100) : 0}%` }}
            />
          </div>
        </div>

        <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 bg-amber-50 rounded-xl flex items-center justify-center">
              <Clock className="w-5 h-5 text-amber-600" />
            </div>
            <h3 className="font-semibold text-slate-900">Delayed</h3>
          </div>
          <p className="text-3xl font-semibold text-slate-900 mb-2">{data.delayed}</p>
          <div className="w-full bg-slate-100 rounded-full h-2">
            <div 
              className="bg-amber-500 h-2 rounded-full transition-all"
              style={{ width: `${totalDoses > 0 ? (data.delayed / totalDoses * 100) : 0}%` }}
            />
          </div>
        </div>

        <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 bg-sky-50 rounded-xl flex items-center justify-center">
              <Activity className="w-5 h-5 text-sky-600" />
            </div>
            <h3 className="font-semibold text-slate-900">Pending</h3>
          </div>
          <p className="text-3xl font-semibold text-slate-900 mb-2">{data.pending}</p>
          <div className="w-full bg-slate-100 rounded-full h-2">
            <div 
              className="bg-sky-500 h-2 rounded-full transition-all"
              style={{ width: `${totalDoses > 0 ? (data.pending / totalDoses * 100) : 0}%` }}
            />
          </div>
        </div>

        <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 bg-violet-50 rounded-xl flex items-center justify-center">
              <XCircle className="w-5 h-5 text-violet-600" />
            </div>
            <h3 className="font-semibold text-slate-900">Skipped</h3>
          </div>
          <p className="text-3xl font-semibold text-slate-900 mb-2">{skippedDoses}</p>
          <div className="w-full bg-slate-100 rounded-full h-2">
            <div 
              className="bg-violet-500 h-2 rounded-full transition-all"
              style={{ width: `${totalDoses > 0 ? (skippedDoses / totalDoses * 100) : 0}%` }}
            />
          </div>
        </div>
      </div>

      {/* Insights & Recommendations */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 bg-violet-50 rounded-xl flex items-center justify-center">
            <Activity className="w-5 h-5 text-violet-600" />
          </div>
          <div>
            <h3 className="font-semibold text-slate-900 text-lg">AI-Powered Insights</h3>
            <p className="text-sm text-slate-500">Personalized recommendations based on your patterns</p>
          </div>
        </div>
        <div className="grid md:grid-cols-3 gap-4">
          {insights.map((insight, idx) => (
            <div 
              key={idx}
              className={`bg-white rounded-xl p-5 border transition-colors ${
                insight.type === 'success' ? 'border-emerald-200 hover:border-emerald-300' :
                insight.type === 'warning' ? 'border-amber-200 hover:border-amber-300' :
                'border-sky-200 hover:border-sky-300'
              }`}
            >
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center mb-3 ${
                insight.type === 'success' ? 'bg-emerald-50' :
                insight.type === 'warning' ? 'bg-amber-50' :
                'bg-sky-50'
              }`}>
                {React.createElement(insight.icon, { className: `w-5 h-5 ${
                  insight.type === 'success' ? 'text-emerald-600' :
                  insight.type === 'warning' ? 'text-amber-600' :
                  'text-sky-600'
                }` })}
              </div>
              <h4 className="font-semibold text-slate-900 mb-2">{insight.title}</h4>
              <p className="text-sm text-slate-600 mb-3">{insight.description}</p>
              <button className={`text-xs font-medium px-3 py-1.5 rounded-lg transition-colors ${
                insight.type === 'success' ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100' :
                insight.type === 'warning' ? 'bg-amber-50 text-amber-700 hover:bg-amber-100' :
                'bg-sky-50 text-sky-700 hover:bg-sky-100'
              }`}>
                {insight.action}
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
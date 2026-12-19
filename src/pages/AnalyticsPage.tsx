import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard,
  KeyRound,
  Laptop,
  Lightbulb,
  MessageSquare,
  Mic,
  PieChart,
  Smile,
  Star,
  TrendingUp,
  Users,
} from 'lucide-react';
import type { NavPage } from '../types';

interface AnalyticsResponse {
  stats: {
    totalChats: number;
    resolvedTickets: number;
    totalTickets: number;
    avgResponseSeconds: number;
    customerSatisfaction: number;
    resolutionRate: number;
  };
  series: Array<{ label: string; chats: number; resolved: number }>;
  topTopics: Array<{ name: string; count: number; percentage: number; color: string }>;
  commonIssues: Array<{ name: string; count: number; percentage: number; color: string }>;
  insights: string[];
}

interface AnalyticsPageProps {
  onNavigate: (page: NavPage) => void;
}

function getTopicIcon(name: string) {
  const lower = name.toLowerCase();
  if (lower.includes('account')) return { Icon: Mic, bg: 'bg-blue-100 text-blue-600' };
  if (lower.includes('technical')) return { Icon: Laptop, bg: 'bg-emerald-100 text-emerald-600' };
  if (lower.includes('password')) return { Icon: KeyRound, bg: 'bg-violet-100 text-violet-600' };
  return { Icon: CreditCard, bg: 'bg-amber-100 text-amber-600' };
}

export function AnalyticsPage({ onNavigate }: AnalyticsPageProps) {
  const [data, setData] = useState<AnalyticsResponse | null>(null);
  const [range, setRange] = useState<'7d' | '30d' | '90d' | 'all'>('30d');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [hoveredSlice, setHoveredSlice] = useState<number | null>(null);

  const loadAnalytics = useCallback(async () => {
    const res = await fetch(`/api/analytics?range=${encodeURIComponent(range)}`);
    if (!res.ok) return;
    const json = (await res.json()) as AnalyticsResponse;
    setData(json);
  }, [range]);

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics]);

  const series = data?.series || [];
  const maxVal = Math.max(3, ...series.map((s) => Math.max(s.chats, s.resolved)));
  const chartW = 540;
  const chartH = 180;

  const chatPts = series.map((s, i) => ({
    x: series.length <= 1 ? 0 : (i / (series.length - 1)) * chartW,
    y: chartH - 22 - (s.chats / maxVal) * (chartH - 42),
    ...s,
  }));
  const resPts = series.map((s, i) => ({
    x: series.length <= 1 ? 0 : (i / (series.length - 1)) * chartW,
    y: chartH - 22 - (s.resolved / maxVal) * (chartH - 42),
    ...s,
  }));

  const chatLine = chatPts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
  const resLine = resPts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
  const resArea =
    resPts.length > 0
      ? `${resLine} L ${resPts[resPts.length - 1].x} ${chartH - 22} L ${resPts[0].x} ${chartH - 22} Z`
      : '';

  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  let offsetAcc = 0;

  return (
    <div className="space-y-6">
      {/* Header Row matching ANALYTICS_PAGE_0fe3fcd7.png */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-600/10 text-blue-600 dark:bg-blue-500/20 dark:text-blue-300">
            <BarChart3 className="h-5 w-5" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Analytics
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Track performance, gain insights and improve support
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 rounded-xl border border-slate-200/80 bg-white/95 px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-xs dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
          <Calendar className="h-4 w-4 text-blue-600" />
          <select
            aria-label="Analytics timeframe"
            value={range}
            onChange={(e) => setRange(e.target.value as '7d' | '30d' | '90d' | 'all')}
            className="bg-transparent focus:outline-none"
          >
            <option value="7d" className="text-slate-900">Last 7 Days</option>
            <option value="30d" className="text-slate-900">Last 30 Days</option>
            <option value="90d" className="text-slate-900">Last 90 Days</option>
            <option value="all" className="text-slate-900">All Time</option>
          </select>
        </div>
      </div>

      {/* Top 4 KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-blue-100/90 bg-gradient-to-br from-[#eef5ff] to-white p-5 shadow-xs dark:border-slate-800 dark:from-slate-800/90 dark:to-slate-900">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-blue-500/15 text-blue-600">
              <MessageSquare className="h-6 w-6" />
            </div>
            <div>
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Chats</div>
              <div className="font-display text-2xl font-bold text-slate-900 tabular-nums dark:text-white">
                {data?.stats.totalChats ?? 0}
              </div>
              <div className="text-xs font-semibold text-emerald-600 tabular-nums">
                {data?.stats.resolutionRate ?? 0}% resolved
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-emerald-100/90 bg-gradient-to-br from-[#ebfbf5] to-white p-5 shadow-xs dark:border-slate-800 dark:from-slate-800/90 dark:to-slate-900">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <div>
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Resolved Tickets
              </div>
              <div className="font-display text-2xl font-bold text-slate-900 tabular-nums dark:text-white">
                {data?.stats.resolvedTickets ?? 0}
              </div>
              <div className="text-xs font-semibold text-emerald-600 tabular-nums">
                of {data?.stats.totalTickets ?? 0} total
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-violet-100/90 bg-gradient-to-br from-[#f3f0ff] to-white p-5 shadow-xs dark:border-slate-800 dark:from-slate-800/90 dark:to-slate-900">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-violet-500/15 text-violet-600">
              <Clock className="h-6 w-6" />
            </div>
            <div>
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Avg Response Time
              </div>
              <div className="font-display text-2xl font-bold text-slate-900 tabular-nums dark:text-white">
                {data?.stats.avgResponseSeconds ?? 0} sec
              </div>
              <div className="text-xs font-semibold text-cyan-600">AI-assisted speed</div>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-amber-100/90 bg-gradient-to-br from-[#fff8eb] to-white p-5 shadow-xs dark:border-slate-800 dark:from-slate-800/90 dark:to-slate-900">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-amber-500/15 text-amber-500">
              <Smile className="h-6 w-6" />
            </div>
            <div>
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Customer Satisfaction
              </div>
              <div className="font-display text-2xl font-bold text-slate-900 tabular-nums dark:text-white">
                {data?.stats.customerSatisfaction ?? 96}%
              </div>
              <div className="text-xs font-semibold text-emerald-600">Live CSAT score</div>
            </div>
          </div>
        </div>
      </div>

      {/* Middle Split: Performance Overview + Top Topics */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="rounded-2xl border border-white/80 bg-white/95 p-5 shadow-sm xl:col-span-7 dark:border-slate-800 dark:bg-slate-900/90">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-blue-600" />
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Performance Overview
              </h2>
            </div>
            <div className="flex items-center gap-4 text-xs font-semibold">
              <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                <span className="h-2.5 w-2.5 rounded-full bg-blue-600" /> Chats
              </span>
              <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Resolved
              </span>
            </div>
          </div>

          <div className="relative">
            {hoveredIdx !== null && chatPts[hoveredIdx] && (
              <div className="mb-2 inline-flex items-center gap-2 rounded-lg bg-[#0a1c3b] px-3 py-1 text-xs font-semibold text-white shadow-sm tabular-nums">
                <span>{chatPts[hoveredIdx].label}:</span>
                <span>{chatPts[hoveredIdx].chats} Chats</span>
                <span>•</span>
                <span>{chatPts[hoveredIdx].resolved} Resolved</span>
              </div>
            )}

            <svg viewBox={`0 0 ${chartW} ${chartH}`} className="h-52 w-full overflow-visible">
              <defs>
                <linearGradient id="perfArea" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#10b981" stopOpacity="0.22" />
                  <stop offset="100%" stopColor="#10b981" stopOpacity="0.01" />
                </linearGradient>
              </defs>
              {[0.25, 0.5, 0.75, 1].map((g) => (
                <line
                  key={g}
                  x1="0"
                  y1={chartH - 22 - g * (chartH - 42)}
                  x2={chartW}
                  y2={chartH - 22 - g * (chartH - 42)}
                  stroke="currentColor"
                  className="text-slate-100 dark:text-slate-800"
                  strokeDasharray="4 4"
                />
              ))}
              {resArea && <path d={resArea} fill="url(#perfArea)" />}
              {chatLine && (
                <path
                  d={chatLine}
                  fill="none"
                  stroke="#2563eb"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
              )}
              {resLine && (
                <path
                  d={resLine}
                  fill="none"
                  stroke="#10b981"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
              )}
              {chatPts.map((pt, i) => (
                <g key={i}>
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r="4"
                    fill="#2563eb"
                    stroke="#ffffff"
                    strokeWidth="2"
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredIdx(i)}
                    onMouseLeave={() => setHoveredIdx(null)}
                  />
                  <circle
                    cx={resPts[i].x}
                    cy={resPts[i].y}
                    r="4"
                    fill="#10b981"
                    stroke="#ffffff"
                    strokeWidth="2"
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredIdx(i)}
                    onMouseLeave={() => setHoveredIdx(null)}
                  />
                </g>
              ))}
            </svg>

            <div className="mt-1 flex justify-between text-[11px] text-slate-400 tabular-nums">
              {series
                .filter((_, idx) => idx % Math.max(1, Math.floor(series.length / 5)) === 0)
                .map((s, idx) => (
                  <span key={idx}>{s.label}</span>
                ))}
            </div>
          </div>
        </div>

        {/* Top Topics */}
        <div className="rounded-2xl border border-white/80 bg-white/95 p-5 shadow-sm xl:col-span-5 dark:border-slate-800 dark:bg-slate-900/90">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Top Topics
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('chat-history')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
            >
              <span>View All</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="space-y-4">
            {(data?.topTopics || []).map((topic) => {
              const { Icon, bg } = getTopicIcon(topic.name);
              return (
                <div key={topic.name} className="flex items-center gap-3">
                  <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${bg}`}>
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-800 dark:text-slate-100">
                        {topic.name}
                      </span>
                      <span className="font-display font-bold text-slate-900 tabular-nums dark:text-white">
                        {topic.percentage}%
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{ width: `${topic.percentage}%`, backgroundColor: topic.color }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom Split: Customer Insights + Common Issues Distribution */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="rounded-2xl border border-white/80 bg-white/95 p-5 shadow-sm xl:col-span-7 dark:border-slate-800 dark:bg-slate-900/90">
          <div className="mb-4 flex items-center gap-2">
            <Lightbulb className="h-4 w-4 text-amber-500" />
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Customer Insights
            </h2>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {(data?.insights || []).map((insight, idx) => (
              <div
                key={idx}
                className="flex flex-col items-center rounded-2xl bg-slate-50/90 p-4 text-center text-xs text-slate-700 dark:bg-slate-800/70 dark:text-slate-200"
              >
                <div className="mb-2.5 flex h-9 w-9 items-center justify-center rounded-full bg-white shadow-2xs dark:bg-slate-900">
                  {idx === 0 ? (
                    <Users className="h-4 w-4 text-blue-600" />
                  ) : idx === 1 ? (
                    <Star className="h-4 w-4 text-amber-500" />
                  ) : (
                    <TrendingUp className="h-4 w-4 text-cyan-600" />
                  )}
                </div>
                <p className="leading-relaxed font-medium">{insight}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Common Issues Distribution Doughnut */}
        <div className="rounded-2xl border border-white/80 bg-white/95 p-5 shadow-sm xl:col-span-5 dark:border-slate-800 dark:bg-slate-900/90">
          <div className="mb-4 flex items-center gap-2">
            <PieChart className="h-4 w-4 text-blue-600" />
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Common Issues Distribution
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-6">
            <div className="relative h-36 w-36 shrink-0">
              <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
                {(data?.commonIssues || []).map((item, idx) => {
                  const dash = (item.percentage / 100) * circumference;
                  const offset = -offsetAcc;
                  offsetAcc += dash;
                  return (
                    <circle
                      key={item.name}
                      cx="60"
                      cy="60"
                      r={radius}
                      fill="transparent"
                      stroke={item.color}
                      strokeWidth={hoveredSlice === idx ? 18 : 15}
                      strokeDasharray={`${dash} ${circumference}`}
                      strokeDashoffset={offset}
                      className="cursor-pointer transition-all"
                      onMouseEnter={() => setHoveredSlice(idx)}
                      onMouseLeave={() => setHoveredSlice(null)}
                    />
                  );
                })}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="font-display text-xl font-bold text-slate-900 tabular-nums dark:text-white">
                  {hoveredSlice !== null && data?.commonIssues[hoveredSlice]
                    ? `${data.commonIssues[hoveredSlice].percentage}%`
                    : data?.stats.totalChats ?? 0}
                </span>
                <span className="text-[11px] text-slate-500">
                  {hoveredSlice !== null && data?.commonIssues[hoveredSlice]
                    ? data.commonIssues[hoveredSlice].name
                    : 'Chats'}
                </span>
              </div>
            </div>

            <div className="flex-1 space-y-2.5 text-xs">
              {(data?.commonIssues || []).map((item, idx) => (
                <div
                  key={item.name}
                  onMouseEnter={() => setHoveredSlice(idx)}
                  onMouseLeave={() => setHoveredSlice(null)}
                  className="flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: item.color }}
                    />
                    <span className="truncate font-medium text-slate-700 dark:text-slate-200">
                      {item.name}
                    </span>
                  </div>
                  <span className="font-display font-bold text-slate-900 tabular-nums dark:text-white">
                    {item.percentage}%
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

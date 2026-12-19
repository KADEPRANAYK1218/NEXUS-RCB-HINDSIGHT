import React, { useEffect, useState } from 'react';
import {
  Activity,
  ArrowRight,
  BarChart3,
  Brain,
  CheckCircle2,
  Clock,
  Eye,
  Lightbulb,
  MessageSquare,
  Plus,
  RefreshCw,
  Ticket,
  TrendingUp,
  UserCheck,
  Users,
} from 'lucide-react';
import type { Customer, CustomerActivity, NavPage } from '../types';

interface DashboardData {
  stats: {
    totalCustomers: number;
    activeCustomers: number;
    totalTickets: number;
    openTickets: number;
    resolvedTickets: number;
    satisfactionRate: number;
    totalChats: number;
    totalMemories: number;
  };
  recentCustomers: Customer[];
  insights: {
    newCustomersThisMonth: number;
    activeCustomers: number;
    returningCustomersPct: number;
  };
  recentActivity: CustomerActivity[];
}

interface DashboardPageProps {
  onNavigate: (page: NavPage) => void;
  onSelectCustomerDetail: (customerId: string) => void;
  onStartChatWithCustomer: (customerId: string) => void;
}

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  return `${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} • ${d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;
}

export function DashboardPage({
  onNavigate,
  onSelectCustomerDetail,
  onStartChatWithCustomer,
}: DashboardPageProps) {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/dashboard');
      if (!res.ok) throw new Error('Failed to load dashboard metrics.');
      const json = (await res.json()) as DashboardData;
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load dashboard.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadDashboard();
  }, []);

  if (loading && !data) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-28 animate-pulse rounded-2xl bg-white/70 dark:bg-slate-800/60"
            />
          ))}
        </div>
        <div className="h-80 animate-pulse rounded-2xl bg-white/70 dark:bg-slate-800/60" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-white p-6 text-center dark:border-rose-900 dark:bg-slate-900">
        <p className="text-sm text-rose-600 dark:text-rose-400">{error || 'Dashboard unavailable'}</p>
        <button
          type="button"
          onClick={() => void loadDashboard()}
          className="mt-3 inline-flex items-center gap-2 rounded-xl accent-gradient px-4 py-2 text-xs font-semibold text-white"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Retry
        </button>
      </div>
    );
  }

  const { stats, recentCustomers, insights, recentActivity } = data;

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-600/10 text-blue-600 dark:bg-blue-500/20 dark:text-blue-300">
            <Activity className="h-5 w-5" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Dashboard
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Overview of customers, support tickets, and persistent AI memory
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => void loadDashboard()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200/80 bg-white/90 px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-xs transition-colors hover:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('new-chat')}
            className="inline-flex items-center gap-2 rounded-xl accent-gradient px-4 py-2 text-xs font-semibold text-white shadow-md transition-opacity hover:opacity-95 whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            <span>New AI Chat</span>
          </button>
        </div>
      </div>

      {/* 4 KPI Stat Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-blue-100/90 bg-gradient-to-br from-[#eef5ff] to-white p-5 shadow-xs dark:border-slate-800 dark:from-slate-800/90 dark:to-slate-900">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-blue-500/15 text-blue-600 dark:text-blue-400">
              <Users className="h-6 w-6" />
            </div>
            <div>
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Total Customers
              </div>
              <div className="mt-0.5 flex items-baseline gap-2">
                <span className="font-display text-2xl font-bold text-slate-900 tabular-nums dark:text-white">
                  {stats.totalCustomers}
                </span>
                <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                  +{insights.newCustomersThisMonth} this mo
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-emerald-100/90 bg-gradient-to-br from-[#ebfbf5] to-white p-5 shadow-xs dark:border-slate-800 dark:from-slate-800/90 dark:to-slate-900">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
              <UserCheck className="h-6 w-6" />
            </div>
            <div>
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Active Customers
              </div>
              <div className="mt-0.5 flex items-baseline gap-2">
                <span className="font-display text-2xl font-bold text-slate-900 tabular-nums dark:text-white">
                  {stats.activeCustomers}
                </span>
                <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                  {stats.totalCustomers > 0
                    ? Math.round((stats.activeCustomers / stats.totalCustomers) * 100)
                    : 0}
                  % active
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-violet-100/90 bg-gradient-to-br from-[#f3f0ff] to-white p-5 shadow-xs dark:border-slate-800 dark:from-slate-800/90 dark:to-slate-900">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-violet-500/15 text-violet-600 dark:text-violet-400">
              <Ticket className="h-6 w-6" />
            </div>
            <div>
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Support Tickets
              </div>
              <div className="mt-0.5 flex items-baseline gap-2">
                <span className="font-display text-2xl font-bold text-slate-900 tabular-nums dark:text-white">
                  {stats.totalTickets}
                </span>
                <span className="text-xs font-semibold text-violet-600 dark:text-violet-400">
                  {stats.openTickets} open
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-amber-100/90 bg-gradient-to-br from-[#fff8eb] to-white p-5 shadow-xs dark:border-slate-800 dark:from-slate-800/90 dark:to-slate-900">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-500 dark:text-amber-400">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <div>
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Satisfaction Rate
              </div>
              <div className="mt-0.5 flex items-baseline gap-2">
                <span className="font-display text-2xl font-bold text-slate-900 tabular-nums dark:text-white">
                  {stats.satisfactionRate}%
                </span>
                <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                  {stats.resolvedTickets} resolved
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content Split */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        {/* Left 2 Columns: Recent Customers + Recent Activity */}
        <div className="space-y-6 xl:col-span-2">
          {/* Recent Customers Table */}
          <div className="rounded-2xl border border-white/80 bg-white/95 p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/90">
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Recent Customers
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('customers')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-cyan-600 hover:text-cyan-700 dark:text-cyan-400"
              >
                <span>View All</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-xs font-semibold text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    <th className="pb-3 pr-3">Name</th>
                    <th className="pb-3 pr-3">Email</th>
                    <th className="pb-3 pr-3">Status</th>
                    <th className="pb-3 pr-3">Last Activity</th>
                    <th className="pb-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {recentCustomers.map((c) => (
                    <tr
                      key={c.id}
                      className="group transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/50"
                    >
                      <td className="py-3 pr-3">
                        <div className="flex items-center gap-3">
                          <div
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
                            style={{ backgroundColor: c.avatar_color || '#6366f1' }}
                          >
                            {c.name.charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <div className="font-semibold text-slate-900 dark:text-white">
                              {c.name}
                            </div>
                            <div className="text-[11px] text-slate-400 tabular-nums">
                              {c.customer_code} • {c.plan}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 pr-3 text-xs text-slate-600 dark:text-slate-300">
                        {c.email}
                      </td>
                      <td className="py-3 pr-3">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            c.status === 'Active'
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                              : c.status === 'Pending'
                              ? 'bg-blue-50 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300'
                              : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              c.status === 'Active'
                                ? 'bg-emerald-500'
                                : c.status === 'Pending'
                                ? 'bg-blue-500'
                                : 'bg-slate-400'
                            }`}
                          />
                          {c.status}
                        </span>
                      </td>
                      <td className="py-3 pr-3 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                        {formatDateTime(c.last_activity_at)}
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onSelectCustomerDetail(c.id)}
                            title={`View ${c.name} details`}
                            aria-label={`View ${c.name} details`}
                            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:border-cyan-400 hover:text-cyan-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onStartChatWithCustomer(c.id)}
                            title={`Start chat with ${c.name}`}
                            aria-label={`Start chat with ${c.name}`}
                            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:border-blue-400 hover:text-blue-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                          >
                            <MessageSquare className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Recent Activity Feed */}
          <div className="rounded-2xl border border-white/80 bg-white/95 p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/90">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Recent Activity
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('chat-history')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-cyan-600 hover:text-cyan-700 dark:text-cyan-400"
              >
                <span>Chat History</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="space-y-3">
              {recentActivity.map((act) => (
                <div
                  key={act.id}
                  className="flex items-start justify-between gap-4 rounded-xl bg-slate-50/80 px-4 py-3 dark:bg-slate-800/50"
                >
                  <div className="flex items-start gap-3">
                    <div
                      className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
                      style={{ backgroundColor: act.avatar_color || '#0ea5e9' }}
                    >
                      {(act.customer_name || 'C').charAt(0)}
                    </div>
                    <div>
                      <div className="text-sm font-semibold text-slate-900 dark:text-white">
                        {act.title}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {act.customer_name} ({act.customer_code}) — {act.detail}
                      </div>
                    </div>
                  </div>
                  <div className="shrink-0 text-xs text-slate-400 tabular-nums">
                    {formatDateTime(act.created_at)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right Column: Customer Insights + Quick Navigation */}
        <div className="space-y-6">
          <div className="rounded-2xl border border-white/80 bg-white/95 p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/90">
            <div className="mb-4 flex items-center gap-2">
              <TrendingUp className="h-5 w-5 text-blue-600 dark:text-blue-400" />
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Customer Insights
              </h2>
            </div>

            <div className="space-y-3.5 text-sm">
              <div className="flex items-center justify-between py-1">
                <span className="text-slate-600 dark:text-slate-300">New Customers (30d)</span>
                <span className="font-display font-bold text-emerald-600 tabular-nums dark:text-emerald-400">
                  +{insights.newCustomersThisMonth}
                </span>
              </div>
              <div className="flex items-center justify-between border-t border-slate-100 py-2.5 dark:border-slate-800">
                <span className="text-slate-600 dark:text-slate-300">Active Customers</span>
                <span className="font-display font-bold text-slate-900 tabular-nums dark:text-white">
                  {insights.activeCustomers}
                </span>
              </div>
              <div className="flex items-center justify-between border-t border-slate-100 py-2.5 dark:border-slate-800">
                <span className="text-slate-600 dark:text-slate-300">Returning Customers</span>
                <span className="font-display font-bold text-slate-900 tabular-nums dark:text-white">
                  {insights.returningCustomersPct}%
                </span>
              </div>
              <div className="flex items-center justify-between border-t border-slate-100 py-2.5 dark:border-slate-800">
                <span className="text-slate-600 dark:text-slate-300">AI Memories Stored</span>
                <span className="font-display font-bold text-cyan-600 tabular-nums dark:text-cyan-400">
                  {stats.totalMemories}
                </span>
              </div>
            </div>

            <div className="mt-4 flex items-start gap-2.5 rounded-xl bg-blue-50/90 p-3.5 text-xs text-slate-700 dark:bg-blue-950/50 dark:text-slate-200">
              <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
              <span>
                Keep engaging with your customers using Hindsight memory for faster, personalized support outcomes.
              </span>
            </div>
          </div>

          {/* Quick Navigation */}
          <div className="rounded-2xl border border-white/80 bg-white/95 p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/90">
            <h2 className="mb-3.5 font-display text-lg font-bold text-slate-900 dark:text-white">
              Quick Navigation
            </h2>
            <div className="grid grid-cols-1 gap-2.5">
              <button
                type="button"
                onClick={() => onNavigate('new-chat')}
                className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-4 py-3 text-left transition-colors hover:border-cyan-300 hover:bg-cyan-50/50 dark:border-slate-800 dark:bg-slate-800/60 dark:hover:border-cyan-700"
              >
                <div className="flex items-center gap-3">
                  <MessageSquare className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">
                      Launch AI Chat
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Text, file upload & Voice Mode
                    </div>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-slate-400" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('chat-history')}
                className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-4 py-3 text-left transition-colors hover:border-blue-300 hover:bg-blue-50/50 dark:border-slate-800 dark:bg-slate-800/60 dark:hover:border-blue-700"
              >
                <div className="flex items-center gap-3">
                  <Clock className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">
                      Chat History
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {stats.totalChats} saved conversations
                    </div>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-slate-400" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('ai-memory')}
                className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-4 py-3 text-left transition-colors hover:border-violet-300 hover:bg-violet-50/50 dark:border-slate-800 dark:bg-slate-800/60 dark:hover:border-violet-700"
              >
                <div className="flex items-center gap-3">
                  <Brain className="h-4 w-4 text-violet-600 dark:text-violet-400" />
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">
                      AI Memory
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Manage Hindsight memory banks
                    </div>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-slate-400" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('analytics')}
                className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-4 py-3 text-left transition-colors hover:border-emerald-300 hover:bg-emerald-50/50 dark:border-slate-800 dark:bg-slate-800/60 dark:hover:border-emerald-700"
              >
                <div className="flex items-center gap-3">
                  <BarChart3 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">
                      Analytics
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Resolution & topic metrics
                    </div>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-slate-400" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

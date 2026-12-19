import React, { useState } from 'react';
import {
  BarChart3,
  Bell,
  Brain,
  Clock,
  Home,
  Menu,
  MessageSquare,
  Rocket,
  Settings,
  Users,
  X,
} from 'lucide-react';
import type { CustomerActivity, HealthStatus, NavPage } from '../types';

interface SidebarShellProps {
  activePage: NavPage;
  onNavigate: (page: NavPage) => void;
  health: HealthStatus | null;
  recentAlerts: CustomerActivity[];
  operatorInitial?: string;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{ id: NavPage; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'new-chat', label: 'New Chat', icon: MessageSquare },
  { id: 'dashboard', label: 'Dashboard', icon: Home },
  { id: 'chat-history', label: 'Chat History', icon: Clock },
  { id: 'customers', label: 'Customers', icon: Users },
  { id: 'ai-memory', label: 'AI Memory', icon: Brain },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings },
];

function getGreeting(): string {
  const hr = new Date().getHours();
  if (hr < 12) return 'Good morning!';
  if (hr < 17) return 'Good afternoon!';
  return 'Good evening!';
}

export function SidebarShell({
  activePage,
  onNavigate,
  health,
  recentAlerts,
  operatorInitial = 'P',
  children,
}: SidebarShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);

  const normalizedActive: NavPage = activePage === 'customer-detail' ? 'customers' : activePage;

  const sidebarContent = (
    <div className="relative flex h-full flex-col justify-between overflow-hidden bg-gradient-to-b from-[#07142b] via-[#0a1c3b] to-[#081733] text-white select-none">
      {/* Subtle bottom cyan cyber-wave backdrop matching screenshots */}
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-0 w-full opacity-35"
        viewBox="0 0 260 120"
        fill="none"
      >
        <path
          d="M0 90 C 60 50, 120 115, 190 75 C 225 55, 245 70, 260 60 L 260 120 L 0 120 Z"
          fill="url(#waveGrad)"
        />
        <path
          d="M0 100 C 70 65, 130 120, 210 82 C 235 70, 250 85, 260 78"
          stroke="#22d3ee"
          strokeOpacity="0.45"
          strokeWidth="1.5"
        />
        <defs>
          <linearGradient id="waveGrad" x1="0" y1="50" x2="260" y2="120" gradientUnits="userSpaceOnUse">
            <stop stopColor="#06b6d4" stopOpacity="0.28" />
            <stop offset="1" stopColor="#08142b" stopOpacity="0.02" />
          </linearGradient>
        </defs>
      </svg>

      <div className="relative z-10 px-4 pt-5">
        {/* Brand Logo */}
        <button
          type="button"
          onClick={() => {
            onNavigate('new-chat');
            setMobileOpen(false);
          }}
          className="mb-7 flex w-full items-center gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 rounded-xl p-1"
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cyan-500/15 ring-1 ring-cyan-400/40 shadow-[0_0_16px_rgba(34,211,238,0.28)]">
            <Brain className="h-6 w-6 text-cyan-300" />
          </div>
          <div className="min-w-0">
            <div className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap">
              SupportMemory
            </div>
            <div className="text-[11px] font-medium text-cyan-200/70 whitespace-nowrap">
              Remember. Resolve. Repeat.
            </div>
          </div>
        </button>

        {/* Strict 7-Item Navigation */}
        <nav aria-label="Primary Navigation" className="space-y-1.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = normalizedActive === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onNavigate(item.id);
                  setMobileOpen(false);
                }}
                className={`group flex w-full items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium transition-all duration-150 whitespace-nowrap ${
                  isActive
                    ? 'accent-gradient text-white shadow-[0_6px_18px_rgba(6,182,212,0.32)]'
                    : 'text-slate-300 hover:bg-white/8 hover:text-white'
                }`}
              >
                <Icon
                  className={`h-[18px] w-[18px] shrink-0 transition-colors ${
                    isActive ? 'text-white' : 'text-slate-400 group-hover:text-cyan-300'
                  }`}
                />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Powered by Hindsight Footer Card */}
      <div className="relative z-10 p-4">
        <div
          onClick={() => {
            onNavigate('ai-memory');
            setMobileOpen(false);
          }}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              onNavigate('ai-memory');
              setMobileOpen(false);
            }
          }}
          className="cursor-pointer rounded-2xl border border-cyan-400/20 bg-white/[0.06] p-4 backdrop-blur-md transition-colors hover:bg-white/[0.1]"
        >
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-400/25 to-blue-500/25 text-cyan-300 ring-1 ring-cyan-300/30">
              <Rocket className="h-4 w-4" />
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-300">Powered by</div>
              <div className="font-display text-sm font-bold text-white">Hindsight</div>
            </div>
          </div>
          <p className="mt-2.5 text-[11px] leading-relaxed text-slate-300/85">
            Persistent Memory for Smarter Support
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex h-screen w-full overflow-hidden bg-[#07142b]">
      {/* Desktop Sidebar */}
      <aside className="hidden w-[252px] shrink-0 lg:block">{sidebarContent}</aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-[260px] max-w-[80vw] h-full shadow-2xl">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation menu"
              className="absolute right-3 top-4 z-20 rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Right Main Column */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Top Navy Header Bar matching screenshots */}
        <header className="flex h-[68px] shrink-0 items-center justify-between gap-4 bg-gradient-to-r from-[#08162f] via-[#0c2042] to-[#0a1b38] px-4 sm:px-7 text-white">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-lg p-2 text-slate-200 hover:bg-white/10 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-400/15 text-lg">
              <span aria-hidden="true">👋</span>
            </div>
            <div className="min-w-0">
              <div className="font-display text-base sm:text-lg font-bold tracking-tight text-white truncate">
                {getGreeting()}
              </div>
              <div className="text-xs text-slate-300/80 truncate">
                Your AI support workspace is ready.
              </div>
            </div>
          </div>

          <div className="relative flex shrink-0 items-center gap-3">
            {/* Live AI Telemetry Status Indicator */}
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              title={
                health?.aiOnline
                  ? `Connected: ${health.llm.provider} (${health.llm.model})`
                  : 'AI fallback mode — check Settings > Integrations'
              }
              className={`hidden sm:inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                health?.aiOnline
                  ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                  : 'border-amber-400/35 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  health?.aiOnline ? 'bg-emerald-400' : 'bg-amber-400'
                }`}
              />
              <span>{health?.aiOnline ? 'AI Online' : 'Local Mode'}</span>
            </button>

            {/* Notifications Popover Trigger */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setAlertsOpen((v) => !v)}
                aria-label="Workspace notifications"
                className="relative flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-slate-200 transition-colors hover:bg-white/20"
              >
                <Bell className="h-4 w-4" />
                {recentAlerts.length > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white tabular-nums">
                    {Math.min(recentAlerts.length, 9)}
                  </span>
                )}
              </button>

              {alertsOpen && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setAlertsOpen(false)}
                  />
                  <div className="absolute right-0 top-12 z-40 w-80 rounded-2xl border border-slate-200 bg-white p-3 text-slate-800 shadow-2xl dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
                    <div className="mb-2 flex items-center justify-between px-1">
                      <span className="font-display text-sm font-semibold">Recent Alerts</span>
                      <button
                        type="button"
                        onClick={() => {
                          setAlertsOpen(false);
                          onNavigate('chat-history');
                        }}
                        className="text-xs font-medium text-cyan-600 hover:text-cyan-700 dark:text-cyan-400"
                      >
                        View all
                      </button>
                    </div>
                    <div className="max-h-64 space-y-1.5 overflow-y-auto">
                      {recentAlerts.length === 0 ? (
                        <div className="py-6 text-center text-xs text-slate-500">
                          No recent workspace alerts.
                        </div>
                      ) : (
                        recentAlerts.slice(0, 5).map((act) => (
                          <div
                            key={act.id}
                            className="rounded-xl bg-slate-50 p-2.5 text-xs dark:bg-slate-800/70"
                          >
                            <div className="font-semibold text-slate-900 dark:text-slate-100">
                              {act.title}
                            </div>
                            <div className="mt-0.5 text-slate-500 dark:text-slate-400">
                              {act.customer_name || 'Customer'} •{' '}
                              {new Date(act.created_at).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Operator Profile Circle */}
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              title="Workspace Settings & Profile"
              className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 font-display text-sm font-bold text-white shadow-md ring-2 ring-white/20 transition-transform hover:scale-105"
            >
              {operatorInitial}
            </button>
          </div>
        </header>

        {/* Rounded Workspace Viewport */}
        <main className="workspace-canvas relative flex-1 overflow-y-auto rounded-tl-[26px] p-4 sm:p-6 lg:p-7 dark:text-slate-100">
          {children}
        </main>
      </div>
    </div>
  );
}

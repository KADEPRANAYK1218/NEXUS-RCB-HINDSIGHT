import React, { useEffect, useState } from 'react';
import {
  Bell,
  Bot,
  CheckCircle2,
  Database,
  Download,
  Globe,
  Info,
  KeyRound,
  Link2,
  Mic,
  Palette,
  RefreshCw,
  RotateCcw,
  Save,
  Settings,
  Shield,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { HealthStatus, WorkspaceSettings } from '../types';

interface SettingsPageProps {
  settings: WorkspaceSettings;
  onUpdateSettings: (next: WorkspaceSettings) => Promise<void>;
  onResetSettings: () => Promise<void>;
  health: HealthStatus | null;
  onRefreshHealth: () => Promise<void>;
}

export function SettingsPage({
  settings,
  onUpdateSettings,
  onResetSettings,
  health,
  onRefreshHealth,
}: SettingsPageProps) {
  const [tab, setTab] = useState<'general' | 'appearance' | 'integrations' | 'notifications' | 'security'>('general');
  const [draft, setDraft] = useState<WorkspaceSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  // Hindsight live test
  const [hsTestResult, setHsTestResult] = useState<{
    connected: boolean;
    message: string;
  } | null>(null);
  const [testingHs, setTestingHs] = useState(false);

  // Security state
  const [secProfile, setSecProfile] = useState({ operator_name: '', operator_email: '' });
  const [sessions, setSessions] = useState<
    Array<{ id: string; device: string; location: string; last_active_at: string; is_current: number }>
  >([]);
  const [newPassword, setNewPassword] = useState('');
  const [secMsg, setSecMsg] = useState<string | null>(null);

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  useEffect(() => {
    if (tab !== 'security') return;
    (async () => {
      const res = await fetch('/api/security');
      if (!res.ok) return;
      const json = await res.json();
      if (json.profile) {
        setSecProfile({
          operator_name: json.profile.operator_name || '',
          operator_email: json.profile.operator_email || '',
        });
      }
      setSessions(json.sessions || []);
    })();
  }, [tab]);

  const applyAndSave = async (updated: WorkspaceSettings) => {
    setDraft(updated);
    setSaving(true);
    try {
      await onUpdateSettings(updated);
      setSavedMsg('Settings saved to workspace database.');
      setTimeout(() => setSavedMsg(null), 2500);
    } finally {
      setSaving(false);
    }
  };

  const handleTestHindsight = async () => {
    setTestingHs(true);
    try {
      const res = await fetch('/api/memory/test-hindsight', { method: 'POST' });
      const json = await res.json();
      setHsTestResult(json);
      await onRefreshHealth();
    } finally {
      setTestingHs(false);
    }
  };

  const handleSaveSecurityProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/security/profile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(secProfile),
    });
    if (res.ok) {
      setSecMsg('Operator profile updated.');
      setTimeout(() => setSecMsg(null), 2500);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/security/password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ newPassword }),
    });
    const json = await res.json();
    if (res.ok) {
      setNewPassword('');
      setSecMsg('Workspace password securely updated.');
    } else {
      setSecMsg(json.error || 'Failed to update password.');
    }
    setTimeout(() => setSecMsg(null), 3000);
  };

  const handleRevokeSession = async (id: string) => {
    await fetch(`/api/security/sessions/${encodeURIComponent(id)}`, { method: 'DELETE' });
    setSessions((prev) => prev.filter((s) => s.id !== id));
  };

  return (
    <div className="space-y-6">
      {/* Header Row matching Settings screenshot */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-600/10 text-blue-600 dark:bg-blue-500/20 dark:text-blue-300">
            <Settings className="h-5 w-5" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Settings
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Customize your workspace and preferences
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <a
            href="/api/export-zip"
            download="SupportMemory-Updated.zip"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white/95 px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-xs hover:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <Download className="h-3.5 w-3.5 text-cyan-600" />
            <span>Export Project ZIP</span>
          </a>
          <button
            type="button"
            onClick={() => void onResetSettings()}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white/95 px-4 py-2 text-xs font-semibold text-slate-700 shadow-xs hover:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <RotateCcw className="h-3.5 w-3.5 text-blue-600" />
            <span>Reset to Default</span>
          </button>
        </div>
      </div>

      {/* 5 Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { id: 'general', label: 'General', icon: Settings },
            { id: 'appearance', label: 'Appearance', icon: Palette },
            { id: 'integrations', label: 'Integrations', icon: Link2 },
            { id: 'notifications', label: 'Notifications', icon: Bell },
            { id: 'security', label: 'Security', icon: Shield },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition-all whitespace-nowrap ${
                active
                  ? 'accent-gradient text-white shadow-md'
                  : 'bg-white/90 text-slate-600 hover:bg-white dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {savedMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4" />
          <span>{savedMsg}</span>
        </div>
      )}

      {/* TAB: GENERAL */}
      {tab === 'general' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* General Settings Card */}
            <div className="rounded-2xl border border-white/80 bg-white/95 p-5 shadow-sm lg:col-span-6 dark:border-slate-800 dark:bg-slate-900/90">
              <h2 className="mb-4 font-display text-lg font-bold text-slate-900 dark:text-white">
                General Settings
              </h2>
              <div className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
                <div className="flex items-center justify-between gap-4 py-3.5">
                  <div className="flex items-center gap-3">
                    <Globe className="h-4 w-4 text-slate-500" />
                    <span className="font-semibold text-slate-800 dark:text-slate-100">Language</span>
                  </div>
                  <select
                    aria-label="Workspace language"
                    value={draft.language}
                    onChange={(e) => void applyAndSave({ ...draft, language: e.target.value })}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <option value="English">English</option>
                    <option value="Hindi">Hindi</option>
                    <option value="Spanish">Spanish</option>
                    <option value="French">French</option>
                    <option value="German">German</option>
                  </select>
                </div>

                <div className="flex items-center justify-between gap-4 py-3.5">
                  <div className="flex items-center gap-3">
                    <Sparkles className="h-4 w-4 text-slate-500" />
                    <span className="font-semibold text-slate-800 dark:text-slate-100">Time Zone</span>
                  </div>
                  <select
                    aria-label="Workspace timezone"
                    value={draft.timezone}
                    onChange={(e) => void applyAndSave({ ...draft, timezone: e.target.value })}
                    className="max-w-[230px] rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <option value="(GMT+05:30) India Standard Time">(GMT+05:30) India Standard Time</option>
                    <option value="(GMT+00:00) UTC">(GMT+00:00) UTC</option>
                    <option value="(GMT-08:00) Pacific Time">(GMT-08:00) Pacific Time</option>
                    <option value="(GMT-05:00) Eastern Time">(GMT-05:00) Eastern Time</option>
                  </select>
                </div>

                <div className="flex items-center justify-between gap-4 py-3.5">
                  <div>
                    <div className="font-semibold text-slate-800 dark:text-slate-100">
                      Auto-Save Chat History
                    </div>
                    <div className="text-xs text-slate-500">Keep your chats automatically</div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={draft.autoSaveChatHistory}
                    onClick={() =>
                      void applyAndSave({ ...draft, autoSaveChatHistory: !draft.autoSaveChatHistory })
                    }
                    className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors ${
                      draft.autoSaveChatHistory ? 'bg-teal-500' : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                  >
                    <span
                      className={`inline-block h-5 w-5 translate-y-0.5 rounded-full bg-white shadow-sm transition-transform ${
                        draft.autoSaveChatHistory ? 'translate-x-5.5' : 'translate-x-0.5'
                      }`}
                    />
                  </button>
                </div>

                <div className="flex items-center justify-between gap-4 py-3.5">
                  <div>
                    <div className="font-semibold text-slate-800 dark:text-slate-100">
                      Show AI Suggestions
                    </div>
                    <div className="text-xs text-slate-500">Get helpful suggestions while chatting</div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={draft.showAiSuggestions}
                    onClick={() =>
                      void applyAndSave({ ...draft, showAiSuggestions: !draft.showAiSuggestions })
                    }
                    className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors ${
                      draft.showAiSuggestions ? 'bg-teal-500' : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                  >
                    <span
                      className={`inline-block h-5 w-5 translate-y-0.5 rounded-full bg-white shadow-sm transition-transform ${
                        draft.showAiSuggestions ? 'translate-x-5.5' : 'translate-x-0.5'
                      }`}
                    />
                  </button>
                </div>
              </div>
            </div>

            {/* Support Preferences Card */}
            <div className="flex flex-col justify-between rounded-2xl border border-white/80 bg-white/95 p-5 shadow-sm lg:col-span-6 dark:border-slate-800 dark:bg-slate-900/90">
              <div>
                <h2 className="mb-4 font-display text-lg font-bold text-slate-900 dark:text-white">
                  Support Preferences
                </h2>
                <div className="space-y-3.5 text-sm">
                  <label className="flex cursor-pointer items-center gap-3">
                    <input
                      type="checkbox"
                      checked={draft.enableVoiceMode}
                      onChange={(e) =>
                        void applyAndSave({ ...draft, enableVoiceMode: e.target.checked })
                      }
                      className="h-4 w-4 rounded accent-blue-600"
                    />
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      Enable Voice Mode
                    </span>
                  </label>
                  <label className="flex cursor-pointer items-center gap-3">
                    <input
                      type="checkbox"
                      checked={draft.enableVoiceOverReplies}
                      onChange={(e) =>
                        void applyAndSave({ ...draft, enableVoiceOverReplies: e.target.checked })
                      }
                      className="h-4 w-4 rounded accent-blue-600"
                    />
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      Enable Voice Over Replies
                    </span>
                  </label>
                  <label className="flex cursor-pointer items-center gap-3">
                    <input
                      type="checkbox"
                      checked={draft.notifyNewFeatures}
                      onChange={(e) =>
                        void applyAndSave({ ...draft, notifyNewFeatures: e.target.checked })
                      }
                      className="h-4 w-4 rounded accent-blue-600"
                    />
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      Notify me about new features
                    </span>
                  </label>
                </div>
              </div>

              <div className="mt-6 flex items-center gap-2.5 rounded-xl bg-blue-50/90 px-4 py-3 text-xs font-medium text-slate-700 dark:bg-blue-950/50 dark:text-slate-200">
                <Info className="h-4 w-4 shrink-0 text-blue-600" />
                <span>Your settings are saved automatically.</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={() => void applyAndSave(draft)}
            className="inline-flex items-center gap-2 rounded-xl accent-gradient px-6 py-2.5 text-sm font-semibold text-white shadow-md"
          >
            <Save className="h-4 w-4" />
            <span>{saving ? 'Saving...' : 'Save Changes'}</span>
          </button>
        </div>
      )}

      {/* TAB: APPEARANCE */}
      {tab === 'appearance' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-white/80 bg-white/95 p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/90">
            <h2 className="mb-4 font-display text-lg font-bold text-slate-900 dark:text-white">
              Workspace Theme
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {(
                [
                  { id: 'light', label: 'Light Theme', desc: 'Crisp blue-lavender canvas', preview: 'bg-gradient-to-br from-sky-100 to-white border-sky-200' },
                  { id: 'dark', label: 'Dark Theme', desc: 'High-contrast slate workspace', preview: 'bg-slate-900 border-slate-700 text-white' },
                  { id: 'gradient', label: 'Gradient Theme', desc: 'Deep navy & teal aura', preview: 'bg-gradient-to-br from-[#163a5f] to-[#071022] border-cyan-700 text-white' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => void applyAndSave({ ...draft, theme: t.id })}
                  className={`rounded-2xl border p-4 text-left transition-all ${
                    draft.theme === t.id
                      ? 'border-cyan-500 ring-2 ring-cyan-400/40'
                      : 'border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <div className={`mb-3 h-14 w-full rounded-xl border ${t.preview}`} />
                  <div className="font-display text-sm font-bold text-slate-900 dark:text-white">
                    {t.label}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">{t.desc}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-white/80 bg-white/95 p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/90">
            <h2 className="mb-4 font-display text-lg font-bold text-slate-900 dark:text-white">
              Accent Color Preference
            </h2>
            <div className="grid grid-cols-2 gap-3">
              {(
                [
                  { id: 'cyan', label: 'Cyan & Teal (Default)', swatch: 'from-cyan-500 to-teal-500' },
                  { id: 'blue', label: 'Royal Blue', swatch: 'from-blue-500 to-blue-700' },
                  { id: 'violet', label: 'Indigo Violet', swatch: 'from-violet-500 to-purple-700' },
                  { id: 'emerald', label: 'Emerald Mint', swatch: 'from-emerald-500 to-teal-600' },
                ] as const
              ).map((acc) => (
                <button
                  key={acc.id}
                  type="button"
                  onClick={() => void applyAndSave({ ...draft, accentColor: acc.id })}
                  className={`flex items-center gap-3 rounded-xl border p-3.5 text-left transition-all ${
                    draft.accentColor === acc.id
                      ? 'border-cyan-500 bg-cyan-50/40 ring-2 ring-cyan-400/30 dark:bg-cyan-950/30'
                      : 'border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <span className={`h-7 w-7 shrink-0 rounded-full bg-gradient-to-br ${acc.swatch}`} />
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                    {acc.label}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB: INTEGRATIONS */}
      {tab === 'integrations' && (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          {/* Hindsight Integration */}
          <div className="flex flex-col justify-between rounded-2xl border border-white/80 bg-white/95 p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/90">
            <div>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <Database className="h-5 w-5 text-cyan-600" />
                  <h3 className="font-display text-base font-bold">Hindsight Memory</h3>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    health?.hindsight.configured
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-amber-50 text-amber-700'
                  }`}
                >
                  {health?.hindsight.configured ? 'Configured' : 'Local Sync'}
                </span>
              </div>
              <p className="mt-2.5 text-xs text-slate-500 dark:text-slate-400">
                Endpoint: <span className="font-mono">{health?.hindsight.url || 'https://api.hindsight.vectorize.io'}</span>
              </p>
              {hsTestResult && (
                <div
                  className={`mt-3 rounded-xl p-2.5 text-xs ${
                    hsTestResult.connected
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-amber-50 text-amber-700'
                  }`}
                >
                  {hsTestResult.message}
                </div>
              )}
            </div>
            <button
              type="button"
              disabled={testingHs}
              onClick={() => void handleTestHindsight()}
              className="mt-4 inline-flex items-center justify-center gap-2 rounded-xl border border-cyan-200 bg-cyan-50 py-2 text-xs font-semibold text-cyan-800 hover:bg-cyan-100"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${testingHs ? 'animate-spin' : ''}`} />
              <span>{testingHs ? 'Testing...' : 'Test Hindsight Connection'}</span>
            </button>
          </div>

          {/* LLM Provider Integration */}
          <div className="rounded-2xl border border-white/80 bg-white/95 p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/90">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Bot className="h-5 w-5 text-blue-600" />
                <h3 className="font-display text-base font-bold">LLM Configuration</h3>
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                  health?.llm.configured
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-rose-50 text-rose-700'
                }`}
              >
                {health?.llm.configured ? 'Connected' : 'Missing Key'}
              </span>
            </div>
            <div className="mt-3 space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
              <div>
                Provider: <strong>{health?.llm.provider || 'Checking...'}</strong>
              </div>
              <div>
                Active Model: <strong className="font-mono">{health?.llm.model || '—'}</strong>
              </div>
              <p className="pt-2 text-slate-400">
                API keys are managed securely on the server via environment secrets (`.env`).
              </p>
            </div>
          </div>

          {/* Voice Services Status */}
          <div className="rounded-2xl border border-white/80 bg-white/95 p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/90">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Mic className="h-5 w-5 text-teal-600" />
                <h3 className="font-display text-base font-bold">Voice Services</h3>
              </div>
              <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                Browser Native
              </span>
            </div>
            <div className="mt-3 space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
              <div>
                Speech Recognition:{' '}
                <strong>
                  {'SpeechRecognition' in window || 'webkitSpeechRecognition' in window
                    ? 'Available'
                    : 'Unsupported Browser'}
                </strong>
              </div>
              <div>
                Text-to-Speech:{' '}
                <strong>{'speechSynthesis' in window ? 'Available' : 'Unavailable'}</strong>
              </div>
              <div>
                Voice Mode Setting: <strong>{draft.enableVoiceMode ? 'Enabled' : 'Disabled'}</strong>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB: NOTIFICATIONS */}
      {tab === 'notifications' && (
        <div className="max-w-2xl rounded-2xl border border-white/80 bg-white/95 p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/90">
          <h2 className="mb-4 font-display text-lg font-bold text-slate-900 dark:text-white">
            Notification Preferences
          </h2>
          <div className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
            {(
              [
                { key: 'chatAlerts', label: 'New Chat Alerts', desc: 'Alert when a customer starts a new AI chat' },
                { key: 'ticketAlerts', label: 'Support Ticket Alerts', desc: 'Notify when tickets are opened or updated' },
                { key: 'escalationAlerts', label: 'High-Priority Escalations', desc: 'Highlight urgent technical or access issues' },
                { key: 'soundEffects', label: 'Workspace Notification Sound', desc: 'Play a subtle chime for incoming responses' },
              ] as const
            ).map((item) => (
              <div key={item.key} className="flex items-center justify-between gap-4 py-3.5">
                <div>
                  <div className="font-semibold text-slate-800 dark:text-slate-100">{item.label}</div>
                  <div className="text-xs text-slate-500">{item.desc}</div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={draft[item.key]}
                  onClick={() => void applyAndSave({ ...draft, [item.key]: !draft[item.key] })}
                  className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors ${
                    draft[item.key] ? 'bg-teal-500' : 'bg-slate-300 dark:bg-slate-700'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 translate-y-0.5 rounded-full bg-white shadow-sm transition-transform ${
                      draft[item.key] ? 'translate-x-5.5' : 'translate-x-0.5'
                    }`}
                  />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB: SECURITY */}
      {tab === 'security' && (
        <div className="space-y-5">
          {secMsg && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-700">
              {secMsg}
            </div>
          )}

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <form
              onSubmit={(e) => void handleSaveSecurityProfile(e)}
              className="rounded-2xl border border-white/80 bg-white/95 p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/90"
            >
              <h2 className="mb-4 font-display text-lg font-bold text-slate-900 dark:text-white">
                Account Settings
              </h2>
              <div className="space-y-3 text-sm">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-500">Operator Name</label>
                  <input
                    type="text"
                    value={secProfile.operator_name}
                    onChange={(e) => setSecProfile({ ...secProfile, operator_name: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-500">Operator Email</label>
                  <input
                    type="email"
                    value={secProfile.operator_email}
                    onChange={(e) => setSecProfile({ ...secProfile, operator_email: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <button
                  type="submit"
                  className="rounded-xl accent-gradient px-4 py-2 text-xs font-semibold text-white"
                >
                  Update Account
                </button>
              </div>
            </form>

            <form
              onSubmit={(e) => void handleChangePassword(e)}
              className="rounded-2xl border border-white/80 bg-white/95 p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/90"
            >
              <div className="mb-4 flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-blue-600" />
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  Password Management
                </h2>
              </div>
              <div className="space-y-3 text-sm">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-500">
                    New Workspace Password (min 8 chars)
                  </label>
                  <input
                    type="password"
                    minLength={8}
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Enter new password..."
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <button
                  type="submit"
                  className="rounded-xl accent-gradient px-4 py-2 text-xs font-semibold text-white"
                >
                  Update Password
                </button>
              </div>
            </form>
          </div>

          <div className="rounded-2xl border border-white/80 bg-white/95 p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/90">
            <h2 className="mb-3 font-display text-lg font-bold text-slate-900 dark:text-white">
              Active Sessions
            </h2>
            <div className="divide-y divide-slate-100 text-xs dark:divide-slate-800">
              {sessions.map((s) => (
                <div key={s.id} className="flex items-center justify-between py-3">
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white">
                      {s.device}{' '}
                      {s.is_current ? (
                        <span className="ml-2 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                          Current Session
                        </span>
                      ) : null}
                    </div>
                    <div className="text-slate-500">
                      {s.location} • Last active {new Date(s.last_active_at).toLocaleString()}
                    </div>
                  </div>
                  {!s.is_current && (
                    <button
                      type="button"
                      onClick={() => void handleRevokeSession(s.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1 font-semibold text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>Revoke</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

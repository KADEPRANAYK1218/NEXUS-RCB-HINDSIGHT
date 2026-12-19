import React, { useCallback, useEffect, useState } from 'react';
import {
  BookOpen,
  Brain,
  CheckCircle2,
  ChevronRight,
  Database,
  MessageSquare,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Shield,
  Sparkles,
  Trash2,
  User,
  X,
} from 'lucide-react';
import type { Customer, MemoryCategory, MemoryItem } from '../types';

interface MemoryResponse {
  totalMemories: number;
  knowledgeSources: number;
  lastUpdated: string | null;
  categories: MemoryCategory[];
  memories: MemoryItem[];
  usage: {
    usedBytes: number;
    capacityBytes: number;
    percentage: number;
    hindsightConfigured: boolean;
  };
}

interface AiMemoryPageProps {
  customers: Customer[];
  onDataChanged: () => void;
}

function getCategoryMeta(name: string) {
  switch (name) {
    case 'User Preferences':
      return { Icon: User, color: 'bg-blue-50 text-blue-600 dark:bg-blue-900/40 dark:text-blue-300' };
    case 'Past Conversations':
      return { Icon: MessageSquare, color: 'bg-sky-50 text-sky-600 dark:bg-sky-900/40 dark:text-sky-300' };
    case 'Support Resolutions':
      return { Icon: CheckCircle2, color: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-900/40 dark:text-emerald-300' };
    case 'Knowledge Base':
      return { Icon: BookOpen, color: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-900/40 dark:text-indigo-300' };
    default:
      return { Icon: Shield, color: 'bg-violet-50 text-violet-600 dark:bg-violet-900/40 dark:text-violet-300' };
  }
}

export function AiMemoryPage({ customers, onDataChanged }: AiMemoryPageProps) {
  const [data, setData] = useState<MemoryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [manageOpen, setManageOpen] = useState(false);
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);

  // Add memory form
  const [newContent, setNewContent] = useState('');
  const [newCategory, setNewCategory] = useState('Knowledge Base');
  const [newCustomerId, setNewCustomerId] = useState('');
  const [adding, setAdding] = useState(false);

  // Recall test
  const [recallQuery, setRecallQuery] = useState('');
  const [recallCustomerId, setRecallCustomerId] = useState(customers[0]?.id || '');
  const [recallResults, setRecallResults] = useState<MemoryItem[] | null>(null);
  const [recallStatus, setRecallStatus] = useState<string | null>(null);

  const loadMemory = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search) qs.set('search', search);
      if (selectedCategory) qs.set('category', selectedCategory);
      if (selectedCustomerId) qs.set('customerId', selectedCustomerId);

      const res = await fetch(`/api/memory?${qs.toString()}`);
      if (!res.ok) return;
      const json = (await res.json()) as MemoryResponse;
      setData(json);
    } finally {
      setLoading(false);
    }
  }, [search, selectedCategory, selectedCustomerId]);

  useEffect(() => {
    void loadMemory();
  }, [loadMemory]);

  const handleToggleCategory = async (cat: MemoryCategory) => {
    await fetch(`/api/memory/categories/${encodeURIComponent(cat.id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled: cat.enabled ? false : true }),
    });
    await loadMemory();
  };

  const handleAddMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newContent.trim()) return;
    setAdding(true);
    try {
      await fetch('/api/memory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: newContent,
          category: newCategory,
          customerId: newCustomerId || null,
        }),
      });
      setNewContent('');
      await loadMemory();
      onDataChanged();
    } finally {
      setAdding(false);
    }
  };

  const handleDeleteMemory = async (id: string) => {
    await fetch(`/api/memory/${encodeURIComponent(id)}`, { method: 'DELETE' });
    await loadMemory();
    onDataChanged();
  };

  const handleClearMemory = async () => {
    await fetch('/api/memory/clear', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ confirm: true }),
    });
    setClearConfirmOpen(false);
    await loadMemory();
    onDataChanged();
  };

  const handleRecallTest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recallQuery.trim()) return;
    const res = await fetch('/api/memory/recall-test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customerId: recallCustomerId || null,
        query: recallQuery,
      }),
    });
    const json = await res.json();
    setRecallResults(json.memories || []);
    setRecallStatus(json.hindsightStatus || 'local_fallback');
  };

  const usagePct = data?.usage.percentage ?? 0;
  const ringRadius = 56;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringDash = (usagePct / 100) * ringCirc;

  const formattedLastUpdated = data?.lastUpdated
    ? `${new Date(data.lastUpdated).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}, ${new Date(data.lastUpdated).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`
    : 'Never';

  return (
    <div className="space-y-6">
      {/* Header Row matching screenshot */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-600/10 text-blue-600 dark:bg-blue-500/20 dark:text-blue-300">
            <Brain className="h-5 w-5" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              AI Memory
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Manage what your AI remembers via Hindsight persistent banks
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setManageOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white/95 px-4 py-2 text-xs font-semibold text-slate-700 shadow-xs transition-colors hover:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
        >
          <Settings className="h-4 w-4 text-blue-600" />
          <span>Manage Memory</span>
        </button>
      </div>

      {/* Top 3 KPI Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-2xl border border-violet-100/90 bg-gradient-to-br from-[#f3f0ff] to-white p-5 shadow-xs dark:border-slate-800 dark:from-slate-800/90 dark:to-slate-900">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-500/15 text-violet-600 dark:text-violet-400">
              <MessageSquare className="h-6 w-6" />
            </div>
            <div>
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Total Memories
              </div>
              <div className="font-display text-2xl font-bold text-slate-900 tabular-nums dark:text-white">
                {data?.totalMemories ?? 0}
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-emerald-100/90 bg-gradient-to-br from-[#ebfbf5] to-white p-5 shadow-xs dark:border-slate-800 dark:from-slate-800/90 dark:to-slate-900">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
              <Database className="h-6 w-6" />
            </div>
            <div>
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Knowledge Sources
              </div>
              <div className="font-display text-2xl font-bold text-slate-900 tabular-nums dark:text-white">
                {data?.knowledgeSources ?? 0}
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-blue-100/90 bg-gradient-to-br from-[#eef5ff] to-white p-5 shadow-xs dark:border-slate-800 dark:from-slate-800/90 dark:to-slate-900">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-500/15 text-blue-600 dark:text-blue-400">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <div>
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Last Updated
              </div>
              <div className="font-display text-xl font-bold text-slate-900 tabular-nums dark:text-white">
                {formattedLastUpdated}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Split: Memory Categories + Memory Usage Ring */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="rounded-2xl border border-white/80 bg-white/95 p-5 shadow-sm xl:col-span-8 dark:border-slate-800 dark:bg-slate-900/90">
          <h2 className="mb-4 font-display text-lg font-bold text-slate-900 dark:text-white">
            Memory Categories
          </h2>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {(data?.categories || []).map((cat) => {
              const { Icon, color } = getCategoryMeta(cat.name);
              const isSelected = selectedCategory === cat.name;
              return (
                <div
                  key={cat.id}
                  className={`flex items-center justify-between gap-4 py-3.5 px-2 rounded-xl transition-colors ${
                    isSelected ? 'bg-cyan-50/70 dark:bg-cyan-950/30' : ''
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedCategory((prev) => (prev === cat.name ? '' : cat.name))}
                    className="flex min-w-0 flex-1 items-center gap-3.5 text-left"
                  >
                    <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${color}`}>
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 font-display text-sm font-bold text-slate-900 dark:text-white">
                        <span>{cat.name}</span>
                        <span className="text-xs font-medium text-slate-400 tabular-nums">
                          ({cat.count})
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {cat.description}
                      </div>
                    </div>
                  </button>

                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={Boolean(cat.enabled)}
                      aria-label={`Toggle ${cat.name}`}
                      onClick={() => void handleToggleCategory(cat)}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full transition-colors ${
                        cat.enabled ? 'bg-teal-500' : 'bg-slate-300 dark:bg-slate-700'
                      }`}
                    >
                      <span
                        className={`inline-block h-5 w-5 translate-y-0.5 rounded-full bg-white shadow-sm transition-transform ${
                          cat.enabled ? 'translate-x-5.5' : 'translate-x-0.5'
                        }`}
                      />
                    </button>
                    <ChevronRight className="h-4 w-4 text-slate-300" />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Memory Usage Radial Ring */}
        <div className="flex flex-col items-center justify-between rounded-2xl border border-white/80 bg-white/95 p-5 shadow-sm xl:col-span-4 dark:border-slate-800 dark:bg-slate-900/90">
          <div className="w-full">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Memory Usage
            </h2>
          </div>

          <div className="relative my-4 flex h-40 w-40 items-center justify-center">
            <svg viewBox="0 0 140 140" className="h-full w-full -rotate-90">
              <circle
                cx="70"
                cy="70"
                r={ringRadius}
                fill="transparent"
                stroke="currentColor"
                className="text-slate-100 dark:text-slate-800"
                strokeWidth="12"
              />
              <circle
                cx="70"
                cy="70"
                r={ringRadius}
                fill="transparent"
                stroke="url(#memRingGrad)"
                strokeWidth="12"
                strokeLinecap="round"
                strokeDasharray={`${ringDash} ${ringCirc}`}
              />
              <defs>
                <linearGradient id="memRingGrad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#06b6d4" />
                  <stop offset="100%" stopColor="#10b981" />
                </linearGradient>
              </defs>
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-display text-3xl font-extrabold text-slate-900 tabular-nums dark:text-white">
                {usagePct}%
              </span>
            </div>
          </div>

          <div className="w-full space-y-3 text-center">
            <div className="text-xs text-slate-600 tabular-nums dark:text-slate-300">
              Used:{' '}
              <span className="font-bold text-slate-900 dark:text-white">
                {((data?.usage.usedBytes ?? 0) / 1024).toFixed(1)} KB
              </span>{' '}
              / {Math.round((data?.usage.capacityBytes ?? 524288) / 1024)} KB index quota
            </div>

            <button
              type="button"
              onClick={() => setClearConfirmOpen(true)}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 py-2.5 text-xs font-semibold text-rose-600 transition-colors hover:border-rose-300 hover:bg-rose-50 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-rose-950/40"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Clear Memory</span>
            </button>
          </div>
        </div>
      </div>

      {/* Stored Memories Explorer & Live Recall Tester */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="rounded-2xl border border-white/80 bg-white/95 p-5 shadow-sm xl:col-span-8 dark:border-slate-800 dark:bg-slate-900/90">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Stored Hindsight Memories {selectedCategory ? `(${selectedCategory})` : ''}
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search memories..."
                  className="w-44 rounded-xl border border-slate-200 py-1.5 pl-8 pr-2.5 text-xs focus:border-cyan-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <select
                aria-label="Filter memories by customer"
                value={selectedCustomerId}
                onChange={(e) => setSelectedCustomerId(e.target.value)}
                className="rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="">All Banks</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="max-h-80 space-y-2.5 overflow-y-auto">
            {loading && !data ? (
              <div className="py-8 text-center text-xs text-slate-400">Loading memories...</div>
            ) : (data?.memories || []).length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">
                No memories found for this filter.
              </div>
            ) : (
              (data?.memories || []).map((m) => (
                <div
                  key={m.id}
                  className="flex items-start justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/80 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-800/50"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                      <span className="text-cyan-700 dark:text-cyan-400">{m.category}</span>
                      <span className="text-slate-400">•</span>
                      <span className="text-slate-600 dark:text-slate-300">
                        {m.customer_name || m.bank_id}
                      </span>
                      <span className="text-slate-400">•</span>
                      <span className="text-slate-400 tabular-nums">
                        {new Date(m.created_at).toLocaleDateString()}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-slate-800 dark:text-slate-100">{m.content}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDeleteMemory(m.id)}
                    title="Delete memory"
                    className="shrink-0 rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Live Hindsight Recall Tester */}
        <div className="rounded-2xl border border-white/80 bg-white/95 p-5 shadow-sm xl:col-span-4 dark:border-slate-800 dark:bg-slate-900/90">
          <div className="mb-3 flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-cyan-600" />
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Test Hindsight Recall
            </h2>
          </div>
          <form onSubmit={(e) => void handleRecallTest(e)} className="space-y-2.5 text-xs">
            <select
              aria-label="Customer memory bank to test"
              value={recallCustomerId}
              onChange={(e) => setRecallCustomerId(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 font-semibold dark:border-slate-700 dark:bg-slate-800"
            >
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  customer-{c.slug} ({c.name})
                </option>
              ))}
            </select>
            <input
              type="text"
              value={recallQuery}
              onChange={(e) => setRecallQuery(e.target.value)}
              placeholder="e.g. crashing after login"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
            />
            <button
              type="submit"
              className="flex w-full items-center justify-center gap-1.5 rounded-xl accent-gradient py-2 font-semibold text-white"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Run Recall Query</span>
            </button>
          </form>

          {recallResults && (
            <div className="mt-3 space-y-2 text-xs">
              <div className="text-[11px] font-semibold text-slate-500">
                Source: {recallStatus === 'connected' ? 'Hindsight Cloud + Local' : 'Persistent Store'} (
                {recallResults.length} matched)
              </div>
              {recallResults.length === 0 ? (
                <div className="rounded-xl bg-slate-50 p-3 text-slate-400 dark:bg-slate-800">
                  No matching memories found.
                </div>
              ) : (
                recallResults.map((r, i) => (
                  <div key={r.id || i} className="rounded-xl bg-blue-50/70 p-2.5 dark:bg-slate-800">
                    <span className="font-bold text-cyan-700">[{i + 1}]</span> {r.content}
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>

      {/* Manage Memory (Add Memory) Modal */}
      {manageOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl dark:bg-slate-900">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-display text-lg font-bold">Add Knowledge / Memory</h3>
              <button type="button" onClick={() => setManageOpen(false)} className="p-1 text-slate-400">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={(e) => void handleAddMemory(e)} className="space-y-3 text-sm">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Category
                </label>
                <select
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value="User Preferences">User Preferences</option>
                  <option value="Past Conversations">Past Conversations</option>
                  <option value="Support Resolutions">Support Resolutions</option>
                  <option value="Knowledge Base">Knowledge Base</option>
                  <option value="Company Policies">Company Policies</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Customer Scope (Optional)
                </label>
                <select
                  value={newCustomerId}
                  onChange={(e) => setNewCustomerId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value="">Global Workspace Memory</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.customer_code})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Memory / Policy Fact *
                </label>
                <textarea
                  required
                  rows={3}
                  value={newContent}
                  onChange={(e) => setNewContent(e.target.value)}
                  placeholder="Enter a support resolution, customer preference, or policy..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setManageOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={adding}
                  className="inline-flex items-center gap-1.5 rounded-xl accent-gradient px-4 py-2 text-xs font-semibold text-white"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{adding ? 'Saving...' : 'Save to Hindsight'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Clear Memory Confirmation Modal */}
      {clearConfirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl dark:bg-slate-900">
            <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Clear All AI Memories?
            </h3>
            <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
              This will permanently remove all stored memories from SQLite and clear linked Hindsight memory banks. This cannot be undone.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setClearConfirmOpen(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleClearMemory()}
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700"
              >
                Confirm Clear Memory
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

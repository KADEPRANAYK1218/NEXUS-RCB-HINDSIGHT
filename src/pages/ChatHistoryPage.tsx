import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  Bot,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileText,
  Info,
  Laptop,
  MessageSquare,
  Search,
  Settings,
  Shield,
  User,
  Volume2,
  Wifi,
} from 'lucide-react';
import type { Conversation } from '../types';

interface ChatHistoryPageProps {
  onOpenConversation: (conversationId: string, customerId: string) => void;
  onSelectCustomerDetail: (customerId: string) => void;
}

function getTopicIcon(topic: string, title: string) {
  const combined = `${topic} ${title}`.toLowerCase();
  if (combined.includes('vpn') || combined.includes('security')) {
    return { Icon: Shield, bg: 'bg-violet-100 text-violet-600 dark:bg-violet-900/50 dark:text-violet-300' };
  }
  if (combined.includes('wifi') || combined.includes('internet') || combined.includes('speed')) {
    return { Icon: Wifi, bg: 'bg-emerald-100 text-emerald-600 dark:bg-emerald-900/50 dark:text-emerald-300' };
  }
  if (combined.includes('password') || combined.includes('account') || combined.includes('access')) {
    return { Icon: User, bg: 'bg-indigo-100 text-indigo-600 dark:bg-indigo-900/50 dark:text-indigo-300' };
  }
  if (combined.includes('billing') || combined.includes('install') || combined.includes('invoice')) {
    return { Icon: FileText, bg: 'bg-blue-100 text-blue-600 dark:bg-blue-900/50 dark:text-blue-300' };
  }
  if (combined.includes('update')) {
    return { Icon: Settings, bg: 'bg-teal-100 text-teal-600 dark:bg-teal-900/50 dark:text-teal-300' };
  }
  return { Icon: Laptop, bg: 'bg-cyan-100 text-cyan-600 dark:bg-cyan-900/50 dark:text-cyan-300' };
}

function StatusBadge({ status }: { status: string }) {
  if (status === 'Resolved') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
        <CheckCircle2 className="h-3.5 w-3.5" />
        <span>Resolved</span>
      </span>
    );
  }
  if (status === 'In Progress' || status === 'Open') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700 dark:bg-blue-900/40 dark:text-blue-300">
        <Clock className="h-3.5 w-3.5" />
        <span>{status}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
      <Clock className="h-3.5 w-3.5" />
      <span>{status}</span>
    </span>
  );
}

function formatDateTime(iso: string) {
  const d = new Date(iso);
  return `${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} • ${d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;
}

export function ChatHistoryPage({
  onOpenConversation,
  onSelectCustomerDetail,
}: ChatHistoryPageProps) {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [range, setRange] = useState('all');
  const [statusFilter, setStatusFilter] = useState('All');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const pageSize = 6;

  const fetchConversations = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        search,
        range,
        status: statusFilter,
      });
      const res = await fetch(`/api/conversations?${qs.toString()}`);
      if (!res.ok) return;
      const json = (await res.json()) as { conversations: Conversation[] };
      const list = json.conversations || [];
      setConversations(list);
      setPage(1);
      setSelectedId((prev) =>
        prev && list.some((c) => c.id === prev) ? prev : list[0]?.id || null
      );
    } finally {
      setLoading(false);
    }
  }, [search, range, statusFilter]);

  useEffect(() => {
    void fetchConversations();
  }, [fetchConversations]);

  const totalPages = Math.max(1, Math.ceil(conversations.length / pageSize));
  const paginated = conversations.slice((page - 1) * pageSize, page * pageSize);
  const selected = conversations.find((c) => c.id === selectedId) || paginated[0] || null;

  const speakPreview = (text: string) => {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const clean = text.replace(/\[\d+\]/g, '').trim();
    const utter = new SpeechSynthesisUtterance(clean);
    window.speechSynthesis.speak(utter);
  };

  const handleStatusChange = async (convId: string, nextStatus: string) => {
    await fetch(`/api/conversations/${encodeURIComponent(convId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: nextStatus }),
    });
    void fetchConversations();
  };

  return (
    <div className="space-y-5">
      {/* Header Row matching CHAT_HISTORY_DASHBOARD_de6b9ed3.png */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-600/10 text-blue-600 dark:bg-blue-500/20 dark:text-blue-300">
            <Clock className="h-5 w-5" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Chat History
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              View and manage your past conversations
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search chats..."
              className="w-56 sm:w-64 rounded-xl border border-slate-200/80 bg-white/95 py-2 pl-9 pr-3 text-sm text-slate-800 placeholder-slate-400 shadow-2xs focus:border-cyan-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          <div className="flex items-center gap-1.5 rounded-xl border border-slate-200/80 bg-white/95 px-3 py-2 text-xs font-semibold text-slate-700 shadow-2xs dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
            <Calendar className="h-3.5 w-3.5 text-slate-500" />
            <select
              aria-label="Filter by date range"
              value={range}
              onChange={(e) => setRange(e.target.value)}
              className="bg-transparent focus:outline-none"
            >
              <option value="all" className="text-slate-900">All Time</option>
              <option value="today" className="text-slate-900">Today</option>
              <option value="7d" className="text-slate-900">Last 7 Days</option>
              <option value="30d" className="text-slate-900">Last 30 Days</option>
            </select>
          </div>

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-slate-200/80 bg-white/95 px-3 py-2 text-xs font-semibold text-slate-700 shadow-2xs focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <option value="All">All Statuses</option>
            <option value="Resolved">Resolved</option>
            <option value="In Progress">In Progress</option>
            <option value="Closed">Closed</option>
          </select>
        </div>
      </div>

      {/* Main Split Grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left Conversations List */}
        <div className="flex flex-col justify-between rounded-2xl border border-white/80 bg-white/95 p-3 shadow-sm lg:col-span-7 dark:border-slate-800 dark:bg-slate-900/90">
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {loading && conversations.length === 0 ? (
              <div className="space-y-3 p-3">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-16 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />
                ))}
              </div>
            ) : paginated.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-500">
                No conversations match your search or filters.
              </div>
            ) : (
              paginated.map((conv) => {
                const { Icon, bg } = getTopicIcon(conv.topic, conv.title);
                const isSelected = selected?.id === conv.id;
                const preview =
                  conv.last_assistant_message ||
                  conv.first_user_message ||
                  'Click to inspect conversation details...';
                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => setSelectedId(conv.id)}
                    className={`flex w-full items-center justify-between gap-3 rounded-xl px-3.5 py-3.5 text-left transition-colors ${
                      isSelected
                        ? 'bg-cyan-50/90 ring-1 ring-cyan-200 dark:bg-cyan-950/40 dark:ring-cyan-800'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-3.5">
                      <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${bg}`}>
                        <Icon className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="truncate font-display text-sm font-bold text-slate-900 dark:text-white">
                          {conv.title}
                        </div>
                        <div className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                          {preview.replace(/\[\d+\]/g, '')}
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-3">
                      <div className="hidden sm:block text-right text-xs text-slate-400 tabular-nums">
                        {formatDateTime(conv.updated_at)}
                      </div>
                      <StatusBadge status={conv.status} />
                      <ChevronRight className="h-4 w-4 text-slate-400" />
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Pagination Bar */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-2 pt-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="flex h-7 w-7 items-center justify-center rounded-full border border-slate-200 disabled:opacity-40 dark:border-slate-700"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              {Array.from({ length: totalPages }, (_, idx) => idx + 1).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPage(p)}
                  className={`flex h-7 w-7 items-center justify-center rounded-full font-semibold tabular-nums ${
                    p === page
                      ? 'bg-blue-600 text-white'
                      : 'border border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300'
                  }`}
                >
                  {p}
                </button>
              ))}
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="flex h-7 w-7 items-center justify-center rounded-full border border-slate-200 disabled:opacity-40 dark:border-slate-700"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="tabular-nums">
              Showing {conversations.length === 0 ? 0 : (page - 1) * pageSize + 1}–
              {Math.min(page * pageSize, conversations.length)} of {conversations.length} chats
            </div>
          </div>
        </div>

        {/* Right Chat Details Panel */}
        <div className="rounded-2xl border border-white/80 bg-white/95 p-5 shadow-sm lg:col-span-5 dark:border-slate-800 dark:bg-slate-900/90">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Chat Details
          </h2>

          {!selected ? (
            <div className="py-16 text-center text-sm text-slate-400">
              Select a conversation to view details and preview messages.
            </div>
          ) : (
            <div className="mt-4 space-y-5">
              {/* Selected Header Card */}
              <div className="flex items-center justify-between gap-3 rounded-2xl bg-cyan-50/80 p-3.5 dark:bg-cyan-950/30">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-teal-500/15 text-teal-600 dark:text-teal-300">
                    <MessageSquare className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate font-display text-sm font-bold text-slate-900 dark:text-white">
                      {selected.title}
                    </div>
                    <div className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
                      {formatDateTime(selected.updated_at)}
                    </div>
                  </div>
                </div>
                <StatusBadge status={selected.status} />
              </div>

              {/* Conversation Preview */}
              <div>
                <div className="mb-2.5 flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200">
                  <MessageSquare className="h-3.5 w-3.5 text-slate-500" />
                  <span>Conversation Preview</span>
                </div>

                <div className="space-y-3">
                  {selected.first_user_message && (
                    <div className="flex items-start gap-2.5">
                      <div
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white"
                        style={{ backgroundColor: selected.avatar_color || '#6366f1' }}
                      >
                        {(selected.customer_name || 'C').charAt(0)}
                      </div>
                      <div className="rounded-2xl bg-slate-100 px-3.5 py-2.5 text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                        {selected.first_user_message}
                      </div>
                    </div>
                  )}

                  {selected.last_assistant_message && (
                    <div className="flex items-start gap-2.5">
                      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-cyan-600 text-white">
                        <Bot className="h-4 w-4" />
                      </div>
                      <div className="flex-1 rounded-2xl bg-blue-50/90 px-3.5 py-2.5 text-xs leading-relaxed text-slate-700 dark:bg-blue-950/40 dark:text-slate-200">
                        {selected.last_assistant_message}
                      </div>
                    </div>
                  )}

                  {selected.last_assistant_message && (
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => speakPreview(selected.last_assistant_message || '')}
                        title="Listen to preview"
                        className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white text-blue-600 shadow-2xs hover:bg-blue-50 dark:border-slate-700 dark:bg-slate-800 dark:text-blue-400"
                      >
                        <Volume2 className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Quick Info */}
              <div className="border-t border-slate-100 pt-4 dark:border-slate-800">
                <div className="mb-3 flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200">
                  <Info className="h-3.5 w-3.5 text-blue-600" />
                  <span>Quick Info</span>
                </div>

                <div className="space-y-2.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Customer:</span>
                    <button
                      type="button"
                      onClick={() => onSelectCustomerDetail(selected.customer_id)}
                      className="font-semibold text-blue-600 hover:underline dark:text-blue-400"
                    >
                      {selected.customer_name} ({selected.customer_code})
                    </button>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Total Messages:</span>
                    <span className="font-semibold text-slate-900 tabular-nums dark:text-white">
                      {selected.total_messages || 0}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Memory Used:</span>
                    <span
                      className={`font-semibold ${
                        selected.memory_used ? 'text-emerald-600' : 'text-slate-500'
                      }`}
                    >
                      {selected.memory_used ? 'Yes' : 'No'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Ticket Status:</span>
                    <select
                      aria-label="Conversation ticket status"
                      value={selected.status}
                      onChange={(e) => void handleStatusChange(selected.id, e.target.value)}
                      className="rounded-lg bg-slate-100 px-2 py-1 text-xs font-semibold text-slate-800 focus:outline-none dark:bg-slate-800 dark:text-slate-100"
                    >
                      <option value="Open">Open</option>
                      <option value="In Progress">In Progress</option>
                      <option value="Resolved">Resolved</option>
                      <option value="Closed">Closed</option>
                    </select>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onOpenConversation(selected.id, selected.customer_id)}
                className="flex w-full items-center justify-center gap-2 rounded-xl accent-gradient py-3 text-sm font-semibold text-white shadow-md transition-opacity hover:opacity-95"
              >
                <span>View Full Conversation</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Brain,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Clock,
  Crown,
  Edit3,
  Home,
  Lightbulb,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  Plus,
  Sparkles,
  Star,
  Ticket,
  TrendingUp,
  User,
  X,
} from 'lucide-react';
import type {
  Conversation,
  Customer,
  CustomerActivity,
  MemoryItem,
  SupportTicket,
} from '../types';

interface CustomerDetailResponse {
  customer: Customer;
  stats: {
    totalTickets: number;
    resolvedTickets: number;
    openTickets: number;
    totalChats: number;
    resolvedChats: number;
    avgResponseSeconds: number;
    satisfactionRating: number;
    satisfactionPct: number;
  };
  topTopics: Array<{ name: string; count: number; percentage: number; color: string }>;
  activitySeries: Array<{ label: string; chats: number; tickets: number }>;
  recentActivity: CustomerActivity[];
  conversations: Array<Conversation & { message_count: number; last_message: string | null }>;
  tickets: SupportTicket[];
  memories: MemoryItem[];
  aiInsights: string[];
  suggestedActions: Array<{ id: string; label: string; prompt: string }>;
}

interface CustomerDetailPageProps {
  customerId: string;
  onBack: () => void;
  onMessageCustomer: (customerId: string, prompt?: string) => void;
  onOpenConversation: (conversationId: string, customerId: string) => void;
  onDataChanged: () => void;
}

export function CustomerDetailPage({
  customerId,
  onBack,
  onMessageCustomer,
  onOpenConversation,
  onDataChanged,
}: CustomerDetailPageProps) {
  const [data, setData] = useState<CustomerDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'overview' | 'conversations' | 'tickets' | 'insights'>(
    'overview'
  );
  const [range, setRange] = useState<'30d' | '7d'>('30d');
  const [editOpen, setEditOpen] = useState(false);
  const [newTicketOpen, setNewTicketOpen] = useState(false);
  const [contactNotice, setContactNotice] = useState<string | null>(null);

  // Edit form
  const [editForm, setEditForm] = useState({
    name: '',
    email: '',
    phone: '',
    location: '',
    plan: '',
    status: '',
  });

  // New Ticket form
  const [ticketTitle, setTicketTitle] = useState('');
  const [ticketTopic, setTicketTopic] = useState('Technical Issue');
  const [ticketPriority, setTicketPriority] = useState('Medium');

  // Add Memory note
  const [newMemoryNote, setNewMemoryNote] = useState('');

  const loadCustomer = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/customers/${encodeURIComponent(customerId)}?range=${encodeURIComponent(range)}`
      );
      if (!res.ok) return;
      const json = (await res.json()) as CustomerDetailResponse;
      setData(json);
      setEditForm({
        name: json.customer.name,
        email: json.customer.email,
        phone: json.customer.phone,
        location: json.customer.location,
        plan: json.customer.plan,
        status: json.customer.status,
      });
    } finally {
      setLoading(false);
    }
  }, [customerId, range]);

  useEffect(() => {
    void loadCustomer();
  }, [loadCustomer]);

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch(`/api/customers/${encodeURIComponent(customerId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(editForm),
    });
    if (res.ok) {
      setEditOpen(false);
      await loadCustomer();
      onDataChanged();
    }
  };

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticketTitle.trim()) return;
    const res = await fetch('/api/tickets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customerId,
        title: ticketTitle,
        topic: ticketTopic,
        priority: ticketPriority,
        status: 'Open',
      }),
    });
    if (res.ok) {
      setTicketTitle('');
      setNewTicketOpen(false);
      await loadCustomer();
      onDataChanged();
    }
  };

  const handleTicketStatusUpdate = async (ticketId: string, status: string) => {
    await fetch(`/api/tickets/${encodeURIComponent(ticketId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    await loadCustomer();
    onDataChanged();
  };

  const handleQuickContact = async (type: 'email' | 'call') => {
    if (!data) return;
    await fetch(`/api/customers/${encodeURIComponent(customerId)}/activity`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type,
        title: type === 'email' ? `Email logged to ${data.customer.email}` : `Call logged to ${data.customer.phone}`,
        detail: `Quick ${type} outreach initiated from customer profile.`,
      }),
    });
    setContactNotice(
      type === 'email'
        ? `Prepared email outreach to ${data.customer.email} and logged activity.`
        : `Logged call attempt to ${data.customer.phone}.`
    );
    setTimeout(() => setContactNotice(null), 3500);
    await loadCustomer();
  };

  const handleAddMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMemoryNote.trim()) return;
    await fetch('/api/memory', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customerId,
        category: 'User Preferences',
        content: newMemoryNote,
      }),
    });
    setNewMemoryNote('');
    await loadCustomer();
    onDataChanged();
  };

  if (loading && !data) {
    return <div className="h-96 animate-pulse rounded-2xl bg-white/70 dark:bg-slate-800/60" />;
  }

  if (!data) {
    return (
      <div className="rounded-2xl bg-white p-8 text-center">
        <p className="text-sm text-slate-600">Customer not found.</p>
        <button
          type="button"
          onClick={onBack}
          className="mt-3 rounded-xl accent-gradient px-4 py-2 text-xs font-semibold text-white"
        >
          Back to Customers
        </button>
      </div>
    );
  }

  const {
    customer,
    stats,
    topTopics,
    activitySeries,
    recentActivity,
    conversations,
    tickets,
    memories,
    aiInsights,
    suggestedActions,
  } = data;

  // Build SVG smooth line points for Activity Summary chart
  const maxY = Math.max(4, ...activitySeries.map((pt) => pt.chats + pt.tickets));
  const chartWidth = 420;
  const chartHeight = 110;
  const points = activitySeries.map((pt, i) => {
    const x = activitySeries.length <= 1 ? 0 : (i / (activitySeries.length - 1)) * chartWidth;
    const val = pt.chats + pt.tickets;
    const y = chartHeight - 16 - ((val / maxY) * (chartHeight - 30));
    return { x, y, val, label: pt.label };
  });
  const polylinePath = points.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
  const areaPath =
    points.length > 0
      ? `${polylinePath} L ${points[points.length - 1].x} ${chartHeight} L ${points[0].x} ${chartHeight} Z`
      : '';

  // Build SVG doughnut segments for Top Support Topics
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  let cumulativeOffset = 0;

  return (
    <div className="space-y-5">
      {/* Top Action Row matching CUSTOMER_WHEN_I_CLICK_O_EYE_ICON_9058b8b9.png */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 rounded-full border border-slate-200/90 bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Customers</span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onMessageCustomer(customer.id)}
            className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-white px-4 py-2 text-xs font-semibold text-blue-700 shadow-2xs transition-colors hover:bg-blue-50 dark:border-blue-800 dark:bg-slate-800 dark:text-cyan-300"
          >
            <MessageSquare className="h-3.5 w-3.5" />
            <span>Message Customer</span>
          </button>
        </div>
      </div>

      {/* Customer Profile Banner + 4 Stats */}
      <div className="rounded-2xl border border-white/80 bg-white/95 p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/90">
        <div className="flex flex-col justify-between gap-6 xl:flex-row xl:items-center">
          <div className="flex items-center gap-4">
            <div className="relative">
              <div
                className="flex h-20 w-20 items-center justify-center rounded-full text-2xl font-bold text-white shadow-inner"
                style={{ backgroundColor: customer.avatar_color || '#6366f1' }}
              >
                {customer.name
                  .split(' ')
                  .map((p) => p[0])
                  .slice(0, 2)
                  .join('')
                  .toUpperCase()}
              </div>
              <span
                className={`absolute bottom-1 right-1 h-4 w-4 rounded-full border-2 border-white ${
                  customer.status === 'Active'
                    ? 'bg-emerald-500'
                    : customer.status === 'Pending'
                    ? 'bg-blue-500'
                    : 'bg-slate-400'
                }`}
              />
            </div>

            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                  {customer.name}
                </h1>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                    customer.status === 'Active'
                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                      : customer.status === 'Pending'
                      ? 'bg-blue-50 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300'
                      : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {customer.status}
                </span>
              </div>

              <div className="mt-1.5 space-y-1 text-xs text-slate-600 dark:text-slate-300">
                <div className="flex items-center gap-2">
                  <Mail className="h-3.5 w-3.5 text-slate-400" />
                  <span>{customer.email}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Phone className="h-3.5 w-3.5 text-slate-400" />
                  <span className="tabular-nums">{customer.phone || 'Not provided'}</span>
                </div>
              </div>
            </div>
          </div>

          {/* 4 Customer Stat Tiles */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-blue-100 bg-blue-50/70 px-4 py-3 dark:border-slate-700 dark:bg-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-600 text-white">
                  <Ticket className="h-4 w-4" />
                </div>
                <div>
                  <div className="font-display text-lg font-bold text-slate-900 tabular-nums dark:text-white">
                    {stats.totalTickets}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">Total Tickets</div>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-emerald-100 bg-emerald-50/70 px-4 py-3 dark:border-slate-700 dark:bg-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-600 text-white">
                  <CheckCircle2 className="h-4 w-4" />
                </div>
                <div>
                  <div className="font-display text-lg font-bold text-slate-900 tabular-nums dark:text-white">
                    {stats.resolvedTickets}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">Resolved</div>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-sky-100 bg-sky-50/70 px-4 py-3 dark:border-slate-700 dark:bg-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-500 text-white">
                  <Clock className="h-4 w-4" />
                </div>
                <div>
                  <div className="font-display text-lg font-bold text-slate-900 tabular-nums dark:text-white">
                    {stats.openTickets}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">Open</div>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-amber-100 bg-amber-50/70 px-4 py-3 dark:border-slate-700 dark:bg-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-amber-500 text-white">
                  <Star className="h-4 w-4" />
                </div>
                <div>
                  <div className="font-display text-lg font-bold text-slate-900 tabular-nums dark:text-white">
                    {stats.satisfactionRating.toFixed(1)}/5
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">Satisfaction</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200/80 pb-1 dark:border-slate-800">
        {(
          [
            { id: 'overview', label: 'Overview', icon: Home },
            { id: 'conversations', label: `Conversation History (${conversations.length})`, icon: MessageSquare },
            { id: 'tickets', label: `Support Tickets (${tickets.length})`, icon: Ticket },
            { id: 'insights', label: `Insights (${memories.length})`, icon: Lightbulb },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 rounded-t-xl px-4 py-2.5 text-xs font-bold transition-colors ${
                active
                  ? 'border-b-2 border-teal-500 bg-white/90 text-slate-900 dark:bg-slate-800 dark:text-white'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <Icon className={`h-3.5 w-3.5 ${active ? 'text-teal-600' : ''}`} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {contactNotice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-700">
          {contactNotice}
        </div>
      )}

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          {/* Left + Middle (8 cols) */}
          <div className="space-y-5 xl:col-span-8">
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              {/* Customer Information Card */}
              <div className="rounded-2xl border border-white/80 bg-white/95 p-5 shadow-sm lg:col-span-5 dark:border-slate-800 dark:bg-slate-900/90">
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    Customer Information
                  </h2>
                  <button
                    type="button"
                    onClick={() => setEditOpen(true)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                  >
                    <Edit3 className="h-3 w-3" />
                    <span>Edit</span>
                  </button>
                </div>

                <dl className="space-y-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <dt className="flex items-center gap-2 text-slate-500">
                      <User className="h-3.5 w-3.5" /> Name
                    </dt>
                    <dd className="font-semibold text-slate-900 dark:text-white">{customer.name}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="flex items-center gap-2 text-slate-500">
                      <Mail className="h-3.5 w-3.5" /> Email
                    </dt>
                    <dd className="truncate font-semibold text-slate-900 dark:text-white">
                      {customer.email}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="flex items-center gap-2 text-slate-500">
                      <Phone className="h-3.5 w-3.5" /> Phone
                    </dt>
                    <dd className="font-semibold text-slate-900 tabular-nums dark:text-white">
                      {customer.phone}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="flex items-center gap-2 text-slate-500">
                      <Calendar className="h-3.5 w-3.5" /> Joined
                    </dt>
                    <dd className="font-semibold text-slate-900 tabular-nums dark:text-white">
                      {new Date(customer.joined_at).toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      })}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="flex items-center gap-2 text-slate-500">
                      <MapPin className="h-3.5 w-3.5" /> Location
                    </dt>
                    <dd className="font-semibold text-slate-900 dark:text-white">
                      {customer.location}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="flex items-center gap-2 text-slate-500">
                      <Crown className="h-3.5 w-3.5" /> Plan
                    </dt>
                    <dd>
                      <span className="inline-flex items-center gap-1 rounded-full bg-violet-100 px-2.5 py-0.5 text-[11px] font-bold text-violet-700 dark:bg-violet-900/50 dark:text-violet-300">
                        {customer.plan}
                      </span>
                    </dd>
                  </div>
                </dl>
              </div>

              {/* Activity Summary + Mini Chart */}
              <div className="rounded-2xl border border-white/80 bg-white/95 p-5 shadow-sm lg:col-span-7 dark:border-slate-800 dark:bg-slate-900/90">
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    Activity Summary
                  </h2>
                  <select
                    aria-label="Activity summary timeframe"
                    value={range}
                    onChange={(e) => setRange(e.target.value as '30d' | '7d')}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <option value="30d">Last 30 Days</option>
                    <option value="7d">Last 7 Days</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  <div className="rounded-xl bg-blue-50/80 p-2.5 dark:bg-slate-800">
                    <div className="font-display text-base font-bold text-slate-900 tabular-nums dark:text-white">
                      {stats.totalChats}
                    </div>
                    <div className="text-[11px] text-slate-500">Chats</div>
                  </div>
                  <div className="rounded-xl bg-emerald-50/80 p-2.5 dark:bg-slate-800">
                    <div className="font-display text-base font-bold text-slate-900 tabular-nums dark:text-white">
                      {stats.resolvedTickets}
                    </div>
                    <div className="text-[11px] text-slate-500">Resolved</div>
                  </div>
                  <div className="rounded-xl bg-violet-50/80 p-2.5 dark:bg-slate-800">
                    <div className="font-display text-base font-bold text-slate-900 tabular-nums dark:text-white">
                      {stats.avgResponseSeconds}s
                    </div>
                    <div className="text-[11px] text-slate-500">Avg Response</div>
                  </div>
                  <div className="rounded-xl bg-amber-50/80 p-2.5 dark:bg-slate-800">
                    <div className="font-display text-base font-bold text-slate-900 tabular-nums dark:text-white">
                      {stats.satisfactionPct}%
                    </div>
                    <div className="text-[11px] text-slate-500">Satisfaction</div>
                  </div>
                </div>

                <div className="mt-4">
                  <svg viewBox={`0 0 ${chartWidth} ${chartHeight}`} className="h-32 w-full overflow-visible">
                    <defs>
                      <linearGradient id="custAreaGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#2563eb" stopOpacity="0.24" />
                        <stop offset="100%" stopColor="#2563eb" stopOpacity="0.01" />
                      </linearGradient>
                    </defs>
                    {areaPath && <path d={areaPath} fill="url(#custAreaGrad)" />}
                    {polylinePath && (
                      <path
                        d={polylinePath}
                        fill="none"
                        stroke="#2563eb"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    )}
                    {points.map((pt, i) => (
                      <circle
                        key={i}
                        cx={pt.x}
                        cy={pt.y}
                        r="3.5"
                        fill="#ffffff"
                        stroke="#2563eb"
                        strokeWidth="2"
                      >
                        <title>{`${pt.label}: ${pt.val} interactions`}</title>
                      </circle>
                    ))}
                  </svg>
                  <div className="mt-1 flex justify-between text-[10px] text-slate-400 tabular-nums">
                    {activitySeries
                      .filter((_, idx) => idx % Math.max(1, Math.floor(activitySeries.length / 4)) === 0)
                      .map((pt, idx) => (
                        <span key={idx}>{pt.label}</span>
                      ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom Split: Recent Activity + Top Support Topics */}
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              <div className="rounded-2xl border border-white/80 bg-white/95 p-5 shadow-sm lg:col-span-6 dark:border-slate-800 dark:bg-slate-900/90">
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    Recent Activity
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('conversations')}
                    className="text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
                  >
                    View All →
                  </button>
                </div>

                <div className="space-y-3.5 border-l-2 border-slate-100 pl-4 dark:border-slate-800">
                  {recentActivity.length === 0 ? (
                    <div className="text-xs text-slate-400">No recent activities logged yet.</div>
                  ) : (
                    recentActivity.slice(0, 5).map((act) => (
                      <div key={act.id} className="relative">
                        <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-cyan-500 ring-2 ring-white dark:ring-slate-900" />
                        <div className="text-xs font-semibold text-slate-900 dark:text-white">
                          {act.title}
                        </div>
                        <div className="text-[11px] text-slate-400 tabular-nums">
                          {new Date(act.created_at).toLocaleDateString('en-US', {
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric',
                          })}{' '}
                          •{' '}
                          {new Date(act.created_at).toLocaleTimeString([], {
                            hour: 'numeric',
                            minute: '2-digit',
                          })}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Top Support Topics Doughnut */}
              <div className="rounded-2xl border border-white/80 bg-white/95 p-5 shadow-sm lg:col-span-6 dark:border-slate-800 dark:bg-slate-900/90">
                <h2 className="mb-4 font-display text-base font-bold text-slate-900 dark:text-white">
                  Top Support Topics
                </h2>
                <div className="flex items-center gap-5">
                  <div className="relative h-28 w-28 shrink-0">
                    <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
                      {topTopics.map((topic, idx) => {
                        const dash = (topic.percentage / 100) * circumference;
                        const offset = -cumulativeOffset;
                        cumulativeOffset += dash;
                        return (
                          <circle
                            key={idx}
                            cx="50"
                            cy="50"
                            r={radius}
                            fill="transparent"
                            stroke={topic.color}
                            strokeWidth="12"
                            strokeDasharray={`${dash} ${circumference}`}
                            strokeDashoffset={offset}
                          />
                        );
                      })}
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                      <span className="font-display text-lg font-bold text-slate-900 tabular-nums dark:text-white">
                        {topTopics[0]?.percentage || 0}%
                      </span>
                    </div>
                  </div>

                  <div className="flex-1 space-y-2.5 text-xs">
                    {topTopics.map((t) => (
                      <div key={t.name} className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: t.color }}
                          />
                          <span className="truncate font-medium text-slate-700 dark:text-slate-200">
                            {t.name}
                          </span>
                        </div>
                        <span className="font-display font-bold text-slate-900 tabular-nums dark:text-white">
                          {t.percentage}%
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column (4 cols): AI Insights, Suggested Actions, Contact Quick Actions */}
          <div className="space-y-5 xl:col-span-4">
            <div className="rounded-2xl border border-white/80 bg-white/95 p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/90">
              <div className="mb-3.5 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-amber-500" />
                  <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    AI Insights
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('insights')}
                  className="text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
                >
                  View Details →
                </button>
              </div>
              <div className="space-y-2.5 text-xs">
                {aiInsights.map((insight, idx) => (
                  <div
                    key={idx}
                    className="flex items-start gap-2.5 rounded-xl bg-blue-50/80 p-3 text-slate-700 dark:bg-blue-950/40 dark:text-slate-200"
                  >
                    {idx === 0 ? (
                      <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                    ) : (
                      <TrendingUp className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
                    )}
                    <span>{insight}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-white/80 bg-white/95 p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/90">
              <h2 className="mb-3 font-display text-base font-bold text-slate-900 dark:text-white">
                Suggested Actions
              </h2>
              <div className="space-y-2">
                {suggestedActions.map((act) => (
                  <button
                    key={act.id}
                    type="button"
                    onClick={() => onMessageCustomer(customer.id, act.prompt)}
                    className="flex w-full items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5 text-left text-xs font-semibold text-slate-700 transition-colors hover:border-cyan-300 hover:bg-cyan-50/50 dark:border-slate-800 dark:bg-slate-800/70 dark:text-slate-200"
                  >
                    <span>{act.label}</span>
                    <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-white/80 bg-white/95 p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/90">
              <h2 className="mb-3 font-display text-base font-bold text-slate-900 dark:text-white">
                Contact Quick Actions
              </h2>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => void handleQuickContact('email')}
                  className="flex items-center justify-center gap-1.5 rounded-xl bg-blue-50 py-2.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 dark:bg-blue-950/60 dark:text-blue-300"
                >
                  <Mail className="h-3.5 w-3.5" />
                  <span>Email</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleQuickContact('call')}
                  className="flex items-center justify-center gap-1.5 rounded-xl bg-sky-50 py-2.5 text-xs font-semibold text-sky-700 hover:bg-sky-100 dark:bg-sky-950/60 dark:text-sky-300"
                >
                  <Phone className="h-3.5 w-3.5" />
                  <span>Call</span>
                </button>
                <button
                  type="button"
                  onClick={() => onMessageCustomer(customer.id)}
                  className="flex items-center justify-center gap-1.5 rounded-xl bg-cyan-50 py-2.5 text-xs font-semibold text-cyan-700 hover:bg-cyan-100 dark:bg-cyan-950/60 dark:text-cyan-300"
                >
                  <MessageSquare className="h-3.5 w-3.5" />
                  <span>Start Chat</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: CONVERSATION HISTORY */}
      {activeTab === 'conversations' && (
        <div className="rounded-2xl border border-white/80 bg-white/95 p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/90">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              {customer.name}'s Conversation History
            </h2>
            <button
              type="button"
              onClick={() => onMessageCustomer(customer.id)}
              className="inline-flex items-center gap-1.5 rounded-xl accent-gradient px-3.5 py-2 text-xs font-semibold text-white"
            >
              <Plus className="h-3.5 w-3.5" /> New Conversation
            </button>
          </div>
          {conversations.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500">
              No conversations recorded for {customer.name} yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {conversations.map((cv) => (
                <div key={cv.id} className="flex flex-wrap items-center justify-between gap-3 py-3.5">
                  <div>
                    <div className="font-display text-sm font-bold text-slate-900 dark:text-white">
                      {cv.title}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500">
                      {cv.topic} • {cv.message_count} messages • Updated{' '}
                      {new Date(cv.updated_at).toLocaleDateString()}
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                      {cv.status}
                    </span>
                    <button
                      type="button"
                      onClick={() => onOpenConversation(cv.id, customer.id)}
                      className="rounded-xl border border-cyan-200 bg-cyan-50 px-3 py-1.5 text-xs font-semibold text-cyan-800 hover:bg-cyan-100"
                    >
                      Open Chat
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: SUPPORT TICKETS */}
      {activeTab === 'tickets' && (
        <div className="rounded-2xl border border-white/80 bg-white/95 p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/90">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Support Tickets
            </h2>
            <button
              type="button"
              onClick={() => setNewTicketOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl accent-gradient px-3.5 py-2 text-xs font-semibold text-white"
            >
              <Plus className="h-3.5 w-3.5" /> Create Ticket
            </button>
          </div>
          {tickets.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500">
              No support tickets created for {customer.name} yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {tickets.map((t) => (
                <div key={t.id} className="flex flex-wrap items-center justify-between gap-3 py-3.5">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-cyan-700">
                        {t.ticket_number}
                      </span>
                      <span className="font-display text-sm font-bold text-slate-900 dark:text-white">
                        {t.title}
                      </span>
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500">
                      {t.topic} • Priority: {t.priority} • Created{' '}
                      {new Date(t.created_at).toLocaleDateString()}
                    </div>
                  </div>

                  <select
                    aria-label={`Status for ticket ${t.ticket_number}`}
                    value={t.status}
                    onChange={(e) => void handleTicketStatusUpdate(t.id, e.target.value)}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <option value="Open">Open</option>
                    <option value="In Progress">In Progress</option>
                    <option value="Resolved">Resolved</option>
                    <option value="Closed">Closed</option>
                  </select>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: INSIGHTS & HINDSIGHT MEMORIES */}
      {activeTab === 'insights' && (
        <div className="rounded-2xl border border-white/80 bg-white/95 p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/90">
          <div className="mb-4 flex items-center gap-2">
            <Brain className="h-5 w-5 text-cyan-600" />
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Hindsight Memory Bank: customer-{customer.slug}
            </h2>
          </div>

          <form onSubmit={(e) => void handleAddMemory(e)} className="mb-5 flex gap-2">
            <input
              type="text"
              value={newMemoryNote}
              onChange={(e) => setNewMemoryNote(e.target.value)}
              placeholder={`Add persistent memory note for ${customer.name}...`}
              className="flex-1 rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-cyan-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
            />
            <button
              type="submit"
              className="rounded-xl accent-gradient px-4 py-2 text-xs font-semibold text-white"
            >
              Save Memory
            </button>
          </form>

          <div className="space-y-2.5">
            {memories.length === 0 ? (
              <div className="py-8 text-center text-sm text-slate-500">
                No customer-specific memories stored yet.
              </div>
            ) : (
              memories.map((m) => (
                <div
                  key={m.id}
                  className="rounded-xl border border-slate-100 bg-slate-50/80 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-800/60"
                >
                  <div className="flex items-center justify-between font-semibold text-cyan-700 dark:text-cyan-400">
                    <span>{m.category}</span>
                    <span className="text-slate-400 tabular-nums">
                      {new Date(m.created_at).toLocaleDateString()}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-slate-700 dark:text-slate-200">{m.content}</p>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Edit Customer Modal */}
      {editOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl dark:bg-slate-900">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-display text-lg font-bold">Edit Customer Profile</h3>
              <button type="button" onClick={() => setEditOpen(false)} className="p-1 text-slate-400">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={(e) => void handleSaveEdit(e)} className="space-y-3 text-sm">
              <input
                value={editForm.name}
                onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                placeholder="Name"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
              />
              <input
                value={editForm.email}
                onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                placeholder="Email"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
              />
              <input
                value={editForm.phone}
                onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                placeholder="Phone"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
              />
              <input
                value={editForm.location}
                onChange={(e) => setEditForm({ ...editForm, location: e.target.value })}
                placeholder="Location"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
              />
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={editForm.plan}
                  onChange={(e) => setEditForm({ ...editForm, plan: e.target.value })}
                  className="rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value="Standard">Standard</option>
                  <option value="Pro">Pro</option>
                  <option value="Premium">Premium</option>
                  <option value="Enterprise">Enterprise</option>
                </select>
                <select
                  value={editForm.status}
                  onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}
                  className="rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value="Active">Active</option>
                  <option value="Pending">Pending</option>
                  <option value="Inactive">Inactive</option>
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl accent-gradient px-4 py-2 text-xs font-semibold text-white"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* New Ticket Modal */}
      {newTicketOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl dark:bg-slate-900">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-display text-lg font-bold">New Support Ticket</h3>
              <button
                type="button"
                onClick={() => setNewTicketOpen(false)}
                className="p-1 text-slate-400"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={(e) => void handleCreateTicket(e)} className="space-y-3 text-sm">
              <input
                required
                value={ticketTitle}
                onChange={(e) => setTicketTitle(e.target.value)}
                placeholder="Ticket title..."
                className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
              />
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={ticketTopic}
                  onChange={(e) => setTicketTopic(e.target.value)}
                  className="rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value="Technical Issue">Technical Issue</option>
                  <option value="Account Access">Account Access</option>
                  <option value="Password Reset">Password Reset</option>
                  <option value="Billing Support">Billing Support</option>
                </select>
                <select
                  value={ticketPriority}
                  onChange={(e) => setTicketPriority(e.target.value)}
                  className="rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value="Low">Low</option>
                  <option value="Medium">Medium</option>
                  <option value="High">High</option>
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setNewTicketOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl accent-gradient px-4 py-2 text-xs font-semibold text-white"
                >
                  Create Ticket
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

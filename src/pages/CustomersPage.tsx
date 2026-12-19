import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  Lightbulb,
  MessageSquare,
  MoreHorizontal,
  Plus,
  Search,
  Star,
  Ticket,
  Trash2,
  TrendingUp,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import type { Customer } from '../types';

interface CustomersPageProps {
  onSelectCustomerDetail: (customerId: string) => void;
  onStartChatWithCustomer: (customerId: string) => void;
  onDataChanged: () => void;
}

function formatDateTime(iso: string) {
  const d = new Date(iso);
  return `${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} • ${d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;
}

export function CustomersPage({
  onSelectCustomerDetail,
  onStartChatWithCustomer,
  onDataChanged,
}: CustomersPageProps) {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [stats, setStats] = useState({
    totalCustomers: 0,
    activeCustomers: 0,
    totalTickets: 0,
    satisfactionRate: 96,
  });
  const [insights, setInsights] = useState({
    newCustomersThisMonth: 0,
    activeCustomers: 0,
    returningCustomersPct: 0,
  });
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [addModalOpen, setAddModalOpen] = useState(false);

  // Add Customer form state
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newLocation, setNewLocation] = useState('Hyderabad, India');
  const [newPlan, setNewPlan] = useState('Standard');
  const [newStatus, setNewStatus] = useState('Active');
  const [newDevice, setNewDevice] = useState('Windows 11 • Chrome');
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const loadCustomers = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ search });
      const res = await fetch(`/api/customers?${qs.toString()}`);
      if (!res.ok) return;
      const json = await res.json();
      setCustomers(json.customers || []);
      if (json.stats) setStats(json.stats);
      if (json.insights) setInsights(json.insights);
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    void loadCustomers();
  }, [loadCustomers]);

  const handleCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!newName.trim() || !newEmail.trim()) {
      setFormError('Name and email are required.');
      return;
    }
    setCreating(true);
    try {
      const res = await fetch('/api/customers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newName,
          email: newEmail,
          phone: newPhone,
          location: newLocation,
          plan: newPlan,
          status: newStatus,
          device_info: newDevice,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to add customer.');
      setAddModalOpen(false);
      setNewName('');
      setNewEmail('');
      setNewPhone('');
      await loadCustomers();
      onDataChanged();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to create customer.');
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteCustomer = async (id: string) => {
    setOpenMenuId(null);
    await fetch(`/api/customers/${encodeURIComponent(id)}`, { method: 'DELETE' });
    await loadCustomers();
    onDataChanged();
  };

  return (
    <div className="space-y-6">
      {/* Header Row matching screenshot */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-600/10 text-blue-600 dark:bg-blue-500/20 dark:text-blue-300">
            <Users className="h-5 w-5" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Customers
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Manage your customers and their support activity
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
              placeholder="Search customers..."
              className="w-56 sm:w-64 rounded-xl border border-slate-200/80 bg-white/95 py-2 pl-9 pr-3 text-sm text-slate-800 placeholder-slate-400 shadow-2xs focus:border-cyan-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>
          <button
            type="button"
            onClick={() => setAddModalOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl accent-gradient px-4 py-2 text-xs font-semibold text-white shadow-md transition-opacity hover:opacity-95 whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            <span>Add Customer</span>
          </button>
        </div>
      </div>

      {/* 4 Stat Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-blue-100/90 bg-gradient-to-br from-[#eef5ff] to-white p-5 shadow-xs dark:border-slate-800 dark:from-slate-800/90 dark:to-slate-900">
          <div className="flex items-center gap-4">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-500/15 text-blue-600 dark:text-blue-400">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Total Customers
              </div>
              <div className="font-display text-2xl font-bold text-slate-900 tabular-nums dark:text-white">
                {stats.totalCustomers}
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-emerald-100/90 bg-gradient-to-br from-[#ebfbf5] to-white p-5 shadow-xs dark:border-slate-800 dark:from-slate-800/90 dark:to-slate-900">
          <div className="flex items-center gap-4">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
              <UserCheck className="h-5 w-5" />
            </div>
            <div>
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Active Customers
              </div>
              <div className="font-display text-2xl font-bold text-slate-900 tabular-nums dark:text-white">
                {stats.activeCustomers}
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-violet-100/90 bg-gradient-to-br from-[#f3f0ff] to-white p-5 shadow-xs dark:border-slate-800 dark:from-slate-800/90 dark:to-slate-900">
          <div className="flex items-center gap-4">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-violet-500/15 text-violet-600 dark:text-violet-400">
              <Ticket className="h-5 w-5" />
            </div>
            <div>
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Support Tickets
              </div>
              <div className="font-display text-2xl font-bold text-slate-900 tabular-nums dark:text-white">
                {stats.totalTickets}
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-amber-100/90 bg-gradient-to-br from-[#fff8eb] to-white p-5 shadow-xs dark:border-slate-800 dark:from-slate-800/90 dark:to-slate-900">
          <div className="flex items-center gap-4">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-500 dark:text-amber-400">
              <Star className="h-5 w-5" />
            </div>
            <div>
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Satisfaction Rate
              </div>
              <div className="font-display text-2xl font-bold text-slate-900 tabular-nums dark:text-white">
                {stats.satisfactionRate}%
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Split: Recent Customers Table + Customer Insights */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="rounded-2xl border border-white/80 bg-white/95 p-5 shadow-sm xl:col-span-2 dark:border-slate-800 dark:bg-slate-900/90">
          <h2 className="mb-4 font-display text-lg font-bold text-slate-900 dark:text-white">
            Recent Customers
          </h2>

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
                {loading && customers.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-xs text-slate-400">
                      Loading customers...
                    </td>
                  </tr>
                ) : customers.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-xs text-slate-400">
                      No customers found. Click "Add Customer" to create one.
                    </td>
                  </tr>
                ) : (
                  customers.map((c) => (
                    <tr
                      key={c.id}
                      className="transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/50"
                    >
                      <td className="py-3.5 pr-3">
                        <div className="flex items-center gap-3">
                          <div
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
                            style={{ backgroundColor: c.avatar_color || '#6366f1' }}
                          >
                            {c.name.charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <button
                              type="button"
                              onClick={() => onSelectCustomerDetail(c.id)}
                              className="font-semibold text-slate-900 hover:text-cyan-600 dark:text-white dark:hover:text-cyan-400"
                            >
                              {c.name}
                            </button>
                            <div className="text-[11px] text-slate-400 tabular-nums">
                              {c.customer_code} • {c.plan}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 pr-3 text-xs text-slate-600 dark:text-slate-300">
                        {c.email}
                      </td>
                      <td className="py-3.5 pr-3">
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
                      <td className="py-3.5 pr-3 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                        {formatDateTime(c.last_activity_at)}
                      </td>
                      <td className="relative py-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onSelectCustomerDetail(c.id)}
                            title={`View ${c.name} details`}
                            aria-label={`View ${c.name} details`}
                            className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white text-blue-600 transition-colors hover:border-cyan-400 hover:bg-cyan-50 dark:border-slate-700 dark:bg-slate-800 dark:text-cyan-400"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setOpenMenuId((prev) => (prev === c.id ? null : c.id))
                            }
                            aria-label={`More actions for ${c.name}`}
                            className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                          >
                            <MoreHorizontal className="h-4 w-4" />
                          </button>
                        </div>

                        {openMenuId === c.id && (
                          <div className="absolute right-0 top-12 z-20 w-44 rounded-xl border border-slate-200 bg-white p-1.5 text-left text-xs shadow-xl dark:border-slate-700 dark:bg-slate-900">
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuId(null);
                                onSelectCustomerDetail(c.id);
                              }}
                              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              <span>View Details</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuId(null);
                                onStartChatWithCustomer(c.id);
                              }}
                              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                            >
                              <MessageSquare className="h-3.5 w-3.5" />
                              <span>Message Customer</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteCustomer(c.id)}
                              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 font-medium text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>Delete Customer</span>
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Customer Insights Card */}
        <div className="rounded-2xl border border-white/80 bg-white/95 p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/90">
          <div className="mb-4 flex items-center gap-2">
            <TrendingUp className="h-5 w-5 text-blue-600 dark:text-blue-400" />
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Customer Insights
            </h2>
          </div>

          <div className="space-y-3 text-sm">
            <div className="flex items-center justify-between py-2">
              <span className="text-slate-600 dark:text-slate-300">New Customers (This Month)</span>
              <span className="font-display font-bold text-emerald-600 tabular-nums dark:text-emerald-400">
                +{insights.newCustomersThisMonth}
              </span>
            </div>
            <div className="flex items-center justify-between border-t border-slate-100 py-3 dark:border-slate-800">
              <span className="text-slate-600 dark:text-slate-300">Active Customers</span>
              <span className="font-display font-bold text-slate-900 tabular-nums dark:text-white">
                {insights.activeCustomers}
              </span>
            </div>
            <div className="flex items-center justify-between border-t border-slate-100 py-3 dark:border-slate-800">
              <span className="text-slate-600 dark:text-slate-300">Returning Customers</span>
              <span className="font-display font-bold text-slate-900 tabular-nums dark:text-white">
                {insights.returningCustomersPct}%
              </span>
            </div>
          </div>

          <div className="mt-4 flex items-start gap-2.5 rounded-xl bg-blue-50/90 p-3.5 text-xs text-slate-700 dark:bg-blue-950/50 dark:text-slate-200">
            <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
            <span>
              Keep engaging with your customers for better support outcomes! Click any eye icon to inspect full customer profiles and AI insights.
            </span>
          </div>
        </div>
      </div>

      {/* Add Customer Modal */}
      {addModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Add New Customer
              </h3>
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleCreateCustomer(e)} className="space-y-3.5 text-sm">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Rohan Mehta"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-cyan-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Email Address *
                </label>
                <input
                  type="email"
                  required
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="rohan@example.com"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-cyan-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Phone Number
                  </label>
                  <input
                    type="text"
                    value={newPhone}
                    onChange={(e) => setNewPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-cyan-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Location
                  </label>
                  <input
                    type="text"
                    value={newLocation}
                    onChange={(e) => setNewLocation(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-cyan-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Plan
                  </label>
                  <select
                    value={newPlan}
                    onChange={(e) => setNewPlan(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value="Standard">Standard</option>
                    <option value="Pro">Pro</option>
                    <option value="Premium">Premium</option>
                    <option value="Enterprise">Enterprise</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Status
                  </label>
                  <select
                    value={newStatus}
                    onChange={(e) => setNewStatus(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value="Active">Active</option>
                    <option value="Pending">Pending</option>
                    <option value="Inactive">Inactive</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Device / Browser
                </label>
                <input
                  type="text"
                  value={newDevice}
                  onChange={(e) => setNewDevice(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-cyan-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              {formError && <p className="text-xs text-rose-600">{formError}</p>}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAddModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 dark:border-slate-700 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="inline-flex items-center gap-1.5 rounded-xl accent-gradient px-5 py-2 text-xs font-semibold text-white shadow-sm disabled:opacity-60"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>{creating ? 'Creating...' : 'Create Customer'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

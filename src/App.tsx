import React, { useCallback, useEffect, useState } from 'react';
import { SidebarShell } from './components/SidebarShell';
import { AiMemoryPage } from './pages/AiMemoryPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { ChatHistoryPage } from './pages/ChatHistoryPage';
import { CustomerDetailPage } from './pages/CustomerDetailPage';
import { CustomersPage } from './pages/CustomersPage';
import { DashboardPage } from './pages/DashboardPage';
import { NewChatPage } from './pages/NewChatPage';
import { SettingsPage } from './pages/SettingsPage';
import type {
  Customer,
  CustomerActivity,
  HealthStatus,
  NavPage,
  WorkspaceSettings,
} from './types';

const DEFAULT_SETTINGS: WorkspaceSettings = {
  language: 'English',
  timezone: '(GMT+05:30) India Standard Time',
  autoSaveChatHistory: true,
  showAiSuggestions: true,
  enableVoiceMode: true,
  enableVoiceOverReplies: true,
  notifyNewFeatures: true,
  theme: 'light',
  accentColor: 'cyan',
  chatAlerts: true,
  ticketAlerts: true,
  escalationAlerts: true,
  soundEffects: false,
};

function applyThemeToDocument(settings: WorkspaceSettings) {
  const root = document.documentElement;
  root.classList.remove('dark', 'theme-dark', 'theme-gradient', 'accent-cyan', 'accent-blue', 'accent-violet', 'accent-emerald');
  if (settings.theme === 'dark') {
    root.classList.add('dark', 'theme-dark');
  } else if (settings.theme === 'gradient') {
    root.classList.add('dark', 'theme-gradient');
  }
  root.classList.add(`accent-${settings.accentColor || 'cyan'}`);
}

export default function App() {
  const [activePage, setActivePage] = useState<NavPage>('new-chat');
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('__auto__');
  const [detailCustomerId, setDetailCustomerId] = useState<string>('');
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [initialChatPrompt, setInitialChatPrompt] = useState<string | null>(null);
  const [settings, setSettings] = useState<WorkspaceSettings>(DEFAULT_SETTINGS);
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [recentAlerts, setRecentAlerts] = useState<CustomerActivity[]>([]);

  const fetchHealth = useCallback(async () => {
    try {
      const res = await fetch('/api/health');
      if (res.ok) setHealth((await res.json()) as HealthStatus);
    } catch {
      // ignore
    }
  }, []);

  const fetchWorkspaceBootstrap = useCallback(async () => {
    try {
      const [custRes, setRes, dashRes] = await Promise.all([
        fetch('/api/customers'),
        fetch('/api/settings'),
        fetch('/api/dashboard'),
      ]);
      if (custRes.ok) {
        const custJson = (await custRes.json()) as { customers: Customer[] };
        const list = custJson.customers || [];
        setCustomers(list);
        setSelectedCustomerId((prev) => {
          if (!prev || prev === '__auto__') return '__auto__';
          return list.some((c) => c.id === prev) ? prev : '__auto__';
        });
      }
      if (setRes.ok) {
        const setJson = (await setRes.json()) as { settings: WorkspaceSettings };
        if (setJson.settings) {
          setSettings(setJson.settings);
          applyThemeToDocument(setJson.settings);
        }
      }
      if (dashRes.ok) {
        const dashJson = (await dashRes.json()) as { recentActivity: CustomerActivity[] };
        setRecentAlerts(dashJson.recentActivity || []);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void fetchHealth();
    void fetchWorkspaceBootstrap();
  }, [fetchHealth, fetchWorkspaceBootstrap]);

  const handleUpdateSettings = async (next: WorkspaceSettings) => {
    setSettings(next);
    applyThemeToDocument(next);
    await fetch('/api/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(next),
    });
  };

  const handleResetSettings = async () => {
    const res = await fetch('/api/settings/reset', { method: 'POST' });
    if (res.ok) {
      const json = (await res.json()) as { settings: WorkspaceSettings };
      setSettings(json.settings);
      applyThemeToDocument(json.settings);
    }
  };

  const handleOpenCustomerDetail = (customerId: string) => {
    setDetailCustomerId(customerId);
    setActivePage('customer-detail');
  };

  const handleStartChatWithCustomer = (customerId: string, prompt?: string) => {
    setSelectedCustomerId(customerId);
    setActiveConversationId(null);
    setInitialChatPrompt(prompt || null);
    setActivePage('new-chat');
  };

  const handleOpenConversation = (conversationId: string, customerId: string) => {
    setSelectedCustomerId(customerId);
    setActiveConversationId(conversationId);
    setInitialChatPrompt(null);
    setActivePage('new-chat');
  };

  return (
    <SidebarShell
      activePage={activePage}
      onNavigate={(page) => {
        if (page === 'new-chat' && (activePage !== 'new-chat' || activeConversationId !== null)) {
          setInitialChatPrompt(null);
          setActiveConversationId(null);
          setSelectedCustomerId('__auto__');
        }
        setActivePage(page);
      }}
      health={health}
      recentAlerts={recentAlerts}
      operatorInitial="P"
    >
      {activePage === 'dashboard' && (
        <DashboardPage
          onNavigate={setActivePage}
          onSelectCustomerDetail={handleOpenCustomerDetail}
          onStartChatWithCustomer={handleStartChatWithCustomer}
        />
      )}

      {activePage === 'new-chat' && (
        <NewChatPage
          customers={customers}
          selectedCustomerId={selectedCustomerId}
          onSelectCustomerId={setSelectedCustomerId}
          activeConversationId={activeConversationId}
          onConversationChange={setActiveConversationId}
          settings={settings}
          onNavigate={setActivePage}
          onDataChanged={() => void fetchWorkspaceBootstrap()}
          initialPrompt={initialChatPrompt}
          onConsumeInitialPrompt={() => setInitialChatPrompt(null)}
        />
      )}

      {activePage === 'chat-history' && (
        <ChatHistoryPage
          onOpenConversation={handleOpenConversation}
          onSelectCustomerDetail={handleOpenCustomerDetail}
        />
      )}

      {activePage === 'customers' && (
        <CustomersPage
          onSelectCustomerDetail={handleOpenCustomerDetail}
          onStartChatWithCustomer={handleStartChatWithCustomer}
          onDataChanged={() => void fetchWorkspaceBootstrap()}
        />
      )}

      {activePage === 'customer-detail' && detailCustomerId && (
        <CustomerDetailPage
          customerId={detailCustomerId}
          onBack={() => setActivePage('customers')}
          onMessageCustomer={handleStartChatWithCustomer}
          onOpenConversation={handleOpenConversation}
          onDataChanged={() => void fetchWorkspaceBootstrap()}
        />
      )}

      {activePage === 'ai-memory' && (
        <AiMemoryPage
          customers={customers}
          onDataChanged={() => void fetchWorkspaceBootstrap()}
        />
      )}

      {activePage === 'analytics' && <AnalyticsPage onNavigate={setActivePage} />}

      {activePage === 'settings' && (
        <SettingsPage
          settings={settings}
          onUpdateSettings={handleUpdateSettings}
          onResetSettings={handleResetSettings}
          health={health}
          onRefreshHealth={fetchHealth}
        />
      )}
    </SidebarShell>
  );
}

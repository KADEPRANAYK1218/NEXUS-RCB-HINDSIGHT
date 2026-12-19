import Database from 'better-sqlite3';
import crypto from 'node:crypto';
import path from 'node:path';

const DB_PATH = path.resolve(process.cwd(), 'supportmemory.db');

export const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function slugify(name: string): string {
  return (
    name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'demo'
  );
}

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS customers (
      id TEXT PRIMARY KEY,
      customer_code TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Active',
      location TEXT NOT NULL DEFAULT 'Remote',
      plan TEXT NOT NULL DEFAULT 'Standard',
      device_info TEXT NOT NULL DEFAULT 'Web Browser',
      joined_at TEXT NOT NULL,
      last_activity_at TEXT NOT NULL,
      satisfaction_rating REAL NOT NULL DEFAULT 4.8,
      avatar_color TEXT NOT NULL DEFAULT '#6366f1',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS conversations (
      id TEXT PRIMARY KEY,
      customer_id TEXT NOT NULL,
      title TEXT NOT NULL,
      topic TEXT NOT NULL DEFAULT 'Technical Issue',
      status TEXT NOT NULL DEFAULT 'In Progress',
      memory_used INTEGER NOT NULL DEFAULT 1,
      avg_response_ms INTEGER NOT NULL DEFAULT 1400,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      conversation_id TEXT NOT NULL,
      role TEXT NOT NULL,
      content TEXT NOT NULL,
      memories_json TEXT NOT NULL DEFAULT '[]',
      attachments_json TEXT NOT NULL DEFAULT '[]',
      response_time_ms INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS tickets (
      id TEXT PRIMARY KEY,
      ticket_number TEXT NOT NULL,
      customer_id TEXT NOT NULL,
      conversation_id TEXT,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      topic TEXT NOT NULL DEFAULT 'Technical Issue',
      priority TEXT NOT NULL DEFAULT 'Medium',
      status TEXT NOT NULL DEFAULT 'Open',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      resolved_at TEXT,
      FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS memories (
      id TEXT PRIMARY KEY,
      customer_id TEXT,
      bank_id TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'Past Conversations',
      content TEXT NOT NULL,
      source TEXT NOT NULL DEFAULT 'chat',
      hindsight_synced INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS memory_categories (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL,
      enabled INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS customer_activities (
      id TEXT PRIMARY KEY,
      customer_id TEXT NOT NULL,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      detail TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS security_profile (
      id TEXT PRIMARY KEY,
      operator_name TEXT NOT NULL,
      operator_email TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      password_salt TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      device TEXT NOT NULL,
      location TEXT NOT NULL,
      last_active_at TEXT NOT NULL,
      is_current INTEGER NOT NULL DEFAULT 0
    );
  `);

  seedInitialData();
}

export const DEFAULT_SETTINGS = {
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

function seedInitialData(): void {
  const catCount = (db.prepare('SELECT COUNT(*) as c FROM memory_categories').get() as { c: number }).c;
  const nowIso = new Date().toISOString();

  if (catCount === 0) {
    const insertCat = db.prepare(
      'INSERT INTO memory_categories (id, name, description, enabled, updated_at) VALUES (?, ?, ?, ?, ?)'
    );
    const categories = [
      ['user_preferences', 'User Preferences', 'Remember your preferences and style', 1],
      ['past_conversations', 'Past Conversations', 'Keep context from previous chats', 1],
      ['support_resolutions', 'Support Resolutions', 'Learn from resolved tickets', 1],
      ['knowledge_base', 'Knowledge Base', 'Use your uploaded resources', 1],
      ['company_policies', 'Company Policies', 'Remember important policies', 1],
    ] as const;
    for (const [id, name, description, enabled] of categories) {
      insertCat.run(id, name, description, enabled, nowIso);
    }
  }

  const settingCount = (db.prepare('SELECT COUNT(*) as c FROM settings').get() as { c: number }).c;
  if (settingCount === 0) {
    db.prepare('INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)').run(
      'workspace',
      JSON.stringify(DEFAULT_SETTINGS),
      nowIso
    );
  }

  const secCount = (db.prepare('SELECT COUNT(*) as c FROM security_profile').get() as { c: number }).c;
  if (secCount === 0) {
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = crypto.scryptSync('supportmemory-admin', salt, 64).toString('hex');
    db.prepare(
      'INSERT INTO security_profile (id, operator_name, operator_email, password_hash, password_salt, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).run('default-operator', 'Pranay Kumar', 'care@supportmemory.io', hash, salt, nowIso);
  }

  const sessCount = (db.prepare('SELECT COUNT(*) as c FROM sessions').get() as { c: number }).c;
  if (sessCount === 0) {
    const insertSess = db.prepare(
      'INSERT INTO sessions (id, device, location, last_active_at, is_current) VALUES (?, ?, ?, ?, ?)'
    );
    insertSess.run('sess-current', 'Chrome on Windows 11', 'Hyderabad, India', nowIso, 1);
    insertSess.run(
      'sess-mobile',
      'Safari on iOS',
      'Hyderabad, India',
      new Date(Date.now() - 1000 * 60 * 60 * 6).toISOString(),
      0
    );
  }

  const custCount = (db.prepare('SELECT COUNT(*) as c FROM customers').get() as { c: number }).c;
  if (custCount > 0) return;

  const daysAgo = (d: number, hoursOffset = 0) =>
    new Date(Date.now() - d * 86400000 - hoursOffset * 3600000).toISOString();

  const customers = [
    {
      id: 'cust-1234',
      customer_code: '#1234',
      slug: 'suresh-reddy',
      name: 'Suresh Reddy',
      email: 'suresh@example.com',
      phone: '+91 98765 43210',
      status: 'Active',
      location: 'Hyderabad, India',
      plan: 'Premium',
      device_info: 'Windows 11 • Chrome',
      joined_at: daysAgo(18),
      last_activity_at: daysAgo(0, 1),
      satisfaction_rating: 4.8,
      avatar_color: '#6366f1',
    },
    {
      id: 'cust-1235',
      customer_code: '#1235',
      slug: 'priya-sharma',
      name: 'Priya Sharma',
      email: 'priya@example.com',
      phone: '+91 98112 34098',
      status: 'Active',
      location: 'Bengaluru, India',
      plan: 'Enterprise',
      device_info: 'macOS Sonoma • Safari',
      joined_at: daysAgo(26),
      last_activity_at: daysAgo(0, 3),
      satisfaction_rating: 4.9,
      avatar_color: '#0ea5e9',
    },
    {
      id: 'cust-1236',
      customer_code: '#1236',
      slug: 'arjun-kumar',
      name: 'Arjun Kumar',
      email: 'arjun@example.com',
      phone: '+91 99450 21876',
      status: 'Pending',
      location: 'Chennai, India',
      plan: 'Pro',
      device_info: 'Ubuntu 24.04 • Firefox',
      joined_at: daysAgo(12),
      last_activity_at: daysAgo(1, 2),
      satisfaction_rating: 4.5,
      avatar_color: '#3b82f6',
    },
    {
      id: 'cust-1237',
      customer_code: '#1237',
      slug: 'meera-nair',
      name: 'Meera Nair',
      email: 'meera.nair@example.com',
      phone: '+91 97400 88214',
      status: 'Active',
      location: 'Kochi, India',
      plan: 'Premium',
      device_info: 'Windows 11 • Edge',
      joined_at: daysAgo(35),
      last_activity_at: daysAgo(2, 4),
      satisfaction_rating: 5.0,
      avatar_color: '#10b981',
    },
    {
      id: 'cust-1238',
      customer_code: '#1238',
      slug: 'vikram-patel',
      name: 'Vikram Patel',
      email: 'vikram.patel@example.com',
      phone: '+91 98250 77123',
      status: 'Active',
      location: 'Ahmedabad, India',
      plan: 'Standard',
      device_info: 'iPadOS 18 • Safari',
      joined_at: daysAgo(40),
      last_activity_at: daysAgo(3, 1),
      satisfaction_rating: 4.6,
      avatar_color: '#8b5cf6',
    },
    {
      id: 'cust-1239',
      customer_code: '#1239',
      slug: 'ananya-iyer',
      name: 'Ananya Iyer',
      email: 'ananya.iyer@example.com',
      phone: '+91 98401 66540',
      status: 'Inactive',
      location: 'Pune, India',
      plan: 'Pro',
      device_info: 'macOS Sequoia • Chrome',
      joined_at: daysAgo(52),
      last_activity_at: daysAgo(6, 5),
      satisfaction_rating: 4.7,
      avatar_color: '#f59e0b',
    },
  ];

  const insertCustomer = db.prepare(`
    INSERT INTO customers (
      id, customer_code, slug, name, email, phone, status, location, plan,
      device_info, joined_at, last_activity_at, satisfaction_rating, avatar_color, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const c of customers) {
    insertCustomer.run(
      c.id,
      c.customer_code,
      c.slug,
      c.name,
      c.email,
      c.phone,
      c.status,
      c.location,
      c.plan,
      c.device_info,
      c.joined_at,
      c.last_activity_at,
      c.satisfaction_rating,
      c.avatar_color,
      c.joined_at
    );
  }

  const conversations = [
    {
      id: 'conv-101',
      customer_id: 'cust-1234',
      title: 'Laptop Keeps Crashing',
      topic: 'Technical Issue',
      status: 'Resolved',
      memory_used: 1,
      avg_response_ms: 1350,
      created_at: daysAgo(0, 2),
      updated_at: daysAgo(0, 1),
    },
    {
      id: 'conv-102',
      customer_id: 'cust-1234',
      title: 'VPN Connection Issue',
      topic: 'Account Access',
      status: 'In Progress',
      memory_used: 1,
      avg_response_ms: 1620,
      created_at: daysAgo(1, 5),
      updated_at: daysAgo(1, 4),
    },
    {
      id: 'conv-103',
      customer_id: 'cust-1235',
      title: 'Software Installation Error',
      topic: 'Technical Issue',
      status: 'Closed',
      memory_used: 1,
      avg_response_ms: 1180,
      created_at: daysAgo(2, 3),
      updated_at: daysAgo(2, 2),
    },
    {
      id: 'conv-104',
      customer_id: 'cust-1236',
      title: 'Slow Internet Speed',
      topic: 'Technical Issue',
      status: 'Resolved',
      memory_used: 0,
      avg_response_ms: 1490,
      created_at: daysAgo(3, 6),
      updated_at: daysAgo(3, 5),
    },
    {
      id: 'conv-105',
      customer_id: 'cust-1237',
      title: 'Account Access Problem',
      topic: 'Password Reset',
      status: 'Closed',
      memory_used: 1,
      avg_response_ms: 980,
      created_at: daysAgo(4, 2),
      updated_at: daysAgo(4, 1),
    },
    {
      id: 'conv-106',
      customer_id: 'cust-1238',
      title: 'Invoice GST Billing Update',
      topic: 'Billing Support',
      status: 'Resolved',
      memory_used: 1,
      avg_response_ms: 1210,
      created_at: daysAgo(5, 4),
      updated_at: daysAgo(5, 3),
    },
    {
      id: 'conv-107',
      customer_id: 'cust-1235',
      title: 'SSO SAML Certificate Renewal',
      topic: 'Account Access',
      status: 'Resolved',
      memory_used: 1,
      avg_response_ms: 1540,
      created_at: daysAgo(7, 2),
      updated_at: daysAgo(7, 1),
    },
    {
      id: 'conv-108',
      customer_id: 'cust-1239',
      title: 'Seat Upgrade Billing Query',
      topic: 'Billing Support',
      status: 'Resolved',
      memory_used: 0,
      avg_response_ms: 1120,
      created_at: daysAgo(10, 3),
      updated_at: daysAgo(10, 2),
    },
  ];

  const insertConv = db.prepare(`
    INSERT INTO conversations (id, customer_id, title, topic, status, memory_used, avg_response_ms, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const cv of conversations) {
    insertConv.run(
      cv.id,
      cv.customer_id,
      cv.title,
      cv.topic,
      cv.status,
      cv.memory_used,
      cv.avg_response_ms,
      cv.created_at,
      cv.updated_at
    );
  }

  const messages = [
    {
      id: 'msg-101-1',
      conversation_id: 'conv-101',
      role: 'user',
      content: 'My laptop keeps crashing after login. Can you help?',
      memories_json: '[]',
      attachments_json: '[]',
      response_time_ms: 0,
      created_at: daysAgo(0, 2),
    },
    {
      id: 'msg-101-2',
      conversation_id: 'conv-101',
      role: 'assistant',
      content:
        'I remember you previously experienced a similar issue on Windows 11 Chrome [1], and clearing your browser cache resolved it [2]. Let me guide you with the same steps:\n1. Clear your browser cache and cookies.\n2. Restart your laptop.\n3. Check for the latest updates.\n4. If the issue persists, let me know and I will review your system logs.',
      memories_json: JSON.stringify([
        { id: 'mem-1', content: 'Suresh Reddy uses Windows 11 with Chrome browser.', category: 'User Preferences' },
        { id: 'mem-2', content: 'Previous login crash was resolved by clearing browser cache and cookies.', category: 'Support Resolutions' },
      ]),
      attachments_json: '[]',
      response_time_ms: 1350,
      created_at: daysAgo(0, 1),
    },
    {
      id: 'msg-102-1',
      conversation_id: 'conv-102',
      role: 'user',
      content: 'My corporate VPN disconnects every 15 minutes when working from home.',
      memories_json: '[]',
      attachments_json: '[]',
      response_time_ms: 0,
      created_at: daysAgo(1, 5),
    },
    {
      id: 'msg-102-2',
      conversation_id: 'conv-102',
      role: 'assistant',
      content:
        "Let's check your VPN configuration and split-tunneling network settings [1]. Please verify whether UDP port 1194 is allowed on your home router and share your VPN client version.",
      memories_json: JSON.stringify([
        { id: 'mem-3', content: 'Customer works remotely from Hyderabad on Premium plan and uses WireGuard/OpenVPN.', category: 'Past Conversations' },
      ]),
      attachments_json: '[]',
      response_time_ms: 1620,
      created_at: daysAgo(1, 4),
    },
    {
      id: 'msg-103-1',
      conversation_id: 'conv-103',
      role: 'user',
      content: 'I am getting a permission denied error while installing the desktop sync agent on macOS.',
      memories_json: '[]',
      attachments_json: '[]',
      response_time_ms: 0,
      created_at: daysAgo(2, 3),
    },
    {
      id: 'msg-103-2',
      conversation_id: 'conv-103',
      role: 'assistant',
      content:
        'Please share the exact error message you are seeing under System Settings > Privacy & Security, and confirm if Full Disk Access is enabled for the installer.',
      memories_json: JSON.stringify([
        { id: 'mem-4', content: 'Priya Sharma uses macOS Sonoma on an Enterprise workspace.', category: 'User Preferences' },
      ]),
      attachments_json: '[]',
      response_time_ms: 1180,
      created_at: daysAgo(2, 2),
    },
    {
      id: 'msg-104-1',
      conversation_id: 'conv-104',
      role: 'user',
      content: 'Uploads to the dashboard are taking over a minute today.',
      memories_json: '[]',
      attachments_json: '[]',
      response_time_ms: 0,
      created_at: daysAgo(3, 6),
    },
    {
      id: 'msg-104-2',
      conversation_id: 'conv-104',
      role: 'assistant',
      content:
        'Try restarting your router and checking your connection speed on a wired or 5 GHz Wi-Fi band, then let me know if the upload latency drops.',
      memories_json: '[]',
      attachments_json: '[]',
      response_time_ms: 1490,
      created_at: daysAgo(3, 5),
    },
    {
      id: 'msg-105-1',
      conversation_id: 'conv-105',
      role: 'user',
      content: 'I got locked out of my account after resetting my authenticator app.',
      memories_json: '[]',
      attachments_json: '[]',
      response_time_ms: 0,
      created_at: daysAgo(4, 2),
    },
    {
      id: 'msg-105-2',
      conversation_id: 'conv-105',
      role: 'assistant',
      content:
        'I can help you reset your password and recover 2FA access [1]. Please confirm the last 4 digits of your recovery phone number so I can guide you through backup code verification.',
      memories_json: JSON.stringify([
        { id: 'mem-5', content: 'Meera Nair enabled hardware backup codes on her Premium account.', category: 'Support Resolutions' },
      ]),
      attachments_json: '[]',
      response_time_ms: 980,
      created_at: daysAgo(4, 1),
    },
    {
      id: 'msg-106-1',
      conversation_id: 'conv-106',
      role: 'user',
      content: 'Can you update our GSTIN number on this month’s invoice?',
      memories_json: '[]',
      attachments_json: '[]',
      response_time_ms: 0,
      created_at: daysAgo(5, 4),
    },
    {
      id: 'msg-106-2',
      conversation_id: 'conv-106',
      role: 'assistant',
      content:
        'I have noted your GSTIN update request [1]. Open Billing > Tax Details in your workspace settings, save the 15-digit GSTIN, and click Regenerate Invoice.',
      memories_json: JSON.stringify([
        { id: 'mem-6', content: 'Company Policy: Billing tax edits regenerate PDF invoices automatically within 5 minutes.', category: 'Company Policies' },
      ]),
      attachments_json: '[]',
      response_time_ms: 1210,
      created_at: daysAgo(5, 3),
    },
  ];

  const insertMsg = db.prepare(`
    INSERT INTO messages (id, conversation_id, role, content, memories_json, attachments_json, response_time_ms, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const m of messages) {
    insertMsg.run(
      m.id,
      m.conversation_id,
      m.role,
      m.content,
      m.memories_json,
      m.attachments_json,
      m.response_time_ms,
      m.created_at
    );
  }

  const tickets = [
    {
      id: 'tkt-1234',
      ticket_number: '#1234',
      customer_id: 'cust-1234',
      conversation_id: 'conv-101',
      title: 'Laptop crash after login on Chrome',
      description: 'Browser cache corruption caused login crash on Windows 11.',
      topic: 'Technical Issue',
      priority: 'High',
      status: 'Resolved',
      created_at: daysAgo(0, 3),
      updated_at: daysAgo(0, 1),
      resolved_at: daysAgo(0, 1),
    },
    {
      id: 'tkt-1233',
      ticket_number: '#1233',
      customer_id: 'cust-1234',
      conversation_id: 'conv-102',
      title: 'VPN disconnects every 15 minutes',
      description: 'Investigating split-tunneling and UDP timeout on home router.',
      topic: 'Account Access',
      priority: 'Medium',
      status: 'Open',
      created_at: daysAgo(1, 5),
      updated_at: daysAgo(1, 4),
      resolved_at: null,
    },
    {
      id: 'tkt-1210',
      ticket_number: '#1210',
      customer_id: 'cust-1234',
      conversation_id: null,
      title: 'Premium seat invoice download',
      description: 'Provided PDF tax receipt for Q4.',
      topic: 'Billing Support',
      priority: 'Low',
      status: 'Resolved',
      created_at: daysAgo(4, 3),
      updated_at: daysAgo(4, 1),
      resolved_at: daysAgo(4, 1),
    },
    {
      id: 'tkt-1208',
      ticket_number: '#1208',
      customer_id: 'cust-1234',
      conversation_id: null,
      title: 'VPN certificate renewal setup',
      description: 'Renewed TLS client profile for Hyderabad office.',
      topic: 'Account Access',
      priority: 'Medium',
      status: 'Resolved',
      created_at: daysAgo(8, 2),
      updated_at: daysAgo(8, 1),
      resolved_at: daysAgo(8, 1),
    },
    {
      id: 'tkt-1220',
      ticket_number: '#1220',
      customer_id: 'cust-1235',
      conversation_id: 'conv-103',
      title: 'macOS sync agent permission prompt',
      description: 'Guided user through Full Disk Access settings.',
      topic: 'Technical Issue',
      priority: 'Medium',
      status: 'Closed',
      created_at: daysAgo(2, 3),
      updated_at: daysAgo(2, 2),
      resolved_at: daysAgo(2, 2),
    },
    {
      id: 'tkt-1221',
      ticket_number: '#1221',
      customer_id: 'cust-1235',
      conversation_id: 'conv-107',
      title: 'SAML IdP metadata certificate rotation',
      description: 'Enterprise SSO certificate updated without downtime.',
      topic: 'Account Access',
      priority: 'High',
      status: 'Resolved',
      created_at: daysAgo(7, 2),
      updated_at: daysAgo(7, 1),
      resolved_at: daysAgo(7, 1),
    },
    {
      id: 'tkt-1222',
      ticket_number: '#1222',
      customer_id: 'cust-1236',
      conversation_id: 'conv-104',
      title: 'Slow dashboard file uploads',
      description: 'Switched to wired connection and verified MTU size.',
      topic: 'Technical Issue',
      priority: 'Medium',
      status: 'In Progress',
      created_at: daysAgo(3, 6),
      updated_at: daysAgo(1, 2),
      resolved_at: null,
    },
    {
      id: 'tkt-1223',
      ticket_number: '#1223',
      customer_id: 'cust-1237',
      conversation_id: 'conv-105',
      title: '2FA authenticator recovery',
      description: 'Verified backup recovery code and restored login.',
      topic: 'Password Reset',
      priority: 'High',
      status: 'Resolved',
      created_at: daysAgo(4, 2),
      updated_at: daysAgo(4, 1),
      resolved_at: daysAgo(4, 1),
    },
    {
      id: 'tkt-1224',
      ticket_number: '#1224',
      customer_id: 'cust-1238',
      conversation_id: 'conv-106',
      title: 'Update GSTIN on monthly billing',
      description: 'Regenerated invoice with updated GST tax number.',
      topic: 'Billing Support',
      priority: 'Low',
      status: 'Resolved',
      created_at: daysAgo(5, 4),
      updated_at: daysAgo(5, 3),
      resolved_at: daysAgo(5, 3),
    },
  ];

  const insertTicket = db.prepare(`
    INSERT INTO tickets (id, ticket_number, customer_id, conversation_id, title, description, topic, priority, status, created_at, updated_at, resolved_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const t of tickets) {
    insertTicket.run(
      t.id,
      t.ticket_number,
      t.customer_id,
      t.conversation_id,
      t.title,
      t.description,
      t.topic,
      t.priority,
      t.status,
      t.created_at,
      t.updated_at,
      t.resolved_at
    );
  }

  const memories = [
    {
      id: 'mem-1',
      customer_id: 'cust-1234',
      bank_id: 'customer-suresh-reddy',
      category: 'User Preferences',
      content: 'Suresh Reddy uses Windows 11 with Chrome browser and prefers concise step-by-step troubleshooting.',
      source: 'chat',
      created_at: daysAgo(2, 1),
    },
    {
      id: 'mem-2',
      customer_id: 'cust-1234',
      bank_id: 'customer-suresh-reddy',
      category: 'Support Resolutions',
      content: 'Previous laptop crash after login was resolved by clearing browser cache and cookies, then restarting.',
      source: 'ticket',
      created_at: daysAgo(2, 0),
    },
    {
      id: 'mem-3',
      customer_id: 'cust-1234',
      bank_id: 'customer-suresh-reddy',
      category: 'Past Conversations',
      content: 'Customer frequently asks about VPN configuration, UDP port 1194, and split-tunneling from Hyderabad.',
      source: 'chat',
      created_at: daysAgo(1, 4),
    },
    {
      id: 'mem-4',
      customer_id: 'cust-1235',
      bank_id: 'customer-priya-sharma',
      category: 'User Preferences',
      content: 'Priya Sharma is an Enterprise admin on macOS Sonoma (Safari) managing SAML SSO for 45 seats.',
      source: 'chat',
      created_at: daysAgo(7, 1),
    },
    {
      id: 'mem-5',
      customer_id: 'cust-1235',
      bank_id: 'customer-priya-sharma',
      category: 'Support Resolutions',
      content: 'macOS desktop sync agent requires Full Disk Access permission under System Settings > Privacy & Security.',
      source: 'ticket',
      created_at: daysAgo(2, 2),
    },
    {
      id: 'mem-6',
      customer_id: 'cust-1236',
      bank_id: 'customer-arjun-kumar',
      category: 'Past Conversations',
      content: 'Arjun Kumar runs Ubuntu 24.04 with Firefox and experienced upload latency over congested 2.4 GHz Wi-Fi.',
      source: 'chat',
      created_at: daysAgo(3, 5),
    },
    {
      id: 'mem-7',
      customer_id: 'cust-1237',
      bank_id: 'customer-meera-nair',
      category: 'Support Resolutions',
      content: 'Meera Nair recovered 2FA access using hardware backup codes after switching phones.',
      source: 'ticket',
      created_at: daysAgo(4, 1),
    },
    {
      id: 'mem-8',
      customer_id: 'cust-1238',
      bank_id: 'customer-vikram-patel',
      category: 'Company Policies',
      content: 'Billing GSTIN updates automatically regenerate PDF invoices within 5 minutes of saving Tax Details.',
      source: 'manual',
      created_at: daysAgo(5, 3),
    },
    {
      id: 'mem-9',
      customer_id: null,
      bank_id: 'global-knowledge-base',
      category: 'Knowledge Base',
      content: 'Standard VPN troubleshooting: verify UDP port 1194, test DNS leak protection, and renew client TLS certificate.',
      source: 'document',
      created_at: daysAgo(9, 0),
    },
    {
      id: 'mem-10',
      customer_id: null,
      bank_id: 'global-company-policies',
      category: 'Company Policies',
      content: 'Premium and Enterprise customers receive priority SLA response under 2 minutes and direct escalation support.',
      source: 'manual',
      created_at: daysAgo(12, 0),
    },
  ];

  const insertMem = db.prepare(`
    INSERT INTO memories (id, customer_id, bank_id, category, content, source, hindsight_synced, created_at)
    VALUES (?, ?, ?, ?, ?, ?, 0, ?)
  `);
  for (const mem of memories) {
    insertMem.run(
      mem.id,
      mem.customer_id,
      mem.bank_id,
      mem.category,
      mem.content,
      mem.source,
      mem.created_at
    );
  }

  const activities = [
    {
      id: 'act-1',
      customer_id: 'cust-1234',
      type: 'ticket',
      title: 'Support ticket #1234 resolved',
      detail: 'Cleared browser cache and verified clean login.',
      created_at: daysAgo(0, 1),
    },
    {
      id: 'act-2',
      customer_id: 'cust-1234',
      type: 'chat',
      title: 'New chat: VPN connection issue',
      detail: 'Checked split-tunneling and UDP port 1194 settings.',
      created_at: daysAgo(1, 4),
    },
    {
      id: 'act-3',
      customer_id: 'cust-1234',
      type: 'rating',
      title: 'Customer gave 5 stars',
      detail: 'Positive CSAT feedback on fast login crash resolution.',
      created_at: daysAgo(2, 2),
    },
    {
      id: 'act-4',
      customer_id: 'cust-1234',
      type: 'ticket',
      title: 'Support ticket #1210 updated',
      detail: 'Downloaded Q4 GST invoice PDF.',
      created_at: daysAgo(4, 1),
    },
    {
      id: 'act-5',
      customer_id: 'cust-1235',
      type: 'ticket',
      title: 'SAML SSO certificate rotated',
      detail: 'Verified Enterprise login for 45 team members.',
      created_at: daysAgo(7, 1),
    },
    {
      id: 'act-6',
      customer_id: 'cust-1236',
      type: 'chat',
      title: 'Reported slow dashboard uploads',
      detail: 'Ticket #1222 marked In Progress.',
      created_at: daysAgo(1, 2),
    },
    {
      id: 'act-7',
      customer_id: 'cust-1237',
      type: 'rating',
      title: 'Customer gave 5 stars',
      detail: '2FA recovery completed in under 2 minutes.',
      created_at: daysAgo(4, 1),
    },
  ];

  const insertAct = db.prepare(`
    INSERT INTO customer_activities (id, customer_id, type, title, detail, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  for (const act of activities) {
    insertAct.run(act.id, act.customer_id, act.type, act.title, act.detail, act.created_at);
  }
}

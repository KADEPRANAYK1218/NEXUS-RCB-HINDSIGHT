"""SQLite database initialization, migrations, and initial seed for SupportMemory."""
from __future__ import annotations

import hashlib
import json
import os
import re
import secrets
import sqlite3
from datetime import datetime, timedelta, timezone
from pathlib import Path

DB_PATH = Path(__file__).resolve().parent / "supportmemory.db"

DEFAULT_SETTINGS = {
    "language": "English",
    "timezone": "(GMT+05:30) India Standard Time",
    "autoSaveChatHistory": True,
    "showAiSuggestions": True,
    "enableVoiceMode": True,
    "enableVoiceOverReplies": True,
    "notifyNewFeatures": True,
    "theme": "light",
    "accentColor": "cyan",
    "chatAlerts": True,
    "ticketAlerts": True,
    "escalationAlerts": True,
    "soundEffects": False,
}


def slugify(name: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", name.strip().lower()).strip("-") or "demo"


def get_connection() -> sqlite3.Connection:
    conn = sqlite3.connect(str(DB_PATH), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode = WAL")
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def _iso_days_ago(days: int, hours: int = 0) -> str:
    dt = datetime.now(timezone.utc) - timedelta(days=days, hours=hours)
    return dt.isoformat()


def init_database() -> None:
    conn = get_connection()
    try:
        conn.executescript(
            """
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
            """
        )

        now_iso = datetime.now(timezone.utc).isoformat()

        if conn.execute("SELECT COUNT(*) FROM memory_categories").fetchone()[0] == 0:
            cats = [
                ("user_preferences", "User Preferences", "Remember your preferences and style", 1),
                ("past_conversations", "Past Conversations", "Keep context from previous chats", 1),
                ("support_resolutions", "Support Resolutions", "Learn from resolved tickets", 1),
                ("knowledge_base", "Knowledge Base", "Use your uploaded resources", 1),
                ("company_policies", "Company Policies", "Remember important policies", 1),
            ]
            for cid, name, desc, enabled in cats:
                conn.execute(
                    "INSERT INTO memory_categories (id, name, description, enabled, updated_at) VALUES (?, ?, ?, ?, ?)",
                    (cid, name, desc, enabled, now_iso),
                )

        if conn.execute("SELECT COUNT(*) FROM settings").fetchone()[0] == 0:
            conn.execute(
                "INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)",
                ("workspace", json.dumps(DEFAULT_SETTINGS), now_iso),
            )

        if conn.execute("SELECT COUNT(*) FROM security_profile").fetchone()[0] == 0:
            salt = secrets.token_hex(16)
            pw_hash = hashlib.scrypt(b"supportmemory-admin", salt=salt.encode(), n=16384, r=8, p=1).hex()
            conn.execute(
                "INSERT INTO security_profile (id, operator_name, operator_email, password_hash, password_salt, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
                ("default-operator", "Pranay Kumar", "care@supportmemory.io", pw_hash, salt, now_iso),
            )

        if conn.execute("SELECT COUNT(*) FROM sessions").fetchone()[0] == 0:
            conn.execute(
                "INSERT INTO sessions (id, device, location, last_active_at, is_current) VALUES (?, ?, ?, ?, ?)",
                ("sess-current", "Chrome on Windows 11", "Hyderabad, India", now_iso, 1),
            )
            conn.execute(
                "INSERT INTO sessions (id, device, location, last_active_at, is_current) VALUES (?, ?, ?, ?, ?)",
                ("sess-mobile", "Safari on iOS", "Hyderabad, India", _iso_days_ago(0, 6), 0),
            )

        if conn.execute("SELECT COUNT(*) FROM customers").fetchone()[0] == 0:
            customers = [
                ("cust-1234", "#1234", "suresh-reddy", "Suresh Reddy", "suresh@example.com", "+91 98765 43210", "Active", "Hyderabad, India", "Premium", "Windows 11 • Chrome", _iso_days_ago(18), _iso_days_ago(0, 1), 4.8, "#6366f1"),
                ("cust-1235", "#1235", "priya-sharma", "Priya Sharma", "priya@example.com", "+91 98112 34098", "Active", "Bengaluru, India", "Enterprise", "macOS Sonoma • Safari", _iso_days_ago(26), _iso_days_ago(0, 3), 4.9, "#0ea5e9"),
                ("cust-1236", "#1236", "arjun-kumar", "Arjun Kumar", "arjun@example.com", "+91 99450 21876", "Pending", "Chennai, India", "Pro", "Ubuntu 24.04 • Firefox", _iso_days_ago(12), _iso_days_ago(1, 2), 4.5, "#3b82f6"),
                ("cust-1237", "#1237", "meera-nair", "Meera Nair", "meera.nair@example.com", "+91 97400 88214", "Active", "Kochi, India", "Premium", "Windows 11 • Edge", _iso_days_ago(35), _iso_days_ago(2, 4), 5.0, "#10b981"),
                ("cust-1238", "#1238", "vikram-patel", "Vikram Patel", "vikram.patel@example.com", "+91 98250 77123", "Active", "Ahmedabad, India", "Standard", "iPadOS 18 • Safari", _iso_days_ago(40), _iso_days_ago(3, 1), 4.6, "#8b5cf6"),
                ("cust-1239", "#1239", "ananya-iyer", "Ananya Iyer", "ananya.iyer@example.com", "+91 98401 66540", "Inactive", "Pune, India", "Pro", "macOS Sequoia • Chrome", _iso_days_ago(52), _iso_days_ago(6, 5), 4.7, "#f59e0b"),
            ]
            for c in customers:
                conn.execute(
                    """INSERT INTO customers (
                        id, customer_code, slug, name, email, phone, status, location, plan,
                        device_info, joined_at, last_activity_at, satisfaction_rating, avatar_color, created_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                    (*c, c[10]),
                )

            convs = [
                ("conv-101", "cust-1234", "Laptop Keeps Crashing", "Technical Issue", "Resolved", 1, 1350, _iso_days_ago(0, 2), _iso_days_ago(0, 1)),
                ("conv-102", "cust-1234", "VPN Connection Issue", "Account Access", "In Progress", 1, 1620, _iso_days_ago(1, 5), _iso_days_ago(1, 4)),
                ("conv-103", "cust-1235", "Software Installation Error", "Technical Issue", "Closed", 1, 1180, _iso_days_ago(2, 3), _iso_days_ago(2, 2)),
                ("conv-104", "cust-1236", "Slow Internet Speed", "Technical Issue", "Resolved", 0, 1490, _iso_days_ago(3, 6), _iso_days_ago(3, 5)),
                ("conv-105", "cust-1237", "Account Access Problem", "Password Reset", "Closed", 1, 980, _iso_days_ago(4, 2), _iso_days_ago(4, 1)),
                ("conv-106", "cust-1238", "Invoice GST Billing Update", "Billing Support", "Resolved", 1, 1210, _iso_days_ago(5, 4), _iso_days_ago(5, 3)),
            ]
            conn.executemany(
                "INSERT INTO conversations (id, customer_id, title, topic, status, memory_used, avg_response_ms, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
                convs,
            )

            msgs = [
                ("msg-101-1", "conv-101", "user", "My laptop keeps crashing after login. Can you help?", "[]", "[]", 0, _iso_days_ago(0, 2)),
                ("msg-101-2", "conv-101", "assistant", "I remember you previously experienced a similar issue on Windows 11 Chrome [1], and clearing your browser cache resolved it [2]. Let me guide you with the same steps:\n1. Clear your browser cache and cookies.\n2. Restart your laptop.\n3. Check for the latest updates.\n4. If the issue persists, let me know and I will review your system logs.", json.dumps([{"id": "mem-1", "content": "Suresh Reddy uses Windows 11 with Chrome browser.", "category": "User Preferences"}, {"id": "mem-2", "content": "Previous login crash was resolved by clearing browser cache and cookies.", "category": "Support Resolutions"}]), "[]", 1350, _iso_days_ago(0, 1)),
                ("msg-102-1", "conv-102", "user", "My corporate VPN disconnects every 15 minutes when working from home.", "[]", "[]", 0, _iso_days_ago(1, 5)),
                ("msg-102-2", "conv-102", "assistant", "Let's check your VPN configuration and split-tunneling network settings [1]. Please verify whether UDP port 1194 is allowed on your home router.", json.dumps([{"id": "mem-3", "content": "Customer works remotely from Hyderabad on Premium plan and uses WireGuard/OpenVPN.", "category": "Past Conversations"}]), "[]", 1620, _iso_days_ago(1, 4)),
                ("msg-103-1", "conv-103", "user", "I am getting a permission denied error while installing the desktop sync agent on macOS.", "[]", "[]", 0, _iso_days_ago(2, 3)),
                ("msg-103-2", "conv-103", "assistant", "Please share the exact error message under System Settings > Privacy & Security, and confirm if Full Disk Access is enabled.", "[]", "[]", 1180, _iso_days_ago(2, 2)),
            ]
            conn.executemany(
                "INSERT INTO messages (id, conversation_id, role, content, memories_json, attachments_json, response_time_ms, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                msgs,
            )

            tickets = [
                ("tkt-1234", "#1234", "cust-1234", "conv-101", "Laptop crash after login on Chrome", "Browser cache corruption caused login crash on Windows 11.", "Technical Issue", "High", "Resolved", _iso_days_ago(0, 3), _iso_days_ago(0, 1), _iso_days_ago(0, 1)),
                ("tkt-1233", "#1233", "cust-1234", "conv-102", "VPN disconnects every 15 minutes", "Investigating split-tunneling and UDP timeout.", "Account Access", "Medium", "Open", _iso_days_ago(1, 5), _iso_days_ago(1, 4), None),
                ("tkt-1210", "#1210", "cust-1234", None, "Premium seat invoice download", "Provided PDF tax receipt for Q4.", "Billing Support", "Low", "Resolved", _iso_days_ago(4, 3), _iso_days_ago(4, 1), _iso_days_ago(4, 1)),
                ("tkt-1220", "#1220", "cust-1235", "conv-103", "macOS sync agent permission prompt", "Guided user through Full Disk Access settings.", "Technical Issue", "Medium", "Closed", _iso_days_ago(2, 3), _iso_days_ago(2, 2), _iso_days_ago(2, 2)),
                ("tkt-1222", "#1222", "cust-1236", "conv-104", "Slow dashboard file uploads", "Switched to wired connection.", "Technical Issue", "Medium", "In Progress", _iso_days_ago(3, 6), _iso_days_ago(1, 2), None),
                ("tkt-1223", "#1223", "cust-1237", "conv-105", "2FA authenticator recovery", "Verified backup recovery code.", "Password Reset", "High", "Resolved", _iso_days_ago(4, 2), _iso_days_ago(4, 1), _iso_days_ago(4, 1)),
                ("tkt-1224", "#1224", "cust-1238", "conv-106", "Update GSTIN on monthly billing", "Regenerated invoice with GST tax number.", "Billing Support", "Low", "Resolved", _iso_days_ago(5, 4), _iso_days_ago(5, 3), _iso_days_ago(5, 3)),
            ]
            conn.executemany(
                "INSERT INTO tickets (id, ticket_number, customer_id, conversation_id, title, description, topic, priority, status, created_at, updated_at, resolved_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                tickets,
            )

            memories = [
                ("mem-1", "cust-1234", "customer-suresh-reddy", "User Preferences", "Suresh Reddy uses Windows 11 with Chrome browser and prefers concise step-by-step troubleshooting.", "chat", 0, _iso_days_ago(2, 1)),
                ("mem-2", "cust-1234", "customer-suresh-reddy", "Support Resolutions", "Previous laptop crash after login was resolved by clearing browser cache and cookies, then restarting.", "ticket", 0, _iso_days_ago(2, 0)),
                ("mem-3", "cust-1234", "customer-suresh-reddy", "Past Conversations", "Customer frequently asks about VPN configuration, UDP port 1194, and split-tunneling from Hyderabad.", "chat", 0, _iso_days_ago(1, 4)),
                ("mem-4", "cust-1235", "customer-priya-sharma", "User Preferences", "Priya Sharma is an Enterprise admin on macOS Sonoma (Safari) managing SAML SSO for 45 seats.", "chat", 0, _iso_days_ago(7, 1)),
                ("mem-5", "cust-1235", "customer-priya-sharma", "Support Resolutions", "macOS desktop sync agent requires Full Disk Access permission under System Settings > Privacy & Security.", "ticket", 0, _iso_days_ago(2, 2)),
                ("mem-6", "cust-1236", "customer-arjun-kumar", "Past Conversations", "Arjun Kumar runs Ubuntu 24.04 with Firefox and experienced upload latency over congested 2.4 GHz Wi-Fi.", "chat", 0, _iso_days_ago(3, 5)),
                ("mem-7", "cust-1237", "customer-meera-nair", "Support Resolutions", "Meera Nair recovered 2FA access using hardware backup codes after switching phones.", "ticket", 0, _iso_days_ago(4, 1)),
                ("mem-8", "cust-1238", "customer-vikram-patel", "Company Policies", "Billing GSTIN updates automatically regenerate PDF invoices within 5 minutes of saving Tax Details.", "manual", 0, _iso_days_ago(5, 3)),
                ("mem-9", None, "global-knowledge-base", "Knowledge Base", "Standard VPN troubleshooting: verify UDP port 1194, test DNS leak protection, and renew client TLS certificate.", "document", 0, _iso_days_ago(9, 0)),
                ("mem-10", None, "global-company-policies", "Company Policies", "Premium and Enterprise customers receive priority SLA response under 2 minutes and direct escalation support.", "manual", 0, _iso_days_ago(12, 0)),
            ]
            conn.executemany(
                "INSERT INTO memories (id, customer_id, bank_id, category, content, source, hindsight_synced, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                memories,
            )

            activities = [
                ("act-1", "cust-1234", "ticket", "Support ticket #1234 resolved", "Cleared browser cache and verified clean login.", _iso_days_ago(0, 1)),
                ("act-2", "cust-1234", "chat", "New chat: VPN connection issue", "Checked split-tunneling and UDP port 1194 settings.", _iso_days_ago(1, 4)),
                ("act-3", "cust-1234", "rating", "Customer gave 5 stars", "Positive CSAT feedback on fast login crash resolution.", _iso_days_ago(2, 2)),
                ("act-4", "cust-1235", "ticket", "SAML SSO certificate rotated", "Verified Enterprise login for 45 team members.", _iso_days_ago(7, 1)),
                ("act-5", "cust-1236", "chat", "Reported slow dashboard uploads", "Ticket #1222 marked In Progress.", _iso_days_ago(1, 2)),
            ]
            conn.executemany(
                "INSERT INTO customer_activities (id, customer_id, type, title, detail, created_at) VALUES (?, ?, ?, ?, ?, ?)",
                activities,
            )

        conn.commit()
    finally:
        conn.close()

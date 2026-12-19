import { HindsightClient } from '@vectorize-io/hindsight-client';
import crypto from 'node:crypto';
import { db } from './db.ts';

export interface RecalledMemory {
  id: string;
  content: string;
  category: string;
  source: string;
  created_at: string;
  origin: 'hindsight' | 'local';
}

export interface RecallResultSet {
  memories: RecalledMemory[];
  hindsightStatus: 'connected' | 'local_fallback' | 'error';
  error?: string;
}

const ensuredBanks = new Set<string>();
const RECALL_TIMEOUT_MS = 750;

function getHindsightConfig() {
  const apiKey = (process.env.HINDSIGHT_API_KEY || '').trim();
  const baseUrl = (process.env.HINDSIGHT_URL || 'https://api.hindsight.vectorize.io').trim();
  return { apiKey, baseUrl, configured: Boolean(apiKey) };
}

function createClient(): HindsightClient | null {
  const { apiKey, baseUrl, configured } = getHindsightConfig();
  if (!configured) return null;
  return new HindsightClient({
    baseUrl,
    apiKey,
    maxAttempts: 1,
  });
}

function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(fallback), ms);
    promise
      .then((val) => {
        clearTimeout(timer);
        resolve(val);
      })
      .catch(() => {
        clearTimeout(timer);
        resolve(fallback);
      });
  });
}

export async function ensureBank(bankId: string, displayName?: string): Promise<boolean> {
  const client = createClient();
  if (!client) return false;
  if (ensuredBanks.has(bankId)) return true;

  try {
    await client.createBank(bankId, {
      name: displayName || bankId,
      reflectMission:
        'Remember customer devices, past issues, preferences, and verified support resolutions accurately.',
      retainMission:
        'Extract concise factual customer context: device/OS, recurring issues, preferences, and proven fixes.',
    });
    ensuredBanks.add(bankId);
    return true;
  } catch (err) {
    console.warn(`[Hindsight] ensureBank(${bankId}) warning:`, err instanceof Error ? err.message : err);
    return false;
  }
}

export function getEnabledCategories(): Set<string> {
  const rows = db
    .prepare('SELECT name FROM memory_categories WHERE enabled = 1')
    .all() as Array<{ name: string }>;
  return new Set(rows.map((r) => r.name));
}

export async function recallMemories(
  customerId: string | null,
  bankId: string,
  query: string,
  limit = 6
): Promise<RecallResultSet> {
  const enabledCategories = getEnabledCategories();
  if (enabledCategories.size === 0) {
    return { memories: [], hindsightStatus: 'local_fallback' };
  }

  const results: RecalledMemory[] = [];
  const seen = new Set<string>();
  let hindsightStatus: 'connected' | 'local_fallback' | 'error' = 'local_fallback';
  let errorMsg: string | undefined;

  // 1. Instant local SQLite persistent memory search (<1ms)
  const localRows = db
    .prepare(
      `SELECT id, customer_id, content, category, source, created_at
       FROM memories
       WHERE (customer_id = ? OR bank_id = ? OR (customer_id IS NULL AND category IN ('Knowledge Base', 'Company Policies')))
       ORDER BY created_at DESC
       LIMIT 50`
    )
    .all(customerId, bankId) as Array<{
      id: string;
      customer_id: string | null;
      content: string;
      category: string;
      source: string;
      created_at: string;
    }>;

  const queryTerms = query
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 2);

  const scored = localRows
    .filter((r) => enabledCategories.has(r.category))
    .map((r) => {
      const lower = r.content.toLowerCase();
      let termHits = 0;
      for (const term of queryTerms) {
        if (lower.includes(term)) termHits += 1;
      }
      const score = (r.customer_id === null ? 0 : 4) + termHits * 5;
      return { row: r, score, termHits };
    })
    .filter((item) => item.row.customer_id !== null || item.termHits > 0)
    .sort((a, b) => b.score - a.score);

  // 2. Fast race against Hindsight Cloud API (never blocks reply beyond 750ms)
  const client = createClient();
  if (client) {
    try {
      const timedOutSentinel = Symbol('timeout');
      const res = await withTimeout<unknown>(
        client.recall(bankId, query, { budget: 'low' }),
        RECALL_TIMEOUT_MS,
        timedOutSentinel
      );

      if (res !== timedOutSentinel) {
        hindsightStatus = 'connected';
        const rawResults =
          (res as { results?: Array<{ id?: string; text?: string; context?: string; occurred_start?: string }> })
            ?.results || [];
        for (const item of rawResults) {
          const text = (item.text || '').trim();
          if (!text) continue;
          const category =
            item.context && enabledCategories.has(item.context) ? item.context : 'Past Conversations';
          if (!enabledCategories.has(category)) continue;
          const norm = text.toLowerCase();
          if (seen.has(norm)) continue;
          seen.add(norm);
          results.push({
            id: item.id || `hs-${crypto.randomUUID().slice(0, 8)}`,
            content: text,
            category,
            source: 'hindsight',
            created_at: item.occurred_start || new Date().toISOString(),
            origin: 'hindsight',
          });
        }
      }
    } catch (err) {
      hindsightStatus = 'error';
      errorMsg = err instanceof Error ? err.message : String(err);
    }
  }

  for (const { row } of scored) {
    if (results.length >= limit) break;
    const norm = row.content.trim().toLowerCase();
    if (seen.has(norm)) continue;
    seen.add(norm);
    results.push({
      id: row.id,
      content: row.content,
      category: row.category,
      source: row.source,
      created_at: row.created_at,
      origin: 'local',
    });
  }

  return {
    memories: results.slice(0, limit),
    hindsightStatus,
    error: errorMsg,
  };
}

export async function retainMemory(params: {
  customerId: string | null;
  customerName?: string;
  bankId: string;
  content: string;
  category: string;
  source: string;
  syncImmediate?: boolean;
}): Promise<{ id: string; hindsightSynced: boolean }> {
  const id = `mem-${crypto.randomUUID().slice(0, 12)}`;
  const nowIso = new Date().toISOString();
  const cleanContent = params.content.trim();
  if (!cleanContent) {
    return { id, hindsightSynced: false };
  }

  // Deduplicate identical recent memories
  const existing = db
    .prepare('SELECT id FROM memories WHERE bank_id = ? AND LOWER(content) = LOWER(?) LIMIT 1')
    .get(params.bankId, cleanContent) as { id: string } | undefined;

  if (existing) {
    return { id: existing.id, hindsightSynced: true };
  }

  db.prepare(
    `INSERT INTO memories (id, customer_id, bank_id, category, content, source, hindsight_synced, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 0, ?)`
  ).run(id, params.customerId, params.bankId, params.category, cleanContent, params.source, nowIso);

  const syncToCloud = async (): Promise<boolean> => {
    const client = createClient();
    if (!client) return false;
    try {
      await ensureBank(params.bankId, params.customerName);
      await client.retain(params.bankId, cleanContent, {
        timestamp: nowIso,
        context: params.category,
        metadata: { category: params.category, source: params.source },
        async: true,
      });
      db.prepare('UPDATE memories SET hindsight_synced = 1 WHERE id = ?').run(id);
      return true;
    } catch (err) {
      console.warn(`[Hindsight] Retain error for ${params.bankId}:`, err instanceof Error ? err.message : err);
      return false;
    }
  };

  if (params.syncImmediate) {
    const hindsightSynced = await withTimeout(syncToCloud(), 1200, false);
    return { id, hindsightSynced };
  }

  // Non-blocking background sync so chat replies return immediately
  void syncToCloud();
  return { id, hindsightSynced: false };
}

export async function clearMemories(customerId?: string): Promise<{ deletedCount: number; hindsightCleared: boolean }> {
  let banksToDelete: string[] = [];
  let deletedCount = 0;

  if (customerId) {
    const rows = db
      .prepare('SELECT DISTINCT bank_id FROM memories WHERE customer_id = ?')
      .all(customerId) as Array<{ bank_id: string }>;
    banksToDelete = rows.map((r) => r.bank_id);
    const res = db.prepare('DELETE FROM memories WHERE customer_id = ?').run(customerId);
    deletedCount = res.changes;
  } else {
    const rows = db.prepare('SELECT DISTINCT bank_id FROM memories').all() as Array<{ bank_id: string }>;
    banksToDelete = rows.map((r) => r.bank_id);
    const res = db.prepare('DELETE FROM memories').run();
    deletedCount = res.changes;
  }

  let hindsightCleared = false;
  const client = createClient();
  if (client && banksToDelete.length > 0) {
    for (const bankId of banksToDelete) {
      try {
        await client.deleteBank(bankId);
        ensuredBanks.delete(bankId);
        hindsightCleared = true;
      } catch {
        // Ignore if bank does not exist remotely yet
      }
    }
  }

  return { deletedCount, hindsightCleared };
}

export async function testHindsightConnection(): Promise<{
  configured: boolean;
  connected: boolean;
  url: string;
  apiVersion?: string;
  message: string;
}> {
  const { configured, baseUrl } = getHindsightConfig();
  if (!configured) {
    return {
      configured: false,
      connected: false,
      url: baseUrl,
      message: 'HINDSIGHT_API_KEY is not configured in environment. Running with local SQLite persistent memory.',
    };
  }

  const client = createClient();
  if (!client) {
    return {
      configured: false,
      connected: false,
      url: baseUrl,
      message: 'Hindsight client could not be initialized.',
    };
  }

  try {
    const version = await client.getVersion();
    return {
      configured: true,
      connected: true,
      url: baseUrl,
      apiVersion: version.api_version,
      message: `Connected to Hindsight (${version.api_version}) at ${baseUrl}`,
    };
  } catch (err) {
    try {
      await client.recall('supportmemory-healthcheck', 'ping', { budget: 'low' });
      return {
        configured: true,
        connected: true,
        url: baseUrl,
        message: `Connected to Hindsight at ${baseUrl}`,
      };
    } catch {
      return {
        configured: true,
        connected: false,
        url: baseUrl,
        message: err instanceof Error ? err.message : 'Unable to reach Hindsight endpoint.',
      };
    }
  }
}

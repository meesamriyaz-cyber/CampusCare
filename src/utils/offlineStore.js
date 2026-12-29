const DB_NAME = 'campuscare-offline-v1';
const DB_VERSION = 1;
const STORE_CACHE = 'cache';
const STORE_OUTBOX = 'outbox';
const LS_CACHE_PREFIX = 'cc.off.cache.';
const LS_OUTBOX_KEY = 'cc.off.outbox.v1';

// In-memory fallback for environments where both IndexedDB and localStorage are unavailable
const memoryCache = new Map();
let memoryOutbox = [];
let dbPromise = null;

function hasIndexedDb() {
  try {
    return typeof indexedDB !== 'undefined' && indexedDB !== null;
  } catch {
    return false;
  }
}

function hasLocalStorage() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    const probeKey = '__cc_off_probe__';
    window.localStorage.setItem(probeKey, '1');
    window.localStorage.removeItem(probeKey);
    return true;
  } catch {
    return false;
  }
}

function openDb() {
  if (!hasIndexedDb()) return Promise.resolve(null);
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_CACHE)) {
          db.createObjectStore(STORE_CACHE, { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains(STORE_OUTBOX)) {
          const store = db.createObjectStore(STORE_OUTBOX, { keyPath: 'id' });
          store.createIndex('scopeKey', 'scopeKey', { unique: false });
          store.createIndex('createdAt', 'createdAt', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });

  return dbPromise;
}

function cloneSafe(value) {
  if (value === undefined) return undefined;
  try {
    if (typeof structuredClone === 'function') {
      return structuredClone(value);
    }
  } catch {
    // Fall back to JSON clone
  }
  try {
    return JSON.parse(JSON.stringify(value));
  } catch {
    return value;
  }
}

/**
 * Strictly namespaces cached state and queued mutations per school, user, and role
 * so switching accounts or schools can never leak data or replay another user's work.
 */
export function buildScopeKey(schoolId, userId, role) {
  const safeSchool = String(schoolId || 'anon').trim().toLowerCase() || 'anon';
  const safeUser = String(userId || 'anon').trim() || 'anon';
  const safeRole = String(role || 'anon').trim().toLowerCase() || 'anon';
  return `${safeSchool}::${safeUser}::${safeRole}`;
}

export function createMutationId() {
  const rand = Math.random().toString(36).slice(2, 10);
  return `mut-${Date.now()}-${rand}`;
}

/**
 * Distinguishes genuine connectivity failures from server-side HTTP errors (4xx/5xx).
 * Never treats 400/401/403/404/409/422/500 responses as offline errors.
 */
export function isNetworkOfflineError(err) {
  if (!err) return false;
  if (typeof err.status === 'number') {
    if (err.status === 0) return true;
    if (err.status >= 100 && err.status < 600) return false;
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return true;
  }
  if (err.name === 'AbortError') return true;
  if (err instanceof TypeError) {
    const msg = String(err.message || '').toLowerCase();
    if (
      msg.includes('failed to fetch') ||
      msg.includes('load failed') ||
      msg.includes('networkerror') ||
      msg.includes('network request failed') ||
      msg.includes('fetch')
    ) {
      return true;
    }
  }
  return false;
}

export function isOnlineOnlyPath(path) {
  const clean = String(path || '').split('?')[0];
  if (clean.startsWith('/api/auth/')) return true;
  if (clean.startsWith('/api/payments/')) return true;
  if (clean.startsWith('/api/chat')) return true;
  if (clean.startsWith('/api/platform/')) return true;
  if (/^\/api\/school-admin\/users\/[^/]+\/password$/i.test(clean)) return true;
  return false;
}

/**
 * Lightweight reachability probe using /api/health (never cached).
 */
export async function probeBackendReachable(healthUrl, timeoutMs = 4500) {
  if (typeof fetch !== 'function') return false;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return false;
  }
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const res = await fetch(healthUrl, {
      method: 'GET',
      cache: 'no-store',
      signal: controller ? controller.signal : undefined,
    });
    return res.ok;
  } catch {
    return false;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/* ===========================
 * Cache Store (Read-Through)
 * =========================== */

export async function setOfflineCache(key, value) {
  if (!key) return;
  const record = {
    key: String(key),
    value: cloneSafe(value),
    savedAt: new Date().toISOString(),
  };

  memoryCache.set(record.key, record);

  const db = await openDb();
  if (db) {
    await new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_CACHE, 'readwrite');
        tx.objectStore(STORE_CACHE).put(record);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
        tx.onabort = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
    return;
  }

  if (hasLocalStorage()) {
    try {
      window.localStorage.setItem(LS_CACHE_PREFIX + record.key, JSON.stringify(record));
    } catch {
      // Ignore quota exceeded; in-memory cache still holds record for current tab
    }
  }
}

export async function getOfflineCacheEntry(key) {
  if (!key) return null;
  const safeKey = String(key);

  const db = await openDb();
  if (db) {
    const entry = await new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_CACHE, 'readonly');
        const req = tx.objectStore(STORE_CACHE).get(safeKey);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
    if (entry) {
      memoryCache.set(safeKey, entry);
      return entry;
    }
  }

  if (hasLocalStorage()) {
    try {
      const raw = window.localStorage.getItem(LS_CACHE_PREFIX + safeKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && 'value' in parsed) {
          memoryCache.set(safeKey, parsed);
          return parsed;
        }
      }
    } catch {
      // ignore corrupted cache entry
    }
  }

  return memoryCache.get(safeKey) || null;
}

export async function getOfflineCache(key) {
  const entry = await getOfflineCacheEntry(key);
  return entry ? entry.value : null;
}

export async function removeOfflineCache(key) {
  if (!key) return;
  const safeKey = String(key);
  memoryCache.delete(safeKey);

  const db = await openDb();
  if (db) {
    await new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_CACHE, 'readwrite');
        tx.objectStore(STORE_CACHE).delete(safeKey);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
  }

  if (hasLocalStorage()) {
    try {
      window.localStorage.removeItem(LS_CACHE_PREFIX + safeKey);
    } catch {
      // ignore
    }
  }
}

/* ===========================
 * Persistent FIFO Outbox
 * =========================== */

export function createOutboxItem({
  id,
  scopeKey,
  schoolId,
  userId,
  role,
  method = 'POST',
  path,
  body,
  label,
  category = 'General',
  dedupeKey = '',
  clientMsgId = '',
  createdAt,
}) {
  return {
    id: id || createMutationId(),
    scopeKey: scopeKey || buildScopeKey(schoolId, userId, role),
    schoolId: String(schoolId || '').toLowerCase(),
    userId: String(userId || ''),
    role: String(role || '').toLowerCase(),
    method: String(method || 'POST').toUpperCase(),
    path: String(path || ''),
    body: body === undefined ? undefined : cloneSafe(body),
    label: String(label || 'Queued update'),
    category: String(category || 'General'),
    dedupeKey: String(dedupeKey || ''),
    clientMsgId: String(clientMsgId || ''),
    createdAt: createdAt || new Date().toISOString(),
    attempts: 0,
    status: 'pending',
    lastError: '',
  };
}

/**
 * Pure coalescing function: if a pending item with the same scopeKey & dedupeKey
 * already exists, replace it with the newest payload while preserving FIFO ordering
 * for unrelated actions. Failed items are never silently overwritten.
 */
export function coalesceOutboxItems(existingItems, nextItem) {
  const list = Array.isArray(existingItems) ? [...existingItems] : [];
  if (nextItem.dedupeKey) {
    const matchIdx = list.findIndex(
      (item) =>
        item.status === 'pending' &&
        item.scopeKey === nextItem.scopeKey &&
        item.dedupeKey === nextItem.dedupeKey
    );
    if (matchIdx >= 0) {
      const updated = {
        ...nextItem,
        id: list[matchIdx].id,
        createdAt: list[matchIdx].createdAt,
        updatedAt: new Date().toISOString(),
      };
      list[matchIdx] = updated;
      return { items: list, item: updated, replaced: true };
    }
  }
  list.push(nextItem);
  return { items: list, item: nextItem, replaced: false };
}

function sortByCreatedAt(items) {
  return [...items].sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
}

function readLsOutbox() {
  if (!hasLocalStorage()) return memoryOutbox;
  try {
    const raw = window.localStorage.getItem(LS_OUTBOX_KEY);
    if (!raw) return memoryOutbox;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return memoryOutbox;
  }
}

function writeLsOutbox(items) {
  memoryOutbox = items;
  if (!hasLocalStorage()) return;
  try {
    window.localStorage.setItem(LS_OUTBOX_KEY, JSON.stringify(items));
  } catch {
    // ignore quota error
  }
}

export async function getAllOutboxItems() {
  const db = await openDb();
  if (db) {
    const rows = await new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_OUTBOX, 'readonly');
        const req = tx.objectStore(STORE_OUTBOX).getAll();
        req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
        req.onerror = () => resolve([]);
      } catch {
        resolve([]);
      }
    });
    memoryOutbox = sortByCreatedAt(rows);
    return memoryOutbox;
  }
  return sortByCreatedAt(readLsOutbox());
}

export async function getOutboxItems(scopeKey) {
  const all = await getAllOutboxItems();
  if (!scopeKey) return all;
  return all.filter((item) => item.scopeKey === scopeKey);
}

export async function enqueueOutboxMutation(input) {
  const candidate = createOutboxItem(input);
  const current = await getAllOutboxItems();
  const { items, item } = coalesceOutboxItems(current, candidate);

  memoryOutbox = sortByCreatedAt(items);

  const db = await openDb();
  if (db) {
    await new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_OUTBOX, 'readwrite');
        tx.objectStore(STORE_OUTBOX).put(item);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
        tx.onabort = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
    return item;
  }

  writeLsOutbox(memoryOutbox);
  return item;
}

export async function updateOutboxMutation(id, patch) {
  if (!id) return null;
  const current = await getAllOutboxItems();
  const idx = current.findIndex((item) => item.id === id);
  if (idx < 0) return null;
  const updated = { ...current[idx], ...patch };
  current[idx] = updated;
  memoryOutbox = sortByCreatedAt(current);

  const db = await openDb();
  if (db) {
    await new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_OUTBOX, 'readwrite');
        tx.objectStore(STORE_OUTBOX).put(updated);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
    return updated;
  }

  writeLsOutbox(memoryOutbox);
  return updated;
}

export async function removeOutboxMutation(id) {
  if (!id) return;
  const current = await getAllOutboxItems();
  memoryOutbox = current.filter((item) => item.id !== id);

  const db = await openDb();
  if (db) {
    await new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_OUTBOX, 'readwrite');
        tx.objectStore(STORE_OUTBOX).delete(id);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
    return;
  }

  writeLsOutbox(memoryOutbox);
}

export async function clearOutbox(scopeKey) {
  const current = await getAllOutboxItems();
  const toRemove = scopeKey ? current.filter((item) => item.scopeKey === scopeKey) : current;
  memoryOutbox = scopeKey ? current.filter((item) => item.scopeKey !== scopeKey) : [];

  const db = await openDb();
  if (db) {
    await new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_OUTBOX, 'readwrite');
        const store = tx.objectStore(STORE_OUTBOX);
        for (const item of toRemove) {
          store.delete(item.id);
        }
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
    return;
  }

  writeLsOutbox(memoryOutbox);
}

export function __resetMemoryStoreForTests() {
  memoryCache.clear();
  memoryOutbox = [];
}

import AsyncStorage from '@react-native-async-storage/async-storage';

const CACHE_PREFIX = 'campuscare.off.cache.';
const OUTBOX_KEY = 'campuscare.off.outbox.v1';

// In-memory mirrors for fast reads & safe fallback if storage fails transiently
const memoryCache = new Map();
let memoryOutbox = null;

function cloneSafe(value) {
  if (value === undefined) return undefined;
  try {
    return JSON.parse(JSON.stringify(value));
  } catch {
    return value;
  }
}

export function buildScopeKey(schoolId, userId, role) {
  const safeSchool = String(schoolId || 'anon').trim().toLowerCase() || 'anon';
  const safeUser = String(userId || 'anon').trim() || 'anon';
  const safeRole = String(role || 'anon').trim().toLowerCase() || 'anon';
  return `${safeSchool}::${safeUser}::${safeRole}`;
}

export function createMutationId() {
  const rand = Math.random().toString(36).slice(2, 10);
  return `mob-${Date.now()}-${rand}`;
}

/**
 * Distinguishes true network/connectivity failures from HTTP 4xx/5xx server errors.
 */
export function isNetworkOfflineError(err) {
  if (!err) return false;
  if (typeof err.status === 'number') {
    if (err.status === 0) return true;
    if (err.status >= 100 && err.status < 600) return false;
  }
  if (err.name === 'AbortError') return true;
  const msg = String(err.message || '').toLowerCase();
  return (
    msg.includes('network request failed') ||
    msg.includes('failed to fetch') ||
    msg.includes('load failed') ||
    msg.includes('networkerror') ||
    msg.includes('timed out') ||
    msg.includes('offline') ||
    msg.includes('cannot reach')
  );
}

/**
 * Lightweight reachability probe using /api/health (never cached).
 */
export async function probeBackendReachable(healthUrl, timeoutMs = 4500) {
  if (typeof fetch !== 'function') return false;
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
 * Read-Through Offline Cache
 * =========================== */

export async function setOfflineCache(key, value) {
  if (!key) return;
  const safeKey = String(key);
  const record = {
    value: cloneSafe(value),
    savedAt: new Date().toISOString(),
  };
  memoryCache.set(safeKey, record);
  try {
    await AsyncStorage.setItem(CACHE_PREFIX + safeKey, JSON.stringify(record));
  } catch {
    // Keep in memory mirror if device storage quota is tight
  }
}

export async function getOfflineCacheEntry(key) {
  if (!key) return null;
  const safeKey = String(key);
  try {
    const raw = await AsyncStorage.getItem(CACHE_PREFIX + safeKey);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && 'value' in parsed) {
        memoryCache.set(safeKey, parsed);
        return parsed;
      }
    }
  } catch {
    // Fall back to in-memory mirror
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
  try {
    await AsyncStorage.removeItem(CACHE_PREFIX + safeKey);
  } catch {
    // ignore
  }
}

/* ===========================
 * Persistent Scoped FIFO Outbox
 * =========================== */

function sortByCreatedAt(items) {
  return [...items].sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
}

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

async function persistOutbox(items) {
  const sorted = sortByCreatedAt(items);
  memoryOutbox = sorted;
  try {
    await AsyncStorage.setItem(OUTBOX_KEY, JSON.stringify(sorted));
  } catch {
    // Keep memory mirror if AsyncStorage write fails transiently
  }
  return sorted;
}

export async function getAllOutboxItems() {
  if (Array.isArray(memoryOutbox)) {
    return sortByCreatedAt(memoryOutbox);
  }
  try {
    const raw = await AsyncStorage.getItem(OUTBOX_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        memoryOutbox = sortByCreatedAt(parsed);
        return memoryOutbox;
      }
    }
  } catch {
    // fall through
  }
  memoryOutbox = [];
  return [];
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
  await persistOutbox(items);
  return item;
}

export async function updateOutboxMutation(id, patch) {
  if (!id) return null;
  const current = await getAllOutboxItems();
  const idx = current.findIndex((item) => item.id === id);
  if (idx < 0) return null;
  const updated = { ...current[idx], ...patch };
  current[idx] = updated;
  await persistOutbox(current);
  return updated;
}

export async function removeOutboxMutation(id) {
  if (!id) return;
  const current = await getAllOutboxItems();
  await persistOutbox(current.filter((item) => item.id !== id));
}

export async function clearOutbox(scopeKey) {
  const current = await getAllOutboxItems();
  const remaining = scopeKey ? current.filter((item) => item.scopeKey !== scopeKey) : [];
  await persistOutbox(remaining);
}

/**
 * Replays pending offline mutations sequentially in FIFO order for a single account scope.
 * - Never touches another user's or school's queued items.
 * - Stops cleanly on network errors while preserving remaining items.
 * - Pauses cleanly on 401 without discarding queued work.
 * - Marks 4xx/5xx conflicts as failed so unrelated pending updates still sync.
 */
export async function replayScopedOutbox({
  scopeKey,
  executeRequest,
  onSnapshot,
  onTransportOverview,
  onAuthExpired,
  onOfflineDetected,
  onProgress,
}) {
  if (!scopeKey || typeof executeRequest !== 'function') {
    return { syncedCount: 0, failedCount: 0, stoppedOffline: false, authExpired: false, items: [] };
  }

  const scopedItems = await getOutboxItems(scopeKey);
  const pendingItems = scopedItems.filter((item) => item.status === 'pending');

  let syncedCount = 0;
  let failedCount = 0;
  let stoppedOffline = false;
  let authExpired = false;

  for (const item of pendingItems) {
    try {
      const response = await executeRequest(item.path, {
        method: item.method,
        body: item.body,
      });

      await removeOutboxMutation(item.id);
      syncedCount += 1;

      if (response && typeof response === 'object') {
        if (typeof onSnapshot === 'function') {
          if (response.snapshot && typeof response.snapshot === 'object') {
            onSnapshot(response.snapshot, item);
          } else if (response.school && response.students && response.rollStudents) {
            onSnapshot(response, item);
          }
        }
        if (typeof onTransportOverview === 'function' && response.overview) {
          onTransportOverview(response.overview, item);
        }
      }

      if (typeof onProgress === 'function') {
        const remaining = await getOutboxItems(scopeKey);
        onProgress(remaining);
      }
    } catch (err) {
      if (isNetworkOfflineError(err)) {
        stoppedOffline = true;
        if (typeof onOfflineDetected === 'function') onOfflineDetected(err);
        break;
      }

      if (err?.status === 401) {
        authExpired = true;
        await updateOutboxMutation(item.id, {
          attempts: (item.attempts || 0) + 1,
          lastError: 'Session expired. Sign in again to sync.',
        });
        if (typeof onAuthExpired === 'function') onAuthExpired(err);
        break;
      }

      failedCount += 1;
      await updateOutboxMutation(item.id, {
        status: 'failed',
        attempts: (item.attempts || 0) + 1,
        lastError: err?.message || `Server rejected request (${err?.status || 'error'}).`,
      });
    }
  }

  const remaining = await getOutboxItems(scopeKey);
  return {
    syncedCount,
    failedCount,
    stoppedOffline,
    authExpired,
    items: remaining,
  };
}

export function __resetMobileOfflineMemoryForTests() {
  memoryCache.clear();
  memoryOutbox = null;
}

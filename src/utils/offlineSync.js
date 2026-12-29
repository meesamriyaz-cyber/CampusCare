import {
  getOutboxItems,
  isNetworkOfflineError,
  removeOutboxMutation,
  updateOutboxMutation,
} from './offlineStore.js';

/**
 * Replays pending offline mutations sequentially in FIFO order for a single scoped account.
 * Guarantees:
 * - Never replays another user's or another school's queued items.
 * - Stops cleanly on network errors while preserving remaining items.
 * - Pauses cleanly on 401 (expired session) without discarding queued work.
 * - Marks 4xx/5xx conflicts as failed so one rejected mutation never blocks unrelated operations.
 */
export async function replayScopedOutbox({
  scopeKey,
  executeRequest,
  onSnapshot,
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
        body: item.body !== undefined ? JSON.stringify(item.body) : undefined,
      });

      await removeOutboxMutation(item.id);
      syncedCount += 1;

      if (typeof onSnapshot === 'function' && response && typeof response === 'object') {
        if (response.snapshot && typeof response.snapshot === 'object') {
          onSnapshot(response.snapshot, item);
        } else if (response.school && response.students && response.rollStudents) {
          onSnapshot(response, item);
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

      // Server rejected this specific operation (validation/conflict/not found).
      // Mark it failed so user can review/retry/discard without blocking remaining items.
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

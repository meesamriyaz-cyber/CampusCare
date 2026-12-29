import React, { useState } from 'react';
import { useCampus } from '../context/CampusContext';

function formatSyncTime(iso) {
  if (!iso) return 'Not yet synced';
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return 'Recently';
    return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return 'Recently';
  }
}

export function OfflineSyncBar({ providerMode = false, externalOpen, onExternalClose }) {
  const {
    isOnline,
    isSyncing,
    lastSyncedAt,
    syncPausedReason,
    outboxItems,
    pendingCount,
    devicePendingCount,
    failedMutations,
    syncNow,
    retryFailedMutation,
    retryAllFailedMutations,
    discardQueuedMutation,
  } = useCampus();

  const [internalOpen, setInternalOpen] = useState(false);
  const drawerOpen = externalOpen !== undefined ? externalOpen : internalOpen;
  const closeDrawer = () => {
    setInternalOpen(false);
    if (typeof onExternalClose === 'function') onExternalClose();
  };

  const failedCount = failedMutations.length;
  const otherAccountsPending = Math.max(0, devicePendingCount - pendingCount);
  const showBanner =
    !isOnline ||
    isSyncing ||
    (!providerMode && (pendingCount > 0 || failedCount > 0 || Boolean(syncPausedReason)));

  let bannerClasses =
    'bg-light-surface-container-low dark:bg-dark-surface-container border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface';
  let iconName = 'cloud_done';
  let iconSpin = false;
  let bannerText = '';

  if (!isOnline) {
    bannerClasses =
      'bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800/80 text-amber-950 dark:text-amber-100';
    iconName = 'cloud_off';
    bannerText = providerMode
      ? 'Offline mode — showing cached school portfolio. Changes require internet.'
      : pendingCount > 0
        ? `Offline mode — ${pendingCount} change${pendingCount === 1 ? '' : 's'} saved on this device. Will sync automatically when internet returns.`
        : 'Offline mode — working from cached school data. Updates will save locally and sync automatically.';
  } else if (syncPausedReason === 'session-expired') {
    bannerClasses =
      'bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800/80 text-amber-950 dark:text-amber-100';
    iconName = 'lock';
    bannerText = 'Session expired — sign in again to resume syncing queued changes.';
  } else if (isSyncing) {
    bannerClasses =
      'bg-light-primary-container/60 dark:bg-dark-surface-container-high border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface';
    iconName = 'sync';
    iconSpin = true;
    bannerText = `Syncing ${pendingCount || ''} offline change${pendingCount === 1 ? '' : 's'}…`;
  } else if (failedCount > 0) {
    bannerClasses =
      'bg-light-error-container/80 dark:bg-dark-error-container/40 border-light-error/30 text-light-on-error-container dark:text-dark-error';
    iconName = 'error_outline';
    bannerText = `${failedCount} queued change${failedCount === 1 ? '' : 's'} need review before syncing.`;
  } else if (pendingCount > 0) {
    bannerClasses =
      'bg-light-surface-container dark:bg-dark-surface-container border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface';
    iconName = 'cloud_upload';
    bannerText = `${pendingCount} offline change${pendingCount === 1 ? '' : 's'} queued — ready to sync.`;
  }

  return (
    <>
      {showBanner && (
        <div
          role="status"
          aria-live="polite"
          className={`no-print border-b px-gutter-md md:px-gutter-xl py-2 ${bannerClasses}`}
        >
          <div className="max-w-[1320px] mx-auto flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <span
                className={`material-symbols-outlined text-[18px] shrink-0 ${iconSpin ? 'animate-spin' : ''}`}
                aria-hidden="true"
              >
                {iconName}
              </span>
              <span className="font-body text-body-sm leading-snug">{bannerText}</span>
            </div>

            {!providerMode && (
              <div className="flex items-center gap-2 shrink-0">
                {failedCount > 0 && isOnline && (
                  <button
                    type="button"
                    onClick={retryAllFailedMutations}
                    disabled={isSyncing}
                    className="px-3 py-1 rounded-full bg-light-error text-light-on-error font-body text-label-md cursor-pointer disabled:opacity-60"
                  >
                    Retry all
                  </button>
                )}
                {isOnline && pendingCount > 0 && !isSyncing && (
                  <button
                    type="button"
                    onClick={syncNow}
                    className="px-3 py-1 rounded-full bg-light-primary text-light-on-primary font-body text-label-md cursor-pointer"
                  >
                    Sync now
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setInternalOpen(true)}
                  className="px-3 py-1 rounded-full border border-current/25 font-body text-label-md cursor-pointer hover:bg-black/5"
                >
                  {outboxItems.length > 0 ? `Queue (${outboxItems.length})` : 'Sync status'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {drawerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="offline-sync-title"
          className="no-print fixed inset-0 z-50 bg-black/45 flex items-end md:items-center justify-center p-0 md:p-gutter-md"
          onClick={closeDrawer}
        >
          <div
            className="w-full max-w-lg max-h-[85vh] bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-t-2xl md:rounded-xl shadow-xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="px-gutter-lg py-gutter-md border-b border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between gap-gutter-sm">
              <div className="flex items-center gap-gutter-sm min-w-0">
                <div
                  className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                    isOnline
                      ? 'bg-success-container text-on-success-container'
                      : 'bg-amber-100 text-amber-900 dark:bg-amber-900/50 dark:text-amber-100'
                  }`}
                >
                  <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
                    {isOnline ? (isSyncing ? 'sync' : 'cloud_done') : 'cloud_off'}
                  </span>
                </div>
                <div className="min-w-0">
                  <h2
                    id="offline-sync-title"
                    className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface"
                  >
                    Offline &amp; Sync Queue
                  </h2>
                  <p className="font-mono text-mono-sm text-light-on-surface-variant">
                    {isOnline ? 'Connected to server' : 'Offline · Cached data active'} · Last sync:{' '}
                    {formatSyncTime(lastSyncedAt)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close sync queue"
                onClick={closeDrawer}
                className="w-8 h-8 rounded-full hover:bg-light-surface-container flex items-center justify-center cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  close
                </span>
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-gutter-lg py-gutter-md flex flex-col gap-gutter-sm">
              {otherAccountsPending > 0 && (
                <div className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant p-gutter-sm font-body text-body-sm text-light-on-surface-variant">
                  {otherAccountsPending} additional queued change
                  {otherAccountsPending === 1 ? '' : 's'} belong to another account on this device
                  and will sync only when that account signs in.
                </div>
              )}

              {outboxItems.length === 0 ? (
                <div className="py-gutter-xl text-center flex flex-col items-center gap-gutter-xs">
                  <span
                    className="material-symbols-outlined text-[36px] text-success"
                    aria-hidden="true"
                  >
                    task_alt
                  </span>
                  <p className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                    All caught up
                  </p>
                  <p className="font-body text-body-sm text-light-on-surface-variant max-w-xs">
                    No pending changes waiting on this device. Attendance, marks, fees, accounting
                    vouchers, transport alerts, and messages automatically queue if the internet
                    drops.
                  </p>
                </div>
              ) : (
                outboxItems.map((item, idx) => {
                  const isFailed = item.status === 'failed';
                  return (
                    <div
                      key={item.id}
                      className={`rounded-lg border p-gutter-sm flex flex-col gap-1.5 ${
                        isFailed
                          ? 'bg-light-error-container/30 border-light-error/30'
                          : 'bg-light-surface-container-low dark:bg-dark-surface-container-high border-light-outline-variant'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-mono text-[10px] uppercase text-light-on-surface-variant">
                              #{idx + 1} · {item.category || 'Workspace'}
                            </span>
                            <span
                              className={`font-mono text-[10px] uppercase px-1.5 py-0.5 rounded-full ${
                                isFailed
                                  ? 'bg-light-error-container text-light-on-error-container'
                                  : 'bg-amber-100 text-amber-900 dark:bg-amber-900/50 dark:text-amber-100'
                              }`}
                            >
                              {isFailed ? 'Needs review' : 'Pending'}
                            </span>
                          </div>
                          <p className="font-body text-label-md text-light-on-surface dark:text-dark-on-surface mt-0.5 break-words">
                            {item.label}
                          </p>
                          <p className="font-mono text-[11px] text-light-on-surface-variant">
                            Saved at {formatSyncTime(item.createdAt)} · {item.method}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {isFailed && (
                            <button
                              type="button"
                              onClick={() => retryFailedMutation(item.id)}
                              disabled={isSyncing}
                              className="px-2.5 py-1 rounded-full bg-light-primary text-light-on-primary font-body text-[12px] cursor-pointer disabled:opacity-60"
                            >
                              Retry
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => discardQueuedMutation(item.id)}
                            disabled={isSyncing}
                            className="px-2.5 py-1 rounded-full border border-light-outline-variant text-light-error font-body text-[12px] cursor-pointer disabled:opacity-60"
                          >
                            Discard
                          </button>
                        </div>
                      </div>
                      {isFailed && item.lastError && (
                        <p className="font-body text-body-sm text-light-error dark:text-dark-error bg-white/60 dark:bg-black/20 rounded px-2 py-1">
                          {item.lastError}
                        </p>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* Footer */}
            <div className="px-gutter-lg py-gutter-sm border-t border-light-outline-variant dark:border-dark-outline-variant flex flex-wrap items-center justify-between gap-2 bg-light-surface-container-low/60 dark:bg-dark-surface-container-high/40">
              <button
                type="button"
                onClick={closeDrawer}
                className="px-gutter-md py-gutter-xs rounded-full border border-light-outline-variant font-body text-label-md cursor-pointer"
              >
                Close
              </button>
              <div className="flex items-center gap-2">
                {failedCount > 0 && (
                  <button
                    type="button"
                    onClick={retryAllFailedMutations}
                    disabled={isSyncing}
                    className="px-gutter-md py-gutter-xs rounded-full border border-light-error/40 text-light-error font-body text-label-md cursor-pointer disabled:opacity-60"
                  >
                    Retry all failed
                  </button>
                )}
                <button
                  type="button"
                  onClick={syncNow}
                  disabled={isSyncing}
                  className="px-gutter-lg py-gutter-xs rounded-full bg-light-primary text-light-on-primary font-body text-label-md cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-60"
                >
                  <span
                    className={`material-symbols-outlined text-[16px] ${isSyncing ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  >
                    sync
                  </span>
                  <span>{isSyncing ? 'Syncing…' : 'Sync now'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

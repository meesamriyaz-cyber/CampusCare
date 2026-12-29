import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useMobileCampus } from '../context/MobileCampusContext';

function formatShortTime(iso) {
  if (!iso) return 'Not synced yet';
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export default function OfflineSyncBanner({
  externalOpen = false,
  onExternalClose,
  modalOnly = false,
  topInset = 0,
}) {
  const {
    colors,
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
  } = useMobileCampus();

  const [internalOpen, setInternalOpen] = useState(false);

  const isOpen = externalOpen || internalOpen;
  const openModal = () => setInternalOpen(true);
  const closeModal = () => {
    setInternalOpen(false);
    if (typeof onExternalClose === 'function') onExternalClose();
  };

  const hasFailed = failedMutations.length > 0;
  const otherAccountsPending = Math.max(0, (devicePendingCount || 0) - (pendingCount || 0));

  const showBanner =
    !modalOnly &&
    (!isOnline || isSyncing || Boolean(syncPausedReason) || pendingCount > 0 || hasFailed);

  const bannerTheme = useMemo(() => {
    if (hasFailed || syncPausedReason) {
      return {
        bg: colors.errorBg,
        border: colors.error,
        fg: colors.errorText,
        icon: 'alert-circle-outline',
      };
    }
    if (!isOnline) {
      return {
        bg: colors.warningBg,
        border: colors.warning,
        fg: colors.warningText,
        icon: 'cloud-offline-outline',
      };
    }
    if (isSyncing) {
      return {
        bg: colors.successBg,
        border: colors.success,
        fg: colors.successText,
        icon: 'sync-outline',
      };
    }
    return {
      bg: colors.warningBg,
      border: colors.warning,
      fg: colors.warningText,
      icon: 'cloud-upload-outline',
    };
  }, [colors, hasFailed, isOnline, isSyncing, syncPausedReason]);

  const statusText = useMemo(() => {
    if (isSyncing) {
      return pendingCount > 0
        ? `Syncing ${pendingCount} change${pendingCount === 1 ? '' : 's'}…`
        : 'Syncing with school server…';
    }
    if (syncPausedReason) {
      return syncPausedReason;
    }
    if (hasFailed) {
      const failedCount = failedMutations.length;
      return `${failedCount} change${failedCount === 1 ? '' : 's'} need review`;
    }
    if (!isOnline) {
      return pendingCount > 0
        ? `Offline · ${pendingCount} queued locally`
        : 'Offline · showing saved records';
    }
    if (pendingCount > 0) {
      return `${pendingCount} change${pendingCount === 1 ? '' : 's'} waiting to sync`;
    }
    return 'All changes synced';
  }, [failedMutations.length, hasFailed, isOnline, isSyncing, pendingCount, syncPausedReason]);

  const connectionTone = isSyncing
    ? { bg: colors.successBg, fg: colors.successText, label: 'Syncing' }
    : isOnline
      ? { bg: colors.successBg, fg: colors.successText, label: 'Online' }
      : { bg: colors.warningBg, fg: colors.warningText, label: 'Offline' };

  return (
    <>
      {showBanner ? (
        <View
          style={[
            styles.banner,
            {
              backgroundColor: bannerTheme.bg,
              borderBottomColor: bannerTheme.border,
              paddingTop: topInset > 0 ? topInset + 6 : 8,
            },
          ]}
        >
          <View style={styles.bannerLeft}>
            {isSyncing ? (
              <ActivityIndicator size="small" color={bannerTheme.fg} />
            ) : (
              <Ionicons name={bannerTheme.icon} size={17} color={bannerTheme.fg} />
            )}
            <Text style={[styles.bannerText, { color: bannerTheme.fg }]} numberOfLines={2}>
              {statusText}
            </Text>
          </View>
          <View style={styles.bannerActions}>
            {isOnline && pendingCount > 0 && !isSyncing ? (
              <Pressable
                onPress={() => syncNow()}
                style={[styles.bannerBtn, { borderColor: bannerTheme.border }]}
                accessibilityLabel="Sync queued changes now"
              >
                <Text style={[styles.bannerBtnText, { color: bannerTheme.fg }]}>Sync</Text>
              </Pressable>
            ) : null}
            <Pressable
              onPress={openModal}
              style={[styles.bannerBtn, { borderColor: bannerTheme.border }]}
              accessibilityLabel="Open offline sync queue"
            >
              <Text style={[styles.bannerBtnText, { color: bannerTheme.fg }]}>Queue</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      <Modal
        visible={isOpen}
        transparent
        animationType="slide"
        onRequestClose={closeModal}
      >
        <View style={styles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={closeModal} />
          <View
            style={[
              styles.sheet,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <View style={[styles.sheetHeader, { borderBottomColor: colors.border }]}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[styles.sheetTitle, { color: colors.text }]}>Offline Sync Queue</Text>
                <Text style={[styles.sheetSub, { color: colors.textMuted }]}>
                  Last sync: {formatShortTime(lastSyncedAt)}
                </Text>
              </View>
              <View style={[styles.statusTag, { backgroundColor: connectionTone.bg }]}>
                <Text style={[styles.statusTagText, { color: connectionTone.fg }]}>
                  {connectionTone.label}
                </Text>
              </View>
              <Pressable
                onPress={closeModal}
                style={[styles.closeBtn, { borderColor: colors.border }]}
                accessibilityLabel="Close sync queue"
              >
                <Ionicons name="close" size={18} color={colors.text} />
              </Pressable>
            </View>

            <ScrollView
              style={styles.sheetScroll}
              contentContainerStyle={{ padding: 16, gap: 10 }}
            >
              {syncPausedReason ? (
                <View style={[styles.noticeBox, { backgroundColor: colors.errorBg }]}>
                  <Ionicons name="alert-circle-outline" size={16} color={colors.errorText} />
                  <Text style={[styles.noticeText, { color: colors.errorText }]}>
                    {syncPausedReason}
                  </Text>
                </View>
              ) : null}

              {otherAccountsPending > 0 ? (
                <View
                  style={[
                    styles.noticeBox,
                    { backgroundColor: colors.cardLow, borderWidth: 1, borderColor: colors.border },
                  ]}
                >
                  <Ionicons name="shield-checkmark-outline" size={16} color={colors.primary} />
                  <Text style={[styles.noticeText, { color: colors.textMuted }]}>
                    {otherAccountsPending} saved change{otherAccountsPending === 1 ? '' : 's'} belong
                    to another account on this device and stay isolated until that account signs in.
                  </Text>
                </View>
              ) : null}

              {outboxItems.length === 0 ? (
                <View style={styles.emptyBox}>
                  <Ionicons name="checkmark-circle-outline" size={34} color={colors.success} />
                  <Text style={[styles.emptyTitle, { color: colors.text }]}>
                    All caught up
                  </Text>
                  <Text style={[styles.emptySub, { color: colors.textMuted }]}>
                    {isOnline
                      ? 'Changes you make offline are saved here and synced automatically when the connection returns.'
                      : 'You are offline. Edits to attendance, grades, fees, leave, messages, and settings will queue here automatically.'}
                  </Text>
                </View>
              ) : (
                outboxItems.map((item, idx) => {
                  const isFailed = item.status === 'failed';
                  return (
                    <View
                      key={item.id || `${idx}-${item.createdAt}`}
                      style={[
                        styles.queueItem,
                        {
                          backgroundColor: isFailed ? colors.errorBg : colors.cardLow,
                          borderColor: isFailed ? colors.error : colors.border,
                        },
                      ]}
                    >
                      <View style={styles.queueItemTop}>
                        <Text
                          style={[
                            styles.queueCategory,
                            { color: isFailed ? colors.errorText : colors.primary },
                          ]}
                        >
                          #{idx + 1} · {item.category || 'Workspace'}
                        </Text>
                        <Text
                          style={[
                            styles.queueStatus,
                            { color: isFailed ? colors.errorText : colors.warningText },
                          ]}
                        >
                          {isFailed ? 'Needs review' : 'Pending'}
                        </Text>
                      </View>
                      <Text
                        style={[
                          styles.queueLabel,
                          { color: isFailed ? colors.errorText : colors.text },
                        ]}
                      >
                        {item.label || 'Queued update'}
                      </Text>
                      <Text
                        style={[
                          styles.queueMeta,
                          { color: isFailed ? colors.errorText : colors.textMuted },
                        ]}
                      >
                        Saved {formatShortTime(item.createdAt)}
                        {item.attempts > 0 ? ` · Attempt ${item.attempts}` : ''}
                      </Text>
                      {item.lastError ? (
                        <Text style={[styles.queueError, { color: colors.errorText }]}>
                          {item.lastError}
                        </Text>
                      ) : null}
                      <View style={styles.queueActions}>
                        {isFailed ? (
                          <Pressable
                            onPress={() => retryFailedMutation(item.id)}
                            disabled={!isOnline || isSyncing}
                            style={[
                              styles.itemBtn,
                              {
                                backgroundColor: colors.primary,
                                opacity: !isOnline || isSyncing ? 0.5 : 1,
                              },
                            ]}
                          >
                            <Ionicons name="refresh-outline" size={14} color={colors.onPrimary} />
                            <Text style={[styles.itemBtnText, { color: colors.onPrimary }]}>
                              Retry
                            </Text>
                          </Pressable>
                        ) : null}
                        <Pressable
                          onPress={() => discardQueuedMutation(item.id)}
                          disabled={isSyncing}
                          style={[
                            styles.itemBtn,
                            {
                              borderWidth: 1,
                              borderColor: isFailed ? colors.error : colors.border,
                              backgroundColor: colors.card,
                              opacity: isSyncing ? 0.5 : 1,
                            },
                          ]}
                        >
                          <Ionicons
                            name="trash-outline"
                            size={14}
                            color={isFailed ? colors.error : colors.textMuted}
                          />
                          <Text
                            style={[
                              styles.itemBtnText,
                              { color: isFailed ? colors.error : colors.textMuted },
                            ]}
                          >
                            Discard
                          </Text>
                        </Pressable>
                      </View>
                    </View>
                  );
                })
              )}
            </ScrollView>

            <View style={[styles.sheetFooter, { borderTopColor: colors.border }]}>
              {hasFailed ? (
                <Pressable
                  onPress={() => retryAllFailedMutations()}
                  disabled={!isOnline || isSyncing}
                  style={[
                    styles.footerBtn,
                    {
                      borderWidth: 1,
                      borderColor: colors.error,
                      backgroundColor: colors.errorBg,
                      opacity: !isOnline || isSyncing ? 0.5 : 1,
                    },
                  ]}
                >
                  <Text style={[styles.footerBtnText, { color: colors.errorText }]}>
                    Retry failed ({failedMutations.length})
                  </Text>
                </Pressable>
              ) : null}
              <Pressable
                onPress={() => syncNow()}
                disabled={!isOnline || isSyncing || pendingCount === 0}
                style={[
                  styles.footerBtn,
                  {
                    backgroundColor: colors.primary,
                    opacity: !isOnline || isSyncing || pendingCount === 0 ? 0.5 : 1,
                  },
                ]}
              >
                <Ionicons
                  name="sync-outline"
                  size={16}
                  color={colors.onPrimary}
                />
                <Text style={[styles.footerBtnText, { color: colors.onPrimary }]}>
                  {isSyncing ? 'Syncing…' : 'Sync now'}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingBottom: 8,
    borderBottomWidth: 1,
    gap: 10,
  },
  bannerLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  bannerText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '600',
    lineHeight: 16,
  },
  bannerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  bannerBtn: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  bannerBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    maxHeight: '80%',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderWidth: 1,
    borderBottomWidth: 0,
    overflow: 'hidden',
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    gap: 10,
  },
  sheetTitle: {
    fontSize: 17,
    fontWeight: '700',
  },
  sheetSub: {
    fontSize: 12,
  },
  statusTag: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
  },
  statusTagText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetScroll: {
    flexGrow: 0,
  },
  noticeBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    padding: 12,
    borderRadius: 10,
  },
  noticeText: {
    flex: 1,
    fontSize: 12.5,
    lineHeight: 17,
  },
  emptyBox: {
    alignItems: 'center',
    paddingVertical: 28,
    paddingHorizontal: 16,
    gap: 8,
  },
  emptyTitle: {
    fontSize: 15.5,
    fontWeight: '700',
  },
  emptySub: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
  },
  queueItem: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    gap: 5,
  },
  queueItemTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  queueCategory: {
    fontSize: 11.5,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  queueStatus: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  queueLabel: {
    fontSize: 14,
    fontWeight: '600',
  },
  queueMeta: {
    fontSize: 11.5,
  },
  queueError: {
    fontSize: 12,
    lineHeight: 16,
    marginTop: 2,
  },
  queueActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 6,
  },
  itemBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
  },
  itemBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  sheetFooter: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderTopWidth: 1,
  },
  footerBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 44,
    borderRadius: 10,
    paddingHorizontal: 14,
  },
  footerBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
  },
});

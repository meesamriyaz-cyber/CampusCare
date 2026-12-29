import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useMobileCampus } from '../../src/context/MobileCampusContext';
import {
  ActionButton,
  Badge,
  Card,
  ConfirmModal,
  EmptyState,
} from '../../src/components/UI';
import OfflineSyncBanner from '../../src/components/OfflineSyncBanner';
import { getInitials } from '../../src/lib/format';
import {
  buildSchoolPortalUrl,
  PROVIDER_EMAIL,
  PROVIDER_NAME,
} from '../../src/providerConfig';

function toneForStatus(status) {
  const s = String(status || '').toLowerCase();
  if (s === 'approved' || s === 'verified' || s === 'on schedule') return 'success';
  if (s === 'declined') return 'error';
  if (s === 'pending' || s === 'open') return 'warning';
  return 'neutral';
}

export default function MoreScreen() {
  const params = useLocalSearchParams();
  const {
    role,
    currentUser,
    activeSchool,
    colors,
    darkMode,
    toggleDarkMode,
    refreshing,
    busy,
    showToast,
    wsConnected,
    lastWsEvent,
    isOnline,
    pendingCount,
    failedMutations,
    aiChatEnabled,
    transportEnabled,
    accountingEnabled,
    careItems,
    leaveRequests,
    conversations,
    contacts,
    refreshWorkspace,
    refreshConversations,
    decideLeaveRequest,
    withdrawLeaveRequest,
    fetchThread,
    sendMessage,
    startConversation,
    markThreadRead,
    askHelpAssistant,
    logout,
  } = useMobileCampus();

  const sections = useMemo(() => {
    const base = [{ key: 'messages', label: 'Messages' }];
    if (role !== 'student') {
      base.push({ key: 'care', label: 'Care & Gate' });
    }
    base.push({ key: 'leave', label: 'Leave' });
    if (aiChatEnabled) base.push({ key: 'help', label: 'Help Chat' });
    return base;
  }, [aiChatEnabled, role]);

  const [activeTab, setActiveTab] = useState('messages');
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [withdrawTarget, setWithdrawTarget] = useState(null);
  const [syncQueueOpen, setSyncQueueOpen] = useState(false);

  // Messaging state
  const [activeConversation, setActiveConversation] = useState(null);
  const [threadMessages, setThreadMessages] = useState([]);
  const [loadingThread, setLoadingThread] = useState(false);
  const [draftMsg, setDraftMsg] = useState('');
  const [showContacts, setShowContacts] = useState(false);

  // Optional Help Chat state
  const [chatHistory, setChatHistory] = useState([]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState('');

  const allowedSections = useMemo(
    () =>
      role === 'faculty' && Array.isArray(currentUser?.assignedSections)
        ? currentUser.assignedSections.filter((s) => s === '10b' || s === '11a')
        : [],
    [currentUser?.assignedSections, role]
  );

  // Apply deep-link ?tab=messages|care|leave|help
  useEffect(() => {
    const target = String(params?.tab || '').toLowerCase();
    if (target && sections.some((s) => s.key === target)) {
      setActiveTab(target);
      if (target !== 'messages') {
        setActiveConversation(null);
        setThreadMessages([]);
      }
    }
  }, [params?.tab, sections]);

  // Live-append incoming WebSocket messages into the currently open thread
  useEffect(() => {
    if (
      !lastWsEvent ||
      lastWsEvent.type !== 'message:created' ||
      !activeConversation?.id ||
      lastWsEvent.conversationId !== activeConversation.id ||
      !lastWsEvent.message
    ) {
      return;
    }
    const incoming = lastWsEvent.message;
    setThreadMessages((prev) => {
      const matchIdx = prev.findIndex(
        (m) =>
          (incoming.id && m.id === incoming.id) ||
          (incoming.clientMsgId && m.clientMsgId === incoming.clientMsgId)
      );
      if (matchIdx >= 0) {
        const next = [...prev];
        next[matchIdx] = incoming;
        return next;
      }
      return [...prev, incoming];
    });
    if (incoming.senderId !== currentUser?.id) {
      markThreadRead(activeConversation.id);
    }
  }, [activeConversation?.id, currentUser?.id, lastWsEvent, markThreadRead]);

  const canDecideLeaveItem = (lv) => {
    if (!lv || String(lv.status || '').toLowerCase() !== 'pending') return false;
    if (lv.applicantId && lv.applicantId === currentUser?.id) return false;
    if (role === 'admin' || role === 'school_admin') return true;
    if (role === 'faculty') {
      return lv.type === 'student' && Boolean(lv.section && allowedSections.includes(lv.section));
    }
    return false;
  };

  const quickLinks = useMemo(() => {
    const items = [];
    if (transportEnabled && role !== 'student') {
      items.push({ label: 'Fleet GPS', icon: 'bus-outline', route: '/(tabs)/transport' });
    }
    if (role === 'admin') {
      items.push({ label: 'Schedule', icon: 'calendar-outline', route: '/(tabs)/schedule' });
      items.push({ label: 'Gradebook', icon: 'school-outline', route: '/(tabs)/grades' });
    } else if (role === 'faculty') {
      items.push({ label: 'My Students', icon: 'people-outline', route: '/(tabs)/students' });
    } else if (role === 'parent' || role === 'student') {
      items.push({ label: 'Request Leave', icon: 'document-text-outline', route: '/(tabs)/roll' });
    }
    return items.slice(0, 3);
  }, [role, transportEnabled]);

  const openThread = async (conv) => {
    setActiveConversation(conv);
    setShowContacts(false);
    setLoadingThread(true);
    try {
      const res = await fetchThread(conv.id);
      const msgs = Array.isArray(res?.messages) ? res.messages : [];
      setThreadMessages(msgs);
      await markThreadRead(conv.id);
    } catch (err) {
      showToast(err?.message || 'Unable to load conversation.');
    } finally {
      setLoadingThread(false);
    }
  };

  const handleSendMessage = async () => {
    const body = draftMsg.trim();
    if (!body || !activeConversation?.id) return;
    setDraftMsg('');
    try {
      const res = await sendMessage(activeConversation.id, body);
      if (res?.message) {
        setThreadMessages((prev) => {
          const exists = prev.some((m) => res.message.id && m.id === res.message.id);
          return exists ? prev : [...prev, res.message];
        });
      } else {
        const refreshed = await fetchThread(activeConversation.id);
        setThreadMessages(Array.isArray(refreshed?.messages) ? refreshed.messages : []);
      }
    } catch (err) {
      setDraftMsg(body);
      showToast(err?.message || 'Failed to send message.');
    }
  };

  const handleStartDirect = async (contact) => {
    try {
      const res = await startConversation([contact.id], '');
      const conv = res?.conversation;
      if (conv) {
        await openThread(conv);
      }
    } catch (err) {
      showToast(err?.message || 'Unable to start conversation.');
    }
  };

  const handleAskHelp = async () => {
    const text = chatInput.trim();
    if (!text || chatLoading) return;
    setChatError('');
    setChatInput('');
    const userMsg = { role: 'user', text };
    const nextHistory = [...chatHistory, userMsg];
    setChatHistory(nextHistory);
    setChatLoading(true);
    try {
      const res = await askHelpAssistant(text, nextHistory, 'more');
      const reply = String(res?.reply || '').trim();
      setChatHistory((prev) => [
        ...prev,
        { role: 'assistant', text: reply || 'I could not generate a response right now.' },
      ]);
    } catch (err) {
      setChatError(err?.message || 'Help assistant is temporarily unavailable.');
    } finally {
      setChatLoading(false);
    }
  };

  const handleRefresh = async () => {
    await Promise.all([refreshWorkspace(), refreshConversations()]);
  };

  const renderSettingsFooter = () => (
    <Card colors={colors} style={{ marginTop: 8 }}>
      <Text style={[styles.sectionTitle, { color: colors.text }]}>Account &amp; preferences</Text>
      <View style={styles.between}>
        <View>
          <Text style={[styles.itemTitle, { color: colors.text }]}>
            {currentUser?.name || 'Account'}
          </Text>
          <Text style={[styles.metaText, { color: colors.textMuted }]}>
            {String(role || '').replace('_', ' ').toUpperCase()} · {currentUser?.email || ''}
          </Text>
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
        <ActionButton
          label={darkMode ? 'Light mode' : 'Dark mode'}
          icon={darkMode ? 'sunny-outline' : 'moon-outline'}
          variant="outline"
          colors={colors}
          style={{ flex: 1, minHeight: 42 }}
          onPress={toggleDarkMode}
        />
        <ActionButton
          label="Refresh"
          icon="refresh-outline"
          variant="outline"
          colors={colors}
          style={{ flex: 1, minHeight: 42 }}
          onPress={handleRefresh}
        />
      </View>
      <Pressable
        onPress={() => setSyncQueueOpen(true)}
        style={[
          styles.syncRow,
          { backgroundColor: colors.cardLow, borderColor: colors.border },
        ]}
      >
        <Ionicons
          name={isOnline ? 'cloud-done-outline' : 'cloud-offline-outline'}
          size={18}
          color={
            failedMutations.length > 0
              ? colors.error
              : !isOnline || pendingCount > 0
                ? colors.warning
                : colors.primary
          }
        />
        <View style={{ flex: 1 }}>
          <Text style={[styles.itemTitle, { color: colors.text, fontSize: 13.5 }]}>
            Offline sync queue
          </Text>
          <Text style={[styles.metaText, { color: colors.textMuted, fontSize: 11.5 }]}>
            {failedMutations.length > 0
              ? `${failedMutations.length} change${failedMutations.length === 1 ? '' : 's'} need review`
              : pendingCount > 0
                ? `${pendingCount} pending change${pendingCount === 1 ? '' : 's'} saved locally`
                : isOnline
                  ? 'All changes synced'
                  : 'Offline · saving changes locally'}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
      </Pressable>
      {accountingEnabled && (role === 'admin' || role === 'finance') ? (
        <ActionButton
          label="Open Accounts & GST (Web)"
          icon="open-outline"
          variant="outline"
          colors={colors}
          style={{ minHeight: 42 }}
          onPress={() =>
            Linking.openURL(buildSchoolPortalUrl(activeSchool?.id)).catch(() => {
              showToast('Unable to open web portal.');
            })
          }
        />
      ) : null}
      <ActionButton
        label="Sign out"
        icon="log-out-outline"
        variant="danger"
        colors={colors}
        style={{ minHeight: 44 }}
        onPress={() => setConfirmLogout(true)}
      />
      <Pressable
        onPress={() => Linking.openURL(`mailto:${PROVIDER_EMAIL}`).catch(() => {})}
        style={{ paddingTop: 4 }}
      >
        <Text style={[styles.metaText, { color: colors.textMuted, textAlign: 'center', fontSize: 11.5 }]}>
          {PROVIDER_NAME} · {PROVIDER_EMAIL}
        </Text>
      </Pressable>
    </Card>
  );

  // Active conversation thread view
  if (activeTab === 'messages' && activeConversation) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top']}>
        <View style={[styles.header, { borderBottomColor: colors.border }]}>
          <Pressable
            onPress={() => {
              setActiveConversation(null);
              setThreadMessages([]);
            }}
            style={[styles.backBtn, { backgroundColor: colors.card, borderColor: colors.border }]}
            accessibilityLabel="Back to conversations"
          >
            <Ionicons name="arrow-back" size={20} color={colors.text} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={[styles.threadTitle, { color: colors.text }]} numberOfLines={1}>
              {activeConversation.title || 'Conversation'}
            </Text>
            <Text style={[styles.headerSub, { color: colors.textMuted }]}>
              {!isOnline
                ? 'Offline · messages queue locally'
                : wsConnected
                  ? 'Live connected'
                  : 'Syncing over HTTPS'}
            </Text>
          </View>
        </View>

        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
        >
          <ScrollView contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 16 }}>
            {loadingThread ? (
              <ActivityIndicator size="small" color={colors.primary} style={{ marginTop: 24 }} />
            ) : threadMessages.length === 0 ? (
              <EmptyState
                icon="chatbubble-ellipses-outline"
                title="No messages yet"
                subtitle="Send a note to start this conversation."
                colors={colors}
              />
            ) : (
              threadMessages.map((msg, idx) => {
                const mine = msg.senderId === currentUser?.id;
                return (
                  <View
                    key={msg.id || msg.clientMsgId || idx}
                    style={[
                      styles.bubble,
                      mine
                        ? { alignSelf: 'flex-end', backgroundColor: colors.primary }
                        : {
                            alignSelf: 'flex-start',
                            backgroundColor: colors.card,
                            borderWidth: 1,
                            borderColor: colors.border,
                          },
                    ]}
                  >
                    {!mine && msg.senderName ? (
                      <Text style={[styles.bubbleSender, { color: colors.primary }]}>
                        {msg.senderName}
                      </Text>
                    ) : null}
                    <Text
                      style={[
                        styles.bubbleText,
                        { color: mine ? '#FFFFFF' : colors.text },
                      ]}
                    >
                      {msg.body}
                    </Text>
                    {msg.offlineQueued ? (
                      <View style={styles.queuedMeta}>
                        <Ionicons
                          name="time-outline"
                          size={11}
                          color={mine ? 'rgba(255,255,255,0.85)' : colors.warningText}
                        />
                        <Text
                          style={[
                            styles.queuedMetaText,
                            { color: mine ? 'rgba(255,255,255,0.85)' : colors.warningText },
                          ]}
                        >
                          Queued offline
                        </Text>
                      </View>
                    ) : null}
                  </View>
                );
              })
            )}
          </ScrollView>

          <View
            style={[
              styles.composer,
              { backgroundColor: colors.card, borderTopColor: colors.border },
            ]}
          >
            <TextInput
              value={draftMsg}
              onChangeText={setDraftMsg}
              placeholder="Write a message…"
              placeholderTextColor={colors.textMuted}
              style={[
                styles.input,
                {
                  flex: 1,
                  backgroundColor: colors.cardLow,
                  borderColor: colors.border,
                  color: colors.text,
                },
              ]}
            />
            <Pressable
              onPress={handleSendMessage}
              style={[styles.sendBtn, { backgroundColor: colors.primary }]}
              accessibilityLabel="Send message"
            >
              <Ionicons name="send" size={18} color="#FFFFFF" />
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top']}>
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.headerTitle, { color: colors.text }]}>Inbox &amp; More</Text>
          <Text style={[styles.headerSub, { color: colors.textMuted }]}>
            Messages, care log, leave &amp; tools
          </Text>
        </View>
        {activeTab === 'messages' ? (
          <Badge
            label={wsConnected ? 'Live' : 'Sync'}
            tone={wsConnected ? 'success' : 'neutral'}
            colors={colors}
          />
        ) : null}
      </View>

      <View style={[styles.tabBar, { borderBottomColor: colors.border }]}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}
        >
          {sections.map((sec) => {
            const active = activeTab === sec.key;
            return (
              <Pressable
                key={sec.key}
                onPress={() => setActiveTab(sec.key)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? colors.primary : colors.card,
                    borderColor: active ? colors.primary : colors.border,
                  },
                ]}
              >
                <Text style={[styles.chipText, { color: active ? '#FFFFFF' : colors.text }]}>
                  {sec.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 32 }}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              tintColor={colors.primary}
              colors={[colors.primary]}
            />
          }
        >
          {quickLinks.length > 0 ? (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {quickLinks.map((ql) => (
                <ActionButton
                  key={ql.route}
                  label={ql.label}
                  icon={ql.icon}
                  variant="outline"
                  colors={colors}
                  style={{ flex: 1, minHeight: 42 }}
                  onPress={() => router.push(ql.route)}
                />
              ))}
            </View>
          ) : null}

          {/* Messages Tab */}
          {activeTab === 'messages' ? (
            <>
              <View style={styles.between}>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>
                  Conversations ({conversations.length})
                </Text>
                <ActionButton
                  label={showContacts ? 'Close' : 'New chat'}
                  icon={showContacts ? 'close-outline' : 'add-outline'}
                  variant="outline"
                  colors={colors}
                  onPress={() => setShowContacts((v) => !v)}
                  style={{ minHeight: 38, paddingHorizontal: 12 }}
                />
              </View>

              {showContacts ? (
                <Card colors={colors}>
                  <Text style={[styles.itemTitle, { color: colors.text }]}>Start a message</Text>
                  {contacts.length === 0 ? (
                    <Text style={[styles.metaText, { color: colors.textMuted }]}>
                      No contacts available for your role.
                    </Text>
                  ) : (
                    contacts.map((c, idx) => (
                      <Pressable
                        key={c.id}
                        onPress={() => handleStartDirect(c)}
                        style={[
                          styles.convRow,
                          idx > 0 && {
                            borderTopWidth: 1,
                            borderTopColor: colors.border,
                            paddingTop: 10,
                          },
                        ]}
                      >
                        <View style={[styles.avatar, { backgroundColor: colors.cardLow }]}>
                          <Text style={[styles.avatarText, { color: colors.primary }]}>
                            {getInitials(c.name)}
                          </Text>
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={[styles.itemTitle, { color: colors.text }]}>{c.name}</Text>
                          <Text style={[styles.metaText, { color: colors.textMuted }]}>
                            {String(c.role || '').replace('_', ' ')}
                          </Text>
                        </View>
                        <Ionicons name="chatbubble-outline" size={18} color={colors.primary} />
                      </Pressable>
                    ))
                  )}
                </Card>
              ) : null}

              {conversations.length === 0 ? (
                <Card colors={colors}>
                  <EmptyState
                    icon="chatbubbles-outline"
                    title="No conversations yet"
                    subtitle="Tap New chat to message school staff or parents."
                    colors={colors}
                  />
                </Card>
              ) : (
                conversations.map((conv) => (
                  <Pressable key={conv.id} onPress={() => openThread(conv)}>
                    <Card colors={colors} style={{ padding: 14 }}>
                      <View style={styles.convRow}>
                        <View style={[styles.avatar, { backgroundColor: colors.cardLow }]}>
                          <Text style={[styles.avatarText, { color: colors.primary }]}>
                            {getInitials(conv.title)}
                          </Text>
                        </View>
                        <View style={{ flex: 1, gap: 2 }}>
                          <Text
                            style={[styles.itemTitle, { color: colors.text }]}
                            numberOfLines={1}
                          >
                            {conv.title}
                          </Text>
                          <Text
                            style={[styles.metaText, { color: colors.textMuted }]}
                            numberOfLines={1}
                          >
                            {conv.lastMessageText || 'No messages yet'}
                          </Text>
                        </View>
                        {conv.unreadCount > 0 ? (
                          <View style={[styles.unreadPill, { backgroundColor: colors.secondary }]}>
                            <Text style={styles.unreadText}>{conv.unreadCount}</Text>
                          </View>
                        ) : (
                          <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
                        )}
                      </View>
                    </Card>
                  </Pressable>
                ))
              )}
            </>
          ) : null}

          {/* Care & Gate Tab */}
          {activeTab === 'care' ? (
            careItems.length === 0 ? (
              <Card colors={colors}>
                <EmptyState
                  icon="shield-checkmark-outline"
                  title="No care or gate notes"
                  subtitle="Bus updates, clinic notes, and gate passes appear here."
                  colors={colors}
                />
              </Card>
            ) : (
              careItems.map((item) => (
                <Card key={item.id} colors={colors}>
                  <View style={styles.between}>
                    <Badge label={item.category || 'Care'} colors={colors} />
                    <Badge
                      label={item.status || 'Open'}
                      tone={toneForStatus(item.status)}
                      colors={colors}
                    />
                  </View>
                  <Text style={[styles.itemTitle, { color: colors.text }]}>{item.title}</Text>
                  <Text style={[styles.metaText, { color: colors.textMuted }]}>
                    {item.subtitle}
                  </Text>
                  {item.timestamp ? (
                    <Text style={[styles.metaText, { color: colors.textMuted, fontSize: 11.5 }]}>
                      {item.timestamp}
                    </Text>
                  ) : null}
                </Card>
              ))
            )
          ) : null}

          {/* Leave Tab */}
          {activeTab === 'leave' ? (
            leaveRequests.length === 0 ? (
              <Card colors={colors}>
                <EmptyState
                  icon="document-text-outline"
                  title="No leave requests"
                  subtitle="Requests submitted by parents, students, or staff appear here."
                  colors={colors}
                />
              </Card>
            ) : (
              leaveRequests.map((lv) => {
                const isPending = String(lv.status || '').toLowerCase() === 'pending';
                const canWithdraw =
                  isPending &&
                  (lv.applicantId === currentUser?.id || role === 'parent' || role === 'student');
                const canDecide = canDecideLeaveItem(lv);
                return (
                  <Card key={lv.id} colors={colors}>
                    <View style={styles.between}>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.itemTitle, { color: colors.text }]}>
                          {lv.applicantName} · {lv.category}
                        </Text>
                        <Text style={[styles.metaText, { color: colors.textMuted }]}>
                          {lv.dateRange}
                        </Text>
                      </View>
                      <Badge
                        label={lv.status || 'Pending'}
                        tone={toneForStatus(lv.status)}
                        colors={colors}
                      />
                    </View>
                    <Text style={[styles.metaText, { color: colors.textMuted }]}>{lv.reason}</Text>
                    {lv.decisionNote ? (
                      <Text style={[styles.metaText, { color: colors.primary, fontWeight: '600' }]}>
                        Note: {lv.decisionNote}
                      </Text>
                    ) : null}
                    {canDecide ? (
                      <View style={{ flexDirection: 'row', gap: 8 }}>
                        <ActionButton
                          label="Approve"
                          icon="checkmark-outline"
                          disabled={busy}
                          colors={colors}
                          style={{ flex: 1, minHeight: 40 }}
                          onPress={() => decideLeaveRequest(lv.id, 'Approved', 'Approved via mobile')}
                        />
                        <ActionButton
                          label="Decline"
                          variant="outline"
                          disabled={busy}
                          colors={colors}
                          style={{ flex: 1, minHeight: 40 }}
                          onPress={() => decideLeaveRequest(lv.id, 'Declined', 'Please contact office')}
                        />
                      </View>
                    ) : null}
                    {canWithdraw ? (
                      <ActionButton
                        label="Withdraw"
                        icon="trash-outline"
                        variant="outline"
                        disabled={busy}
                        colors={colors}
                        style={{ minHeight: 40, alignSelf: 'flex-start' }}
                        onPress={() => setWithdrawTarget(lv)}
                      />
                    ) : null}
                  </Card>
                );
              })
            )
          ) : null}

          {/* Optional Help Chat Tab */}
          {activeTab === 'help' && aiChatEnabled ? (
            <Card colors={colors}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>
                App Navigation Helper
              </Text>
              <Text style={[styles.metaText, { color: colors.textMuted }]}>
                Ask where to mark attendance, submit UTR references, or share fee receipts.
              </Text>

              {chatError ? (
                <View style={[styles.errBox, { backgroundColor: colors.errorBg }]}>
                  <Text style={{ color: colors.errorText, fontSize: 12.5 }}>{chatError}</Text>
                </View>
              ) : null}

              <View style={{ gap: 8, marginVertical: 4 }}>
                {chatHistory.length === 0 ? (
                  <Text
                    style={[styles.metaText, { color: colors.textMuted, fontStyle: 'italic' }]}
                  >
                    Try: &quot;Where do I view report cards or submit a UTR reference?&quot;
                  </Text>
                ) : (
                  chatHistory.map((m, i) => (
                    <View
                      key={i}
                      style={[
                        styles.bubble,
                        m.role === 'user'
                          ? { alignSelf: 'flex-end', backgroundColor: colors.primary }
                          : {
                              alignSelf: 'flex-start',
                              backgroundColor: colors.cardLow,
                              borderWidth: 1,
                              borderColor: colors.border,
                            },
                      ]}
                    >
                      <Text
                        style={[
                          styles.bubbleText,
                          { color: m.role === 'user' ? '#FFFFFF' : colors.text },
                        ]}
                      >
                        {m.text}
                      </Text>
                    </View>
                  ))
                )}
                {chatLoading ? (
                  <ActivityIndicator
                    size="small"
                    color={colors.primary}
                    style={{ alignSelf: 'flex-start' }}
                  />
                ) : null}
              </View>

              <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                <TextInput
                  value={chatInput}
                  onChangeText={setChatInput}
                  placeholder="Ask about app features…"
                  placeholderTextColor={colors.textMuted}
                  style={[
                    styles.input,
                    {
                      flex: 1,
                      backgroundColor: colors.cardLow,
                      borderColor: colors.border,
                      color: colors.text,
                    },
                  ]}
                />
                <Pressable
                  onPress={handleAskHelp}
                  disabled={chatLoading}
                  style={[
                    styles.sendBtn,
                    { backgroundColor: colors.primary, opacity: chatLoading ? 0.6 : 1 },
                  ]}
                  accessibilityLabel="Send help question"
                >
                  <Ionicons name="send" size={18} color="#FFFFFF" />
                </Pressable>
              </View>
            </Card>
          ) : null}

          {renderSettingsFooter()}
        </ScrollView>
      </KeyboardAvoidingView>

      <ConfirmModal
        visible={confirmLogout}
        title="Sign out of SkoolDesk?"
        message="You will need to sign in again to access school records on this device."
        confirmLabel="Sign out"
        colors={colors}
        onCancel={() => setConfirmLogout(false)}
        onConfirm={async () => {
          setConfirmLogout(false);
          await logout();
        }}
      />

      <ConfirmModal
        visible={Boolean(withdrawTarget)}
        title="Withdraw leave request?"
        message={`Remove the ${withdrawTarget?.category || ''} request for ${withdrawTarget?.dateRange || ''}?`}
        confirmLabel="Withdraw"
        colors={colors}
        onCancel={() => setWithdrawTarget(null)}
        onConfirm={async () => {
          const target = withdrawTarget;
          setWithdrawTarget(null);
          if (target?.id) {
            await withdrawLeaveRequest(target.id).catch(() => {});
          }
        }}
      />
      <OfflineSyncBanner
        modalOnly
        externalOpen={syncQueueOpen}
        onExternalClose={() => setSyncQueueOpen(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    gap: 10,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '700',
  },
  threadTitle: {
    fontSize: 17,
    fontWeight: '700',
  },
  headerSub: {
    fontSize: 12.5,
  },
  backBtn: {
    width: 44,
    height: 44,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabBar: {
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '600',
  },
  between: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  itemTitle: {
    fontSize: 14.5,
    fontWeight: '700',
  },
  metaText: {
    fontSize: 12.5,
    lineHeight: 18,
  },
  convRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 13,
    fontWeight: '700',
  },
  unreadPill: {
    minWidth: 22,
    height: 22,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  unreadText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  bubble: {
    maxWidth: '82%',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 3,
  },
  bubbleSender: {
    fontSize: 11,
    fontWeight: '700',
  },
  bubbleText: {
    fontSize: 14,
    lineHeight: 20,
  },
  composer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderTopWidth: 1,
  },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14,
  },
  sendBtn: {
    width: 46,
    height: 46,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errBox: {
    padding: 10,
    borderRadius: 10,
  },
  syncRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  queuedMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
    alignSelf: 'flex-end',
  },
  queuedMetaText: {
    fontSize: 10.5,
    fontWeight: '600',
  },
});

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getInitials, ROLE_META } from '../data/campusData';
import { useCampus } from '../context/CampusContext';

const SCOPE_HINTS = {
  school_admin: 'You can message any active staff member, student, or parent in this school.',
  admin: 'You can message any active staff member, student, or parent in this school.',
  faculty: 'You can message school staff, plus students and parents in your assigned sections.',
  finance: 'You can message school staff and parents regarding fees, receipts, and challans.',
  parent: 'You can message school admin, principal, accounts, and teachers of your child’s class.',
  student: 'You can message school admin, principal, and teachers assigned to your class.',
};

function formatMessageTime(iso) {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export function MessagesView() {
  const queryClient = useQueryClient();
  const {
    schoolId,
    activeSchool,
    currentUser,
    role,
    conversations,
    messageContacts,
    wsConnected,
    onlineUserIds,
    activeConversationId,
    setActiveConversationId,
    fetchConversationMessages,
    createConversation,
    sendMessage,
    markConversationRead,
    isLoadingConversations,
    isLoadingContacts,
    isOnline,
    showToast,
  } = useCampus();

  const [search, setSearch] = useState('');
  const [composerText, setComposerText] = useState('');
  const [sending, setSending] = useState(false);
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [selectedRecipientIds, setSelectedRecipientIds] = useState([]);
  const [groupTitle, setGroupTitle] = useState('');
  const [creatingThread, setCreatingThread] = useState(false);
  const [mobileShowThread, setMobileShowThread] = useState(false);
  const messagesEndRef = useRef(null);

  const onlineSet = useMemo(() => new Set(onlineUserIds || []), [onlineUserIds]);

  // Select first thread automatically on desktop if none selected
  useEffect(() => {
    if (!activeConversationId && conversations.length > 0 && window.innerWidth >= 768) {
      setActiveConversationId(conversations[0].id);
    }
  }, [activeConversationId, conversations, setActiveConversationId]);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConversationId) || null,
    [activeConversationId, conversations]
  );

  const threadQueryKey = [
    'messages',
    schoolId,
    currentUser?.id || 'anon',
    'thread',
    activeConversationId || 'none',
  ];

  const threadQuery = useQuery({
    queryKey: threadQueryKey,
    queryFn: () => fetchConversationMessages(activeConversationId),
    enabled: Boolean(activeConversationId && currentUser?.id),
    staleTime: 10 * 1000,
  });

  const messages = threadQuery.data?.messages || [];

  // Mark conversation as read when opened or when new incoming message arrives
  useEffect(() => {
    if (!activeConversationId || !currentUser?.id) return;
    const hasUnread = messages.some(
      (m) => m.senderId !== currentUser.id && !(m.readBy || []).includes(currentUser.id)
    );
    if (hasUnread || (activeConversation?.unreadCount || 0) > 0) {
      markConversationRead(activeConversationId);
    }
  }, [activeConversation?.unreadCount, activeConversationId, currentUser?.id, markConversationRead, messages]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, activeConversationId]);

  const filteredConversations = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter(
      (c) =>
        String(c.title || '').toLowerCase().includes(q) ||
        String(c.lastMessageText || '').toLowerCase().includes(q) ||
        (c.participants || []).some((p) => String(p.name || '').toLowerCase().includes(q))
    );
  }, [conversations, search]);

  const canCreateGroup = ['school_admin', 'admin', 'faculty', 'finance'].includes(role);

  const handleOpenConversation = (convId) => {
    setActiveConversationId(convId);
    setMobileShowThread(true);
  };

  const handleToggleRecipient = (id) => {
    if (!canCreateGroup) {
      setSelectedRecipientIds([id]);
      return;
    }
    setSelectedRecipientIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleStartConversation = async (e) => {
    e.preventDefault();
    if (selectedRecipientIds.length === 0) {
      showToast('Select at least one school member to start messaging.');
      return;
    }
    setCreatingThread(true);
    try {
      const isGroup = selectedRecipientIds.length > 1;
      await createConversation({
        recipientIds: selectedRecipientIds,
        title: isGroup ? groupTitle.trim() : '',
        type: isGroup ? 'group' : 'direct',
      });
      setNewChatOpen(false);
      setSelectedRecipientIds([]);
      setGroupTitle('');
      setMobileShowThread(true);
    } catch (err) {
      showToast(err.message || 'Could not start conversation.');
    } finally {
      setCreatingThread(false);
    }
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    const text = composerText.trim();
    if (!text || !activeConversationId || sending) return;

    const clientMsgId = `cli-${Date.now()}-${Math.floor(1000 + Math.random() * 8999)}`;
    const optimisticMsg = {
      id: clientMsgId,
      clientMsgId,
      conversationId: activeConversationId,
      senderId: currentUser?.id || '',
      senderName: currentUser?.name || 'You',
      senderRole: role,
      body: text,
      createdAtIso: new Date().toISOString(),
      readBy: currentUser?.id ? [currentUser.id] : [],
      pending: true,
    };

    setComposerText('');
    setSending(true);
    queryClient.setQueryData(threadQueryKey, (prev) => ({
      ...(prev || { conversation: activeConversation }),
      messages: [...(prev?.messages || []), optimisticMsg],
    }));

    try {
      const res = await sendMessage(activeConversationId, text, clientMsgId);
      if (res?.message) {
        queryClient.setQueryData(threadQueryKey, (prev) => {
          const list = prev?.messages || [];
          const withoutTemp = list.filter(
            (m) => m.id !== clientMsgId && m.id !== res.message.id
          );
          return {
            ...(prev || { conversation: activeConversation }),
            messages: [...withoutTemp, res.message],
          };
        });
      }
    } catch (err) {
      queryClient.setQueryData(threadQueryKey, (prev) => ({
        ...(prev || { conversation: activeConversation }),
        messages: (prev?.messages || []).filter((m) => m.id !== clientMsgId),
      }));
      setComposerText(text);
      showToast(err.message || 'Message failed to send. Please retry.');
    } finally {
      setSending(false);
    }
  };

  const isConversationOnline = (conv) => {
    if (!conv?.participants) return false;
    return conv.participants.some((p) => p.id !== currentUser?.id && onlineSet.has(p.id));
  };

  const getOtherReadCount = (msg) => {
    const readBy = Array.isArray(msg.readBy) ? msg.readBy : [];
    return readBy.filter((uid) => uid !== msg.senderId).length;
  };

  return (
    <main className="flex-1 max-w-[1240px] w-full mx-auto px-gutter-md md:px-gutter-xl py-gutter-md md:py-gutter-xl flex flex-col gap-gutter-md">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <div className="flex flex-wrap items-center gap-gutter-sm">
            <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              SCHOOL MESSAGES · {activeSchool?.shortName?.toUpperCase()} · PRIVATE TENANT
            </span>
            <span className="inline-flex items-center gap-1 font-mono text-mono-sm text-light-on-surface-variant shrink-0">
              <span
                className={`w-2 h-2 rounded-full ${wsConnected ? 'bg-success' : 'bg-light-secondary'}`}
                aria-hidden="true"
              />
              <span>{wsConnected ? 'Live' : 'Reconnecting'}</span>
            </span>
          </div>
          <h1 className="font-display text-display-lg-mobile md:text-display-lg text-light-on-surface dark:text-dark-on-surface">
            Messages
          </h1>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            {SCOPE_HINTS[role] || 'Internal messaging scoped to your school account.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setNewChatOpen((o) => !o);
            setSelectedRecipientIds([]);
            setGroupTitle('');
          }}
          className="inline-flex items-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container font-body text-label-lg cursor-pointer shrink-0"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            {newChatOpen ? 'close' : 'edit_square'}
          </span>
          <span>{newChatOpen ? 'Close' : 'New chat'}</span>
        </button>
      </div>

      {/* Inline New Conversation Drawer */}
      {newChatOpen && (
        <form
          onSubmit={handleStartConversation}
          className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md"
        >
          <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
            <div>
              <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                Start a conversation at {activeSchool?.shortName}
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                {canCreateGroup
                  ? 'Select one person for a direct chat, or multiple people for a group thread.'
                  : 'Select a staff member or assigned class teacher to start a direct chat.'}
              </p>
            </div>
            {selectedRecipientIds.length > 1 && (
              <input
                type="text"
                value={groupTitle}
                onChange={(e) => setGroupTitle(e.target.value)}
                placeholder="Group thread title (e.g. Exam Prep Committee)"
                className="w-full sm:w-72 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant px-gutter-sm py-1.5 font-body text-body-sm"
              />
            )}
          </div>

          {isLoadingContacts ? (
            <p className="font-body text-body-sm text-light-on-surface-variant">Loading school directory…</p>
          ) : messageContacts.length === 0 ? (
            <p className="font-body text-body-sm text-light-on-surface-variant">
              No eligible contacts available for your account yet.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-gutter-sm max-h-60 overflow-y-auto pr-1">
              {messageContacts.map((contact) => {
                const selected = selectedRecipientIds.includes(contact.id);
                const isOnline = contact.online || onlineSet.has(contact.id);
                return (
                  <button
                    key={contact.id}
                    type="button"
                    onClick={() => handleToggleRecipient(contact.id)}
                    className={`p-gutter-sm rounded-md border text-left flex items-center gap-gutter-sm transition-colors cursor-pointer ${
                      selected
                        ? 'border-light-primary bg-light-surface-container dark:bg-dark-surface-container-high'
                        : 'border-light-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container hover:bg-light-surface-container-low'
                    }`}
                  >
                    <div className="relative w-9 h-9 rounded-full bg-light-primary text-light-on-primary flex items-center justify-center shrink-0 font-body text-label-md">
                      {getInitials(contact.name)}
                      {isOnline && (
                        <span
                          className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-success ring-2 ring-light-surface-container-lowest"
                          aria-label="Online"
                        />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-body text-label-md text-light-on-surface dark:text-dark-on-surface truncate">
                        {contact.name}
                      </p>
                      <p className="font-mono text-mono-sm text-light-on-surface-variant truncate">
                        {ROLE_META[contact.role]?.label || contact.role}
                        {contact.linkedStudentLabel ? ` · ${contact.linkedStudentLabel}` : ''}
                      </p>
                    </div>
                    {selected && (
                      <span className="material-symbols-outlined text-[18px] text-light-primary shrink-0" aria-hidden="true">
                        check_circle
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex justify-end gap-gutter-sm">
            <button
              type="button"
              onClick={() => setNewChatOpen(false)}
              className="px-gutter-md py-gutter-xs rounded-full font-body text-label-md text-light-on-surface-variant cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creatingThread || selectedRecipientIds.length === 0}
              className="px-gutter-lg py-gutter-xs rounded-full bg-light-primary text-light-on-primary font-body text-label-md cursor-pointer disabled:opacity-50"
            >
              {creatingThread
                ? 'Opening…'
                : selectedRecipientIds.length > 1
                  ? `Start group (${selectedRecipientIds.length})`
                  : 'Open chat'}
            </button>
          </div>
        </form>
      )}

      {/* Split-Pane Messaging Shell */}
      <section
        aria-label="School messaging inbox"
        className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl overflow-hidden grid grid-cols-1 md:grid-cols-12 h-[calc(100dvh-16rem)] min-h-[400px] max-h-[760px] md:h-[calc(100dvh-14.5rem)] md:min-h-[520px]"
      >
        {/* Conversation List */}
        <aside
          className={`md:col-span-4 min-h-0 border-b md:border-b-0 md:border-r border-light-outline-variant dark:border-dark-outline-variant flex flex-col ${
            mobileShowThread ? 'hidden md:flex' : 'flex'
          }`}
        >
          <div className="p-gutter-sm sm:p-gutter-md border-b border-light-outline-variant dark:border-dark-outline-variant shrink-0">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search conversations…"
              aria-label="Search conversations"
              className="w-full min-w-0 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant px-gutter-md py-1.5 font-body text-body-sm"
            />
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
            {isLoadingConversations ? (
              <p className="p-gutter-lg text-center font-body text-body-sm text-light-on-surface-variant">
                Loading conversations…
              </p>
            ) : filteredConversations.length === 0 ? (
              <div className="p-gutter-xl text-center flex flex-col gap-gutter-xs">
                <p className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface">
                  No threads yet
                </p>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Click &ldquo;New chat&rdquo; to message staff, teachers, or parents.
                </p>
              </div>
            ) : (
              filteredConversations.map((conv) => {
                const selected = conv.id === activeConversationId;
                const online = isConversationOnline(conv);
                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => handleOpenConversation(conv.id)}
                    className={`w-full p-gutter-md text-left flex items-start gap-gutter-sm transition-colors cursor-pointer ${
                      selected
                        ? 'bg-light-surface-container dark:bg-dark-surface-container-high'
                        : 'hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high/50'
                    }`}
                  >
                    <div className="relative w-10 h-10 rounded-full bg-light-primary text-light-on-primary flex items-center justify-center shrink-0 font-body text-label-md">
                      {conv.type === 'group' ? (
                        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                          groups
                        </span>
                      ) : (
                        getInitials(conv.title)
                      )}
                      {online && (
                        <span
                          className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-success ring-2 ring-light-surface-container-lowest"
                          aria-label="Online"
                        />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-gutter-xs">
                        <p className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface truncate">
                          {conv.title}
                        </p>
                        {conv.unreadCount > 0 && (
                          <span className="min-w-[20px] h-[20px] px-1 rounded-full bg-light-secondary text-light-on-secondary font-mono text-[11px] flex items-center justify-center tabular-nums shrink-0">
                            {conv.unreadCount}
                          </span>
                        )}
                      </div>
                      <p className="font-body text-body-sm text-light-on-surface-variant truncate">
                        {conv.lastMessageText || 'No messages yet'}
                      </p>
                      <p className="font-mono text-mono-sm text-light-on-surface-variant/80 mt-0.5">
                        {conv.type === 'group'
                          ? `${conv.participants?.length || 0} members`
                          : conv.participants
                              ?.filter((p) => p.id !== currentUser?.id)
                              .map((p) => ROLE_META[p.role]?.label || p.role)
                              .join(', ')}
                        {conv.lastMessageAt ? ` · ${formatMessageTime(conv.lastMessageAt)}` : ''}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Active Conversation Thread */}
        <div
          className={`md:col-span-8 min-h-0 flex flex-col bg-light-surface-container-low/40 dark:bg-dark-surface-container ${
            mobileShowThread ? 'flex' : 'hidden md:flex'
          }`}
        >
          {!activeConversation ? (
            <div className="flex-1 flex flex-col items-center justify-center p-gutter-xl text-center gap-gutter-xs">
              <span className="material-symbols-outlined text-[36px] text-light-on-surface-variant" aria-hidden="true">
                forum
              </span>
              <p className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                Select a conversation
              </p>
              <p className="font-body text-body-sm text-light-on-surface-variant max-w-sm">
                All threads are private to {activeSchool?.shortName} and restricted to authorized participants.
              </p>
            </div>
          ) : (
            <>
              {/* Thread Header */}
              <div className="px-gutter-sm sm:px-gutter-lg py-gutter-sm sm:py-gutter-md bg-light-surface-container-lowest dark:bg-dark-surface-container border-b border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between gap-gutter-sm shrink-0">
                <div className="flex items-center gap-gutter-sm min-w-0">
                  <button
                    type="button"
                    aria-label="Back to conversations"
                    onClick={() => setMobileShowThread(false)}
                    className="md:hidden w-8 h-8 rounded-full bg-light-surface-container flex items-center justify-center shrink-0"
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      arrow_back
                    </span>
                  </button>
                  <div className="min-w-0">
                    <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface truncate">
                      {activeConversation.title}
                    </h2>
                    <p className="font-mono text-mono-sm text-light-on-surface-variant truncate">
                      {(activeConversation.participants || [])
                        .map((p) => `${p.name} (${ROLE_META[p.role]?.label || p.role})`)
                        .join(' · ')}
                    </p>
                  </div>
                </div>
                {isConversationOnline(activeConversation) && (
                  <span className="px-gutter-sm py-0.5 rounded-full bg-success-container text-on-success-container font-body text-label-md shrink-0">
                    Online
                  </span>
                )}
              </div>

              {/* Message Feed */}
              <div className="flex-1 min-h-0 overflow-y-auto px-gutter-sm sm:px-gutter-lg py-gutter-md flex flex-col gap-gutter-sm">
                {threadQuery.isLoading ? (
                  <p className="text-center font-body text-body-sm text-light-on-surface-variant py-gutter-lg">
                    Loading thread…
                  </p>
                ) : messages.length === 0 ? (
                  <p className="text-center font-body text-body-sm text-light-on-surface-variant py-gutter-lg">
                    No messages yet. Say hello to begin the conversation.
                  </p>
                ) : (
                  messages.map((msg) => {
                    const isMine = msg.senderId === currentUser?.id;
                    const otherReads = getOtherReadCount(msg);
                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col max-w-[82%] ${isMine ? 'self-end items-end' : 'self-start items-start'}`}
                      >
                        {!isMine && (
                          <span className="font-mono text-mono-sm text-light-on-surface-variant mb-0.5 px-1">
                            {msg.senderName} · {ROLE_META[msg.senderRole]?.label || msg.senderRole}
                          </span>
                        )}
                        <div
                          className={`px-gutter-md py-gutter-sm rounded-2xl font-body text-body-md whitespace-pre-wrap break-words ${
                            isMine
                              ? 'bg-light-primary text-light-on-primary rounded-br-sm'
                              : 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high border border-light-outline-variant text-light-on-surface dark:text-dark-on-surface rounded-bl-sm'
                          } ${msg.pending ? 'opacity-70' : ''}`}
                        >
                          {msg.body}
                        </div>
                        <div className="flex items-center gap-1 mt-0.5 px-1 font-mono text-[11px] text-light-on-surface-variant">
                          <span>{formatMessageTime(msg.createdAtIso)}</span>
                          {msg.offlineQueued && (
                            <span className="text-amber-700 dark:text-amber-300">
                              · Queued offline
                            </span>
                          )}
                          {isMine && (
                            <span
                              className="material-symbols-outlined text-[14px]"
                              aria-label={
                                msg.offlineQueued
                                  ? 'Queued offline'
                                  : otherReads > 0
                                    ? 'Read'
                                    : 'Sent'
                              }
                            >
                              {msg.pending || msg.offlineQueued
                                ? 'schedule'
                                : otherReads > 0
                                  ? 'done_all'
                                  : 'done'}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Message Composer */}
              <form
                onSubmit={handleSendMessage}
                className="p-gutter-sm sm:p-gutter-md bg-light-surface-container-lowest dark:bg-dark-surface-container border-t border-light-outline-variant dark:border-dark-outline-variant flex items-center gap-gutter-xs sm:gap-gutter-sm shrink-0"
              >
                <input
                  type="text"
                  maxLength={1500}
                  value={composerText}
                  onChange={(e) => setComposerText(e.target.value)}
                  placeholder={
                    isOnline
                      ? `Message ${activeConversation.title}…`
                      : `Offline — message to ${activeConversation.title} will queue and send on reconnect…`
                  }
                  aria-label="Type your message"
                  className="flex-1 min-w-0 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant px-gutter-md py-gutter-sm font-body text-body-md"
                />
                <button
                  type="submit"
                  aria-label="Send message"
                  disabled={!composerText.trim() || sending}
                  className="inline-flex items-center justify-center gap-1 px-gutter-md sm:px-gutter-lg py-gutter-sm rounded-full bg-light-primary text-light-on-primary font-body text-label-md cursor-pointer disabled:opacity-50 shrink-0"
                >
                  <span className="hidden sm:inline">Send</span>
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    send
                  </span>
                </button>
              </form>
            </>
          )}
        </div>
      </section>
    </main>
  );
}

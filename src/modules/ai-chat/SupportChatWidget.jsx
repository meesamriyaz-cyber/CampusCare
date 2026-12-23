import React, { useEffect, useRef, useState } from 'react';
import { isSchoolModuleActive } from '../../data/moduleCatalog';
import { resolveApiUrl } from '../../utils/api';

const STARTER_PROMPTS = [
  'How do I submit the morning roll?',
  'How do I edit the timetable?',
  'How do bulk class challans work?',
  'Where do parents submit UTR or leave?',
];

const INITIAL_MESSAGE = {
  id: 'welcome',
  role: 'assistant',
  text: 'Hi! Ask me how to navigate CampusCare—attendance rolls, timetables, bulk fee challans, report cards, care passes, or parent workflows.',
};

export function SupportChatWidget({
  currentView = '',
  userRole = '',
  authenticated = false,
  activeSchool = null,
  apiRequest = null,
}) {
  const envEnabled =
    String(import.meta.env.VITE_ENABLE_AI_CHAT ?? 'true').trim().toLowerCase() !== 'false';

  const [enabled, setEnabled] = useState(envEnabled);
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([INITIAL_MESSAGE]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const endRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    if (!envEnabled) {
      setEnabled(false);
      return;
    }
    let active = true;
    fetch(resolveApiUrl('/api/chat/status'))
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data && data.enabled === false) {
          setEnabled(false);
        }
      })
      .catch(() => {
        // Keep current visibility if status probe fails transiently
      });
    return () => {
      active = false;
    };
  }, [envEnabled]);

  useEffect(() => {
    if (open) {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
      inputRef.current?.focus();
    }
  }, [open, messages, loading]);

  const moduleAllowed =
    authenticated &&
    (userRole === 'saas_admin' || isSchoolModuleActive(activeSchool, 'aiChat'));

  if (!enabled || !moduleAllowed) return null;

  const sendMessage = async (rawText) => {
    const trimmed = String(rawText || '').trim();
    if (!trimmed || loading) return;

    setError('');
    const userMsg = { id: `u-${Date.now()}`, role: 'user', text: trimmed };
    const nextHistory = [...messages.filter((m) => m.id !== 'welcome'), userMsg];
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    const payload = {
      message: trimmed,
      messages: nextHistory.slice(-10).map((m) => ({
        role: m.role,
        text: m.text,
      })),
      currentView,
      userRole,
    };

    try {
      let data;
      if (typeof apiRequest === 'function') {
        data = await apiRequest('/api/chat', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      } else {
        const response = await fetch(resolveApiUrl('/api/chat'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        data = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(data?.error || 'Unable to get a reply right now. Please try again.');
        }
      }

      if (!data?.reply) {
        setError(data?.error || 'Unable to get a reply right now. Please try again.');
        return;
      }

      setMessages((prev) => [
        ...prev,
        { id: `a-${Date.now()}`, role: 'assistant', text: data.reply },
      ]);
    } catch (err) {
      setError(err?.message || 'Network error while contacting the help assistant.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    sendMessage(input);
  };

  const handleReset = () => {
    setMessages([INITIAL_MESSAGE]);
    setError('');
    setInput('');
  };

  return (
    <div className="no-print fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom))] md:bottom-6 right-4 md:right-6 z-40 flex flex-col items-end gap-gutter-sm">
      {open && (
        <section
          role="dialog"
          aria-label="CampusCare help assistant"
          className="w-[min(360px,calc(100vw-2rem))] h-[min(480px,calc(100dvh-9rem))] rounded-2xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant shadow-xl flex flex-col overflow-hidden"
        >
          {/* Header */}
          <div className="px-gutter-md py-gutter-sm bg-light-primary text-light-on-primary flex items-center justify-between gap-gutter-sm shrink-0">
            <div className="flex items-center gap-gutter-xs min-w-0">
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                support_agent
              </span>
              <div className="min-w-0">
                <p className="font-body text-label-lg leading-tight truncate">
                  CampusCare Help
                </p>
                <p className="font-mono text-[10px] text-light-on-primary-container truncate">
                  Navigation &amp; feature guide
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={handleReset}
                aria-label="Clear chat"
                title="Clear chat"
                className="w-8 h-8 rounded-full hover:bg-light-primary-container flex items-center justify-center cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  restart_alt
                </span>
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close help assistant"
                className="w-8 h-8 rounded-full hover:bg-light-primary-container flex items-center justify-center cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  close
                </span>
              </button>
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto px-gutter-md py-gutter-sm flex flex-col gap-gutter-sm bg-light-surface dark:bg-dark-surface">
            {messages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <div
                  key={msg.id}
                  className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-gutter-md py-gutter-xs font-body text-body-sm whitespace-pre-wrap break-words ${
                      isUser
                        ? 'bg-light-primary text-light-on-primary rounded-br-sm'
                        : 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface rounded-bl-sm'
                    }`}
                  >
                    {msg.text}
                  </div>
                </div>
              );
            })}

            {messages.length === 1 && !loading && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {STARTER_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => sendMessage(prompt)}
                    className="px-gutter-sm py-1 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:border-light-primary hover:text-light-primary font-body text-[12px] text-left cursor-pointer"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            )}

            {loading && (
              <div className="flex justify-start">
                <div className="rounded-2xl rounded-bl-sm px-gutter-md py-gutter-xs bg-light-surface-container-lowest dark:bg-dark-surface-container-high border border-light-outline-variant text-light-on-surface-variant font-body text-body-sm">
                  Thinking…
                </div>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="rounded-lg px-gutter-sm py-gutter-xs bg-light-error-container text-light-on-error-container font-body text-[12px]"
              >
                {error}
              </div>
            )}

            <div ref={endRef} />
          </div>

          {/* Composer */}
          <form
            onSubmit={handleSubmit}
            className="p-gutter-sm border-t border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container flex items-center gap-gutter-xs shrink-0"
          >
            <input
              ref={inputRef}
              type="text"
              value={input}
              maxLength={1000}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask how to use an app feature..."
              className="flex-1 min-w-0 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant px-gutter-md py-2 font-body text-body-sm text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:ring-2 focus:ring-light-primary"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              aria-label="Send message"
              className="w-9 h-9 rounded-full bg-light-primary text-light-on-primary flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                send
              </span>
            </button>
          </form>
        </section>
      )}

      {/* Floating Launcher Button */}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={open ? 'Close help chat' : 'Open help chat'}
        aria-expanded={open}
        className="w-12 h-12 rounded-full bg-light-primary text-light-on-primary shadow-lg hover:bg-light-primary-container transition-colors duration-state-change flex items-center justify-center cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2"
      >
        <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
          {open ? 'close' : 'chat_bubble'}
        </span>
      </button>
    </div>
  );
}

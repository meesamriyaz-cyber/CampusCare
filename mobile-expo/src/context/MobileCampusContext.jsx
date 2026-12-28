import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useColorScheme } from 'react-native';
import {
  AI_CHAT_ENV_ENABLED,
  buildWsUrl,
  PAYMENTS_ENV_ENABLED,
  TRANSPORT_ENV_ENABLED,
} from '../config';
import { apiRequest } from '../lib/api';
import { isMobileModuleActive } from '../lib/modules';
import { startMobileRazorpayPayment } from '../lib/payments';
import { getTodayIsoDate } from '../lib/format';
import {
  clearSessionToken,
  readSchoolBranding,
  readSchoolProfile,
  readSchoolSlug,
  readSessionToken,
  readThemePref,
  saveSchoolBranding,
  saveSchoolProfile,
  saveSchoolSlug,
  saveSessionToken,
  saveThemePref,
} from '../lib/storage';
import { getColors } from '../theme';

const MobileCampusContext = createContext(null);

export function MobileCampusProvider({ children }) {
  const systemScheme = useColorScheme();
  const [themePref, setThemePref] = useState('system');
  const darkMode = themePref === 'system' ? systemScheme === 'dark' : themePref === 'dark';

  const [booting, setBooting] = useState(true);
  const [schools, setSchools] = useState([]);
  const [selectedSchoolSlug, setSelectedSchoolSlug] = useState('');
  const [schoolLocked, setSchoolLocked] = useState(false);
  const [cachedSchool, setCachedSchool] = useState(null);
  const [cachedBranding, setCachedBranding] = useState(null);
  const [token, setToken] = useState('');
  const [currentUser, setCurrentUser] = useState(null);
  const [snapshot, setSnapshot] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState('');
  const [conversations, setConversations] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [wsConnected, setWsConnected] = useState(false);
  const [lastWsEvent, setLastWsEvent] = useState(null);
  const [aiChatServerEnabled, setAiChatServerEnabled] = useState(AI_CHAT_ENV_ENABLED);
  const [paymentsServerEnabled, setPaymentsServerEnabled] = useState(PAYMENTS_ENV_ENABLED);
  const [transportServerEnabled, setTransportServerEnabled] = useState(TRANSPORT_ENV_ENABLED);
  const [transportData, setTransportData] = useState(null);
  const [transportLoading, setTransportLoading] = useState(false);

  const tokenRef = useRef('');
  const toastTimerRef = useRef(null);
  const wsRef = useRef(null);
  const wsSeqRef = useRef(0);

  const showToast = useCallback((message) => {
    setToast(String(message || ''));
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(''), 3200);
  }, []);

  const loadSchools = useCallback(async () => {
    const res = await apiRequest('/api/schools');
    const list = Array.isArray(res?.schools) ? res.schools : [];
    setSchools(list);
    return list;
  }, []);

  const refreshWorkspace = useCallback(
    async (activeToken = tokenRef.current) => {
      if (!activeToken) return null;
      setRefreshing(true);
      try {
        const snap = await apiRequest('/api/workspace', { token: activeToken });
        setSnapshot(snap);
        if (snap?.currentUser) setCurrentUser(snap.currentUser);
        return snap;
      } catch (err) {
        if (err?.status === 401) {
          tokenRef.current = '';
          setToken('');
          setCurrentUser(null);
          setSnapshot(null);
          await clearSessionToken();
        } else {
          showToast(err?.message || 'Unable to sync school workspace.');
        }
        return null;
      } finally {
        setRefreshing(false);
      }
    },
    [showToast]
  );

  const refreshConversations = useCallback(async (activeToken = tokenRef.current) => {
    if (!activeToken) return;
    try {
      const [convRes, contactRes] = await Promise.all([
        apiRequest('/api/messages/conversations', { token: activeToken }),
        apiRequest('/api/messages/contacts', { token: activeToken }),
      ]);
      setConversations(Array.isArray(convRes?.conversations) ? convRes.conversations : []);
      setContacts(Array.isArray(contactRes?.contacts) ? contactRes.contacts : []);
    } catch {
      // keep existing conversations on transient error
    }
  }, []);

  const refreshTransport = useCallback(async (activeToken = tokenRef.current) => {
    if (!activeToken) return null;
    setTransportLoading(true);
    try {
      const data = await apiRequest('/api/transport/overview', { token: activeToken });
      setTransportData(data);
      return data;
    } catch (err) {
      if (err?.status === 403 || err?.status === 404) {
        setTransportData(null);
      }
      return null;
    } finally {
      setTransportLoading(false);
    }
  }, []);

  // Boot session from encrypted SecureStore + fetch school list & module statuses
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [savedTheme, savedSlug, savedProfile, savedBranding, savedToken] = await Promise.all([
          readThemePref(),
          readSchoolSlug(),
          readSchoolProfile(),
          readSchoolBranding(),
          readSessionToken(),
        ]);
        if (!active) return;
        setThemePref(savedTheme || 'system');
        if (savedSlug) {
          setSelectedSchoolSlug(savedSlug);
          setSchoolLocked(true);
        } else if (savedProfile?.id) {
          setSelectedSchoolSlug(savedProfile.id);
          setSchoolLocked(true);
        }
        if (savedProfile) setCachedSchool(savedProfile);
        if (savedBranding) {
          setCachedBranding(savedBranding);
        } else if (savedProfile?.branding) {
          setCachedBranding(savedProfile.branding);
        }

        const schoolList = await loadSchools().catch(() => []);
        if (!active) return;
        const effectiveSavedSlug = savedSlug || savedProfile?.id || '';
        const hasLiveList = schoolList.length > 0;
        const resolvedSlug = hasLiveList
          ? effectiveSavedSlug && schoolList.some((s) => s.id === effectiveSavedSlug)
            ? effectiveSavedSlug
            : schoolList[0].id
          : effectiveSavedSlug || '';
        if (resolvedSlug) {
          setSelectedSchoolSlug(resolvedSlug);
          if (effectiveSavedSlug && resolvedSlug === effectiveSavedSlug) {
            setSchoolLocked(true);
          }
        }
        const resolvedSchool = hasLiveList
          ? schoolList.find((s) => s.id === resolvedSlug)
          : null;
        if (resolvedSchool) {
          setCachedSchool(resolvedSchool);
          saveSchoolProfile(resolvedSchool).catch(() => {});
          if (resolvedSchool.branding) {
            setCachedBranding(resolvedSchool.branding);
            saveSchoolBranding(resolvedSchool.branding).catch(() => {});
          }
        }

        if (AI_CHAT_ENV_ENABLED) {
          apiRequest('/api/chat/status')
            .then((data) => {
              if (active && typeof data?.enabled === 'boolean') {
                setAiChatServerEnabled(data.enabled);
              }
            })
            .catch(() => {});
        } else {
          setAiChatServerEnabled(false);
        }

        if (PAYMENTS_ENV_ENABLED) {
          apiRequest('/api/payments/status')
            .then((data) => {
              if (active && typeof data?.enabled === 'boolean') {
                setPaymentsServerEnabled(data.enabled);
              }
            })
            .catch(() => {});
        } else {
          setPaymentsServerEnabled(false);
        }

        if (TRANSPORT_ENV_ENABLED) {
          apiRequest('/api/transport/status')
            .then((data) => {
              if (active && typeof data?.enabled === 'boolean') {
                setTransportServerEnabled(data.enabled);
              }
            })
            .catch(() => {
              if (active) setTransportServerEnabled(false);
            });
        } else {
          setTransportServerEnabled(false);
        }

        if (savedToken) {
          try {
            const me = await apiRequest('/api/me', { token: savedToken });
            if (active && me?.authenticated && me?.user && me.user.role !== 'saas_admin') {
              tokenRef.current = savedToken;
              setToken(savedToken);
              setCurrentUser(me.user);
              if (me.user.schoolId) {
                setSelectedSchoolSlug(me.user.schoolId);
                setSchoolLocked(true);
                await saveSchoolSlug(me.user.schoolId);
              }
              await Promise.all([
                refreshWorkspace(savedToken),
                refreshConversations(savedToken),
              ]);
            } else {
              await clearSessionToken();
            }
          } catch {
            await clearSessionToken();
          }
        }
      } finally {
        if (active) setBooting(false);
      }
    })();

    return () => {
      active = false;
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, [loadSchools, refreshConversations, refreshWorkspace]);

  // Tenant-isolated WebSocket connection for real-time messaging
  useEffect(() => {
    if (!token || !currentUser?.id) {
      setWsConnected(false);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      return;
    }

    let cancelled = false;
    let reconnectTimer = null;

    const connect = () => {
      if (cancelled || !tokenRef.current) return;
      try {
        const socket = new WebSocket(buildWsUrl('/ws/messages'));
        wsRef.current = socket;

        socket.onopen = () => {
          if (cancelled) {
            socket.close();
            return;
          }
          socket.send(JSON.stringify({ type: 'auth', token: tokenRef.current }));
        };

        socket.onmessage = (event) => {
          try {
            const payload = JSON.parse(event.data);
            if (payload?.type === 'auth:ok') {
              setWsConnected(true);
            } else if (
              payload?.type === 'message:created' ||
              payload?.type === 'conversation:read'
            ) {
              wsSeqRef.current += 1;
              setLastWsEvent({ ...payload, seq: wsSeqRef.current });
              refreshConversations(tokenRef.current);
            } else if (payload?.type === 'workspace:updated') {
              refreshWorkspace(tokenRef.current);
            } else if (
              payload?.type === 'transport:ping' ||
              payload?.type === 'transport:updated'
            ) {
              wsSeqRef.current += 1;
              setLastWsEvent({ ...payload, seq: wsSeqRef.current });
              refreshTransport(tokenRef.current);
            }
          } catch {
            // ignore malformed socket frame
          }
        };

        socket.onclose = () => {
          setWsConnected(false);
          if (!cancelled) {
            reconnectTimer = setTimeout(connect, 5000);
          }
        };

        socket.onerror = () => {
          setWsConnected(false);
        };
      } catch {
        setWsConnected(false);
      }
    };

    connect();

    return () => {
      cancelled = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [currentUser?.id, refreshConversations, refreshTransport, refreshWorkspace, token]);

  const toggleDarkMode = useCallback(async () => {
    const next = darkMode ? 'light' : 'dark';
    setThemePref(next);
    await saveThemePref(next);
  }, [darkMode]);

  const selectSchool = useCallback(
    async (slug) => {
      const cleanSlug = String(slug || '').trim().toLowerCase();
      setSelectedSchoolSlug(cleanSlug);
      setSchoolLocked(Boolean(cleanSlug));
      await saveSchoolSlug(cleanSlug);
      const match = schools.find((s) => s.id === cleanSlug);
      if (match) {
        setCachedSchool(match);
        await saveSchoolProfile(match);
        if (match.branding) {
          setCachedBranding(match.branding);
          await saveSchoolBranding(match.branding);
        }
      }
    },
    [schools]
  );

  const login = useCallback(
    async ({ schoolId, email, password }) => {
      setBusy(true);
      try {
        const res = await apiRequest('/api/auth/login', {
          method: 'POST',
          body: { schoolId, email: email.trim().toLowerCase(), password },
        });
        if (!res?.token || res?.role === 'saas_admin') {
          throw new Error('Use a school account (Admin, Teacher, Finance, Parent, or Student) on mobile.');
        }
        if (wsRef.current) {
          wsRef.current.close();
          wsRef.current = null;
        }
        setSnapshot(null);
        setConversations([]);
        setContacts([]);
        setTransportData(null);
        setWsConnected(false);
        setLastWsEvent(null);
        tokenRef.current = res.token;
        setToken(res.token);
        setCurrentUser(res.user);
        const cleanSchoolId = String(res.schoolId || '').trim().toLowerCase();
        setSelectedSchoolSlug(cleanSchoolId);
        setSchoolLocked(Boolean(cleanSchoolId));
        const matchedSchool = schools.find((s) => s.id === cleanSchoolId);
        const persistOps = [
          saveSessionToken(res.token),
          saveSchoolSlug(cleanSchoolId),
        ];
        if (matchedSchool) {
          setCachedSchool(matchedSchool);
          persistOps.push(saveSchoolProfile(matchedSchool));
          if (matchedSchool.branding) {
            setCachedBranding(matchedSchool.branding);
            persistOps.push(saveSchoolBranding(matchedSchool.branding));
          }
        }
        await Promise.all(persistOps);
        await Promise.all([
          refreshWorkspace(res.token),
          refreshConversations(res.token),
        ]);
        return res;
      } finally {
        setBusy(false);
      }
    },
    [refreshConversations, refreshWorkspace, schools]
  );

  const logout = useCallback(async () => {
    tokenRef.current = '';
    setToken('');
    setCurrentUser(null);
    setSnapshot(null);
    setConversations([]);
    setContacts([]);
    setTransportData(null);
    setWsConnected(false);
    setLastWsEvent(null);
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    await clearSessionToken();
  }, []);

  const runMutation = useCallback(
    async (fn, successMsg = '') => {
      setBusy(true);
      try {
        const res = await fn();
        if (res && res.snapshot) {
          setSnapshot(res.snapshot);
        } else if (res && (res.school || res.students)) {
          setSnapshot(res);
        }
        if (successMsg) showToast(successMsg);
        return res;
      } catch (err) {
        showToast(err?.message || 'Action failed. Please try again.');
        throw err;
      } finally {
        setBusy(false);
      }
    },
    [showToast]
  );

  const role = currentUser?.role || '';
  const activeSchoolId = currentUser?.schoolId || selectedSchoolSlug;
  const cachedMatchesActive =
    cachedSchool && (!activeSchoolId || cachedSchool.id === activeSchoolId);
  const activeSchool =
    snapshot?.school ||
    schools.find((s) => s.id === activeSchoolId) ||
    (cachedMatchesActive ? cachedSchool : null);
  const effectiveBranding =
    activeSchool?.branding || (cachedMatchesActive ? cachedBranding : null);

  const cachedBrandSigRef = useRef('');
  useEffect(() => {
    if (!activeSchool?.id) return;
    // Only cache live server data (snapshot or /api/schools), not the cached fallback itself
    const isLiveSource =
      snapshot?.school?.id === activeSchool.id ||
      schools.some((s) => s.id === activeSchool.id);
    if (!isLiveSource) return;
    const sig = JSON.stringify({
      id: activeSchool.id,
      name: activeSchool.name || '',
      shortName: activeSchool.shortName || '',
      district: activeSchool.district || '',
      board: activeSchool.board || '',
      branding: activeSchool.branding || null,
    });
    if (cachedBrandSigRef.current === sig) return;
    cachedBrandSigRef.current = sig;
    setCachedSchool(activeSchool);
    saveSchoolProfile(activeSchool).catch(() => {});
    if (activeSchool.branding) {
      setCachedBranding(activeSchool.branding);
      saveSchoolBranding(activeSchool.branding).catch(() => {});
    }
  }, [activeSchool, schools, snapshot?.school?.id]);

  const colors = useMemo(
    () => getColors(darkMode, effectiveBranding),
    [darkMode, effectiveBranding]
  );

  const unreadMessagesCount = conversations.reduce(
    (sum, conv) => sum + (Number(conv?.unreadCount) || 0),
    0
  );

  const value = {
    booting,
    authenticated: Boolean(token && currentUser),
    token,
    role,
    currentUser: snapshot?.currentUser || currentUser,
    activeSchool,
    schools,
    selectedSchoolSlug,
    schoolLocked,
    selectSchool,
    darkMode,
    colors,
    toggleDarkMode,
    refreshing,
    busy,
    toast,
    showToast,
    wsConnected,
    lastWsEvent,
    aiChatServerEnabled,
    aiChatEnabled:
      aiChatServerEnabled && (!activeSchool || isMobileModuleActive(activeSchool, 'aiChat')),
    paymentsServerEnabled,
    paymentsEnabled:
      paymentsServerEnabled && Boolean(activeSchool && isMobileModuleActive(activeSchool, 'payments')),
    transportServerEnabled,
    transportEnabled:
      transportServerEnabled && Boolean(activeSchool && isMobileModuleActive(activeSchool, 'transport')),
    accountingEnabled: Boolean(activeSchool && isMobileModuleActive(activeSchool, 'accounting')),
    transportData,
    transportLoading,
    todayIso: snapshot?.todayIso || getTodayIsoDate(),
    students: snapshot?.students || [],
    schoolUsers: snapshot?.schoolUsers || [],
    staffDirectory: snapshot?.staffDirectory || [],
    triageItems: snapshot?.triageItems || [],
    gradebook: snapshot?.gradebook || { '10b': [], '11a': [] },
    publishedSections: snapshot?.publishedSections || { '10b': false, '11a': false },
    rollStudents: snapshot?.rollStudents || [],
    rollSubmissions: snapshot?.rollSubmissions || {},
    rollSubmittedAt: snapshot?.rollSubmittedAt || '',
    invoices: snapshot?.invoices || [],
    assignments: snapshot?.assignments || [],
    leaveRequests: snapshot?.leaveRequests || [],
    notices: snapshot?.notices || [],
    careItems: snapshot?.careItems || [],
    timetable: snapshot?.timetable || {},
    settings: snapshot?.settings || {},
    notifications: Array.isArray(snapshot?.notifications) ? snapshot.notifications : [],
    conversations,
    contacts,
    unreadMessagesCount,
    loadSchools,
    login,
    logout,
    refreshWorkspace,
    refreshConversations,
    refreshTransport,
    createTransportBus: (payload) =>
      runMutation(async () => {
        const res = await apiRequest('/api/transport/buses', {
          method: 'POST',
          token: tokenRef.current,
          body: payload,
        });
        if (res?.overview) setTransportData(res.overview);
        return res;
      }, 'Bus route added.'),
    updateTransportBus: (busId, payload) =>
      runMutation(async () => {
        const res = await apiRequest(`/api/transport/buses/${encodeURIComponent(busId)}`, {
          method: 'PATCH',
          token: tokenRef.current,
          body: payload,
        });
        if (res?.overview) setTransportData(res.overview);
        return res;
      }, 'Bus route updated.'),
    deleteTransportBus: (busId) =>
      runMutation(async () => {
        const res = await apiRequest(`/api/transport/buses/${encodeURIComponent(busId)}`, {
          method: 'DELETE',
          token: tokenRef.current,
        });
        if (res?.overview) setTransportData(res.overview);
        return res;
      }, 'Bus route removed.'),
    advanceTransportBus: (busId) =>
      runMutation(async () => {
        const res = await apiRequest(`/api/transport/buses/${encodeURIComponent(busId)}/advance`, {
          method: 'POST',
          token: tokenRef.current,
        });
        if (res?.overview) setTransportData(res.overview);
        return res;
      }, 'Bus moved to next stop.'),
    pingTransportBus: (busId, payload) =>
      runMutation(async () => {
        const res = await apiRequest(`/api/transport/buses/${encodeURIComponent(busId)}/ping`, {
          method: 'POST',
          token: tokenRef.current,
          body: payload,
        });
        if (res?.overview) setTransportData(res.overview);
        return res;
      }, 'Live GPS ping saved.'),
    recordTransportBoarding: (payload) =>
      runMutation(async () => {
        const res = await apiRequest('/api/transport/boarding', {
          method: 'POST',
          token: tokenRef.current,
          body: payload,
        });
        if (res?.overview) setTransportData(res.overview);
        return res;
      }, 'Boarding entry recorded.'),
    createTransportAlert: (payload) =>
      runMutation(async () => {
        const res = await apiRequest('/api/transport/alerts', {
          method: 'POST',
          token: tokenRef.current,
          body: payload,
        });
        if (res?.overview) setTransportData(res.overview);
        return res;
      }, 'Route alert posted.'),
    resolveTransportAlert: (alertId) =>
      runMutation(async () => {
        const res = await apiRequest(`/api/transport/alerts/${encodeURIComponent(alertId)}/resolve`, {
          method: 'PATCH',
          token: tokenRef.current,
        });
        if (res?.overview) setTransportData(res.overview);
        return res;
      }, 'Alert resolved.'),
    setRollStatus: (studentId, status, date, section) =>
      runMutation(() =>
        apiRequest(`/api/roll/${encodeURIComponent(studentId)}`, {
          method: 'PATCH',
          token: tokenRef.current,
          body: { status, date, section },
        })
      ),
    markAllPresent: (section, date) =>
      runMutation(
        () =>
          apiRequest('/api/roll/mark-all-present', {
            method: 'POST',
            token: tokenRef.current,
            body: { section, date },
          }),
        'Marked class scholars present.'
      ),
    submitRoll: (section, date) =>
      runMutation(
        () =>
          apiRequest('/api/roll/submit', {
            method: 'POST',
            token: tokenRef.current,
            body: { section, date },
          }),
        'Morning attendance roll submitted.'
      ),
    submitInvoiceUtr: (invoiceId, paymentRef) =>
      runMutation(
        () =>
          apiRequest(`/api/invoices/${encodeURIComponent(invoiceId)}/submit-utr`, {
            method: 'POST',
            token: tokenRef.current,
            body: { paymentRef },
          }),
        'UTR reference submitted for verification.'
      ),
    markInvoicePaid: (invoiceId, paymentMode = 'UPI') =>
      runMutation(
        () =>
          apiRequest(`/api/invoices/${encodeURIComponent(invoiceId)}/pay`, {
            method: 'POST',
            token: tokenRef.current,
            body: { paymentMode },
          }),
        'Payment recorded.'
      ),
    createInvoice: (payload) =>
      runMutation(
        () =>
          apiRequest('/api/invoices', {
            method: 'POST',
            token: tokenRef.current,
            body: payload,
          }),
        'Fee challan created.'
      ),
    createBulkInvoices: (payload) =>
      runMutation(
        async () => {
          const res = await apiRequest('/api/invoices/bulk', {
            method: 'POST',
            token: tokenRef.current,
            body: payload,
          });
          showToast(
            `Issued ${res?.createdCount || 0} challan(s)` +
              (res?.skippedCount ? ` (${res.skippedCount} skipped)` : '')
          );
          return res;
        }
      ),
    sendInvoiceReminder: (invoiceId) =>
      runMutation(
        () =>
          apiRequest(`/api/invoices/${encodeURIComponent(invoiceId)}/remind`, {
            method: 'POST',
            token: tokenRef.current,
          }),
        'Payment reminder sent.'
      ),
    remindAllInvoices: () =>
      runMutation(
        () =>
          apiRequest('/api/invoices/remind-all', {
            method: 'POST',
            token: tokenRef.current,
          }),
        'Reminders sent for all open challans.'
      ),
    rejectInvoiceUtr: (invoiceId, reason = '') =>
      runMutation(
        () =>
          apiRequest(`/api/invoices/${encodeURIComponent(invoiceId)}/reject-utr`, {
            method: 'POST',
            token: tokenRef.current,
            body: { reason },
          }),
        'UTR rejected and challan reopened.'
      ),
    deleteInvoice: (invoiceId) =>
      runMutation(
        () =>
          apiRequest(`/api/invoices/${encodeURIComponent(invoiceId)}`, {
            method: 'DELETE',
            token: tokenRef.current,
          }),
        'Fee challan deleted.'
      ),
    createLeaveRequest: (payload) =>
      runMutation(
        () =>
          apiRequest('/api/leave-requests', {
            method: 'POST',
            token: tokenRef.current,
            body: payload,
          }),
        'Leave / pickup request submitted.'
      ),
    decideLeaveRequest: (id, status, decisionNote = '') =>
      runMutation(
        () =>
          apiRequest(`/api/leave-requests/${encodeURIComponent(id)}/decision`, {
            method: 'PATCH',
            token: tokenRef.current,
            body: { status, decisionNote },
          }),
        `Leave request ${status.toLowerCase()}.`
      ),
    withdrawLeaveRequest: (id) =>
      runMutation(
        () =>
          apiRequest(`/api/leave-requests/${encodeURIComponent(id)}`, {
            method: 'DELETE',
            token: tokenRef.current,
          }),
        'Leave request withdrawn.'
      ),
    payLabFee: (studentId) =>
      runMutation(
        () =>
          apiRequest('/api/parent/pay-lab-fee', {
            method: 'POST',
            token: tokenRef.current,
            body: studentId ? { studentId } : {},
          }),
        'Excursion fee challan issued as Due. Complete payment in Fees.'
      ),
    signExcursionSlip: (studentId) =>
      runMutation(
        () =>
          apiRequest('/api/parent/sign-slip', {
            method: 'POST',
            token: tokenRef.current,
            body: studentId ? { studentId } : {},
          }),
        'Excursion permission slip signed.'
      ),
    updateGradebookField: (section, studentId, field, value) =>
      runMutation(
        () =>
          apiRequest(`/api/gradebook/${encodeURIComponent(section)}/${encodeURIComponent(studentId)}`, {
            method: 'PATCH',
            token: tokenRef.current,
            body: { field, value },
          }),
        'Gradebook updated.'
      ),
    publishGradebookSection: (section) =>
      runMutation(
        () =>
          apiRequest(`/api/gradebook/${encodeURIComponent(section)}/publish`, {
            method: 'POST',
            token: tokenRef.current,
          }),
        `Section ${section.toUpperCase()} report cards published.`
      ),
    submitAssignment: (assignmentId, text) =>
      runMutation(
        () =>
          apiRequest(`/api/assignments/${encodeURIComponent(assignmentId)}/submit`, {
            method: 'POST',
            token: tokenRef.current,
            body: { text },
          }),
        'Assignment submitted.'
      ),
    fetchThread: (conversationId) =>
      apiRequest(`/api/messages/conversations/${encodeURIComponent(conversationId)}`, {
        token: tokenRef.current,
      }),
    sendMessage: async (conversationId, body) => {
      const res = await apiRequest(
        `/api/messages/conversations/${encodeURIComponent(conversationId)}/messages`,
        {
          method: 'POST',
          token: tokenRef.current,
          body: { body, clientMsgId: `m-${Date.now()}` },
        }
      );
      await refreshConversations(tokenRef.current);
      return res;
    },
    startConversation: async (recipientIds, title = '') => {
      const res = await apiRequest('/api/messages/conversations', {
        method: 'POST',
        token: tokenRef.current,
        body: { recipientIds, title, type: 'direct' },
      });
      await refreshConversations(tokenRef.current);
      return res;
    },
    markThreadRead: async (conversationId) => {
      await apiRequest(`/api/messages/conversations/${encodeURIComponent(conversationId)}/read`, {
        method: 'POST',
        token: tokenRef.current,
      }).catch(() => {});
      await refreshConversations(tokenRef.current);
    },
    askHelpAssistant: (message, history = [], currentView = 'overview') =>
      apiRequest('/api/chat', {
        method: 'POST',
        token: tokenRef.current,
        body: {
          message,
          messages: history,
          userRole: role,
          currentView,
        },
      }),
    updateSettings: (payload) =>
      runMutation(
        () =>
          apiRequest('/api/settings', {
            method: 'PUT',
            token: tokenRef.current,
            body: payload,
          }),
        'School settings saved.'
      ),
    payInvoiceOnline: async (invoiceId) => {
      const result = await startMobileRazorpayPayment(invoiceId, tokenRef.current);
      if (result?.snapshot) {
        setSnapshot(result.snapshot);
      } else {
        await refreshWorkspace(tokenRef.current);
      }
      if (result?.status === 'paid') {
        showToast('Online payment verified! Official receipt generated.');
      } else {
        showToast('Returned from payment page. Tap refresh if you completed payment.');
      }
      return result;
    },
  };

  return (
    <MobileCampusContext.Provider value={value}>
      {children}
    </MobileCampusContext.Provider>
  );
}

export function useMobileCampus() {
  const ctx = useContext(MobileCampusContext);
  if (!ctx) {
    throw new Error('useMobileCampus must be used inside MobileCampusProvider');
  }
  return ctx;
}

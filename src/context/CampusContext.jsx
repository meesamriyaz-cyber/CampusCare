import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  applyThemeVariables,
  DEFAULT_SCHOOL_SUMMARY,
  DEFAULT_SETTINGS,
  TIMETABLE_BY_DAY,
} from '../data/campusData';
import { formatShortDateLabel, formatTimeLabel, getTodayIsoDate } from '../utils/dates';
import { resolveApiUrl, resolveWsUrl } from '../utils/api';
import { PROVIDER_NAME, PROVIDER_PLATFORM_NAME } from '../data/providerConfig';
import {
  buildScopeKey,
  enqueueOutboxMutation,
  getAllOutboxItems,
  getOfflineCache,
  getOutboxItems,
  isNetworkOfflineError,
  probeBackendReachable,
  removeOutboxMutation,
  setOfflineCache,
  updateOutboxMutation,
} from '../utils/offlineStore';
import { replayScopedOutbox } from '../utils/offlineSync';

const CampusContext = createContext(null);
const SCHOOL_SLUG_STORAGE_KEY = 'campuscare.schoolSlug';

function readStoredSchoolSlug() {
  if (typeof window === 'undefined') return '';
  try {
    const val = window.localStorage.getItem(SCHOOL_SLUG_STORAGE_KEY) || '';
    return /^[a-z0-9-]{2,64}$/i.test(val.trim()) ? val.trim().toLowerCase() : '';
  } catch {
    return '';
  }
}

function writeStoredSchoolSlug(slug) {
  if (typeof window === 'undefined') return;
  try {
    if (slug && /^[a-z0-9-]{2,64}$/i.test(slug)) {
      window.localStorage.setItem(SCHOOL_SLUG_STORAGE_KEY, slug.toLowerCase());
    } else {
      window.localStorage.removeItem(SCHOOL_SLUG_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

function getUrlRouteInfo() {
  if (typeof window === 'undefined') return { type: 'root', slug: '' };
  const cleaned = (window.location.pathname || '/').replace(/^\/+|\/+$/g, '');
  if (!cleaned) return { type: 'root', slug: '' };
  const firstSegment = cleaned.split('/')[0].toLowerCase();
  if (firstSegment === 'platform') return { type: 'platform', slug: '' };
  return { type: 'school', slug: firstSegment };
}

function syncBrowserUrl(targetPath, replace = false) {
  if (typeof window === 'undefined') return;
  const normalized = targetPath.startsWith('/') ? targetPath : `/${targetPath}`;
  if (window.location.pathname === normalized) return;
  if (replace) {
    window.history.replaceState(null, '', normalized);
  } else {
    window.history.pushState(null, '', normalized);
  }
}

function computeCbseGrade(avg) {
  if (avg >= 91) return 'A1';
  if (avg >= 81) return 'A2';
  if (avg >= 71) return 'B1';
  if (avg >= 61) return 'B2';
  if (avg >= 51) return 'C1';
  if (avg >= 41) return 'C2';
  return 'D';
}

export function CampusProvider({ children }) {
  const queryClient = useQueryClient();

  const initialRoute = getUrlRouteInfo();
  const initialStoredSlug = readStoredSchoolSlug();
  const initialTargetSlug =
    initialRoute.type === 'school'
      ? initialRoute.slug
      : initialRoute.type === 'root'
        ? initialStoredSlug
        : '';

  const [storedSchoolSlug, setStoredSchoolSlug] = useState(initialStoredSlug);
  const [session, setSession] = useState({
    schoolId: initialTargetSlug || 'platform',
    role: initialTargetSlug ? '' : 'saas_admin',
    realm: initialTargetSlug ? 'school' : 'provider',
    authenticated: false,
    ready: false,
  });
  const [currentUser, setCurrentUser] = useState(null);
  const [view, setView] = useState('signin');
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [darkMode, setDarkMode] = useState(false);
  const [toast, setToast] = useState(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [onlineUserIds, setOnlineUserIds] = useState([]);
  const [activeConversationId, setActiveConversationId] = useState('');

  // Offline & automatic sync state
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine !== false
  );
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncVersion, setSyncVersion] = useState(0);
  const [lastSyncedAt, setLastSyncedAt] = useState('');
  const [syncPausedReason, setSyncPausedReason] = useState('');
  const [outboxItems, setOutboxItems] = useState([]);
  const [devicePendingCount, setDevicePendingCount] = useState(0);

  // Bearer token held strictly in React memory (never written to browser storage)
  const tokenRef = useRef('');
  const wsRef = useRef(null);
  const activeConversationIdRef = useRef('');
  const syncingRef = useRef(false);
  const sessionRef = useRef(session);
  const currentUserRef = useRef(currentUser);
  useEffect(() => {
    activeConversationIdRef.current = activeConversationId;
  }, [activeConversationId]);
  useEffect(() => {
    sessionRef.current = session;
    currentUserRef.current = currentUser;
  }, [session, currentUser]);

  const showToast = useCallback((text) => {
    const id = Date.now();
    setToast({ id, text });
    window.setTimeout(() => {
      setToast((curr) => (curr?.id === id ? null : curr));
    }, 3400);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [darkMode]);

  const activeScopeKey =
    session.realm === 'school' && currentUser?.id
      ? buildScopeKey(session.schoolId, currentUser.id, currentUser.role || session.role)
      : '';
  const activeScopeKeyRef = useRef(activeScopeKey);
  activeScopeKeyRef.current = activeScopeKey;

  const apiRequest = useCallback(async (path, options = {}) => {
    const headers = {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    };
    if (tokenRef.current) {
      headers.Authorization = `Bearer ${tokenRef.current}`;
    }
    const targetUrl = resolveApiUrl(path);
    let res;
    try {
      res = await fetch(targetUrl, { ...options, headers });
    } catch (networkErr) {
      let targetOrigin = '';
      try {
        targetOrigin = new URL(targetUrl, window.location.origin).origin;
      } catch {
        targetOrigin = targetUrl;
      }
      setIsOnline(false);
      const err = new Error(
        `You appear to be offline or cannot reach ${targetOrigin}.`
      );
      err.cause = networkErr;
      err.status = 0;
      throw err;
    }
    setIsOnline(true);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || 'Request failed');
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }, []);

  const refreshOutboxState = useCallback(async (scopeOverride) => {
    const targetScope =
      scopeOverride !== undefined ? scopeOverride : activeScopeKeyRef.current;
    const all = await getAllOutboxItems();
    setDevicePendingCount(all.filter((i) => i.status === 'pending').length);
    if (targetScope) {
      setOutboxItems(all.filter((i) => i.scopeKey === targetScope));
    } else {
      setOutboxItems([]);
    }
  }, []);

  // Clear all cached user/school data whenever signing out or switching accounts
  const clearAuthenticatedCaches = useCallback(() => {
    queryClient.removeQueries({ queryKey: ['workspace'] });
    queryClient.removeQueries({ queryKey: ['platformOverview'] });
    queryClient.removeQueries({ queryKey: ['messages'] });
    setOnlineUserIds([]);
    setWsConnected(false);
    setActiveConversationId('');
    setSyncPausedReason('');
  }, [queryClient]);

  // Public schools directory (branding & route resolution only) with offline cache fallback
  const schoolsQuery = useQuery({
    queryKey: ['schools'],
    queryFn: async () => {
      try {
        const res = await apiRequest('/api/schools');
        const list = res.schools || [];
        await setOfflineCache('schools', list);
        return list;
      } catch (err) {
        if (isNetworkOfflineError(err)) {
          const cached = await getOfflineCache('schools');
          if (Array.isArray(cached) && cached.length > 0) return cached;
        }
        throw err;
      }
    },
    retry: (failureCount, err) => !isNetworkOfflineError(err) && failureCount < 1,
    staleTime: 60 * 1000,
  });

  // Public auth status for current school / platform with offline cache fallback
  const authStatusSlug =
    session.schoolId === 'platform' ? 'chinar-valley-rajbagh' : session.schoolId;
  const authStatusQuery = useQuery({
    queryKey: ['authStatus', session.schoolId],
    queryFn: async () => {
      try {
        const status = await apiRequest(
          `/api/auth/status?schoolId=${encodeURIComponent(authStatusSlug)}`
        );
        await setOfflineCache(`authStatus:${authStatusSlug}`, status);
        return status;
      } catch (err) {
        if (isNetworkOfflineError(err)) {
          const cached = await getOfflineCache(`authStatus:${authStatusSlug}`);
          if (cached) return cached;
        }
        throw err;
      }
    },
    retry: (failureCount, err) => !isNetworkOfflineError(err) && failureCount < 1,
    staleTime: 30 * 1000,
  });

  const openSchoolSignInFromRoute = useCallback(
    async (targetSlug, schoolsList) => {
      let status = null;
      try {
        status = await queryClient.fetchQuery({
          queryKey: ['authStatus', targetSlug],
          queryFn: async () => {
            const res = await apiRequest(`/api/auth/status?schoolId=${encodeURIComponent(targetSlug)}`);
            await setOfflineCache(`authStatus:${targetSlug}`, res);
            return res;
          },
          staleTime: 0,
        });
      } catch (err) {
        if (isNetworkOfflineError(err)) {
          status = await getOfflineCache(`authStatus:${targetSlug}`);
        } else {
          throw err;
        }
      }
      if (status?.schools) {
        queryClient.setQueryData(['schools'], status.schools);
        await setOfflineCache('schools', status.schools);
      }
      const cachedSchools = (await getOfflineCache('schools')) || [];
      const validSchools = status?.schools || schoolsList || cachedSchools;
      const slugMatches =
        validSchools.some((s) => s.id === targetSlug) ||
        (typeof navigator !== 'undefined' &&
          navigator.onLine === false &&
          readStoredSchoolSlug() === targetSlug);
      if (!slugMatches) {
        return false;
      }

      // Lock browser to this school slug (routing convenience only; auth is strictly enforced)
      writeStoredSchoolSlug(targetSlug);
      setStoredSchoolSlug(targetSlug);
      syncBrowserUrl(`/${targetSlug}`, true);

      tokenRef.current = '';
      clearAuthenticatedCaches();
      setCurrentUser(null);
      setSelectedStudentId('');
      setSession({
        schoolId: targetSlug,
        role: '',
        realm: 'school',
        authenticated: false,
        ready: true,
      });
      setView('signin');
      return true;
    },
    [apiRequest, clearAuthenticatedCaches, queryClient]
  );

  const openRootPlatform = useCallback(
    async (statusOverride = null, targetUrl = '/') => {
      let status = statusOverride;
      if (!status) {
        try {
          status = await queryClient.fetchQuery({
            queryKey: ['authStatus', 'chinar-valley-rajbagh'],
            queryFn: async () => {
              const res = await apiRequest('/api/auth/status?schoolId=chinar-valley-rajbagh');
              await setOfflineCache('authStatus:chinar-valley-rajbagh', res);
              return res;
            },
            staleTime: 0,
          });
        } catch (err) {
          if (isNetworkOfflineError(err)) {
            status = await getOfflineCache('authStatus:chinar-valley-rajbagh');
          } else {
            throw err;
          }
        }
      }

      syncBrowserUrl(targetUrl, true);
      clearAuthenticatedCaches();
      setSelectedStudentId('');

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        tokenRef.current = '';
        setCurrentUser(null);
        setSession({
          schoolId: 'platform',
          role: 'saas_admin',
          realm: 'provider',
          authenticated: false,
          ready: true,
        });
        setView('signin');
        return;
      }

      if (status?.platformProtected) {
        tokenRef.current = '';
        setCurrentUser(null);
        setSession({
          schoolId: 'platform',
          role: 'saas_admin',
          realm: 'provider',
          authenticated: false,
          ready: true,
        });
        setView('signin');
        return;
      }

      try {
        const loginRes = await apiRequest('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ role: 'saas_admin', schoolId: 'platform', passcode: '' }),
        });
        tokenRef.current = loginRes.token;
        setCurrentUser(loginRes.user || null);
        setSession({
          schoolId: 'platform',
          role: 'saas_admin',
          realm: 'provider',
          authenticated: true,
          ready: true,
        });
        setView('overview');
      } catch {
        tokenRef.current = '';
        setCurrentUser(null);
        setSession({
          schoolId: 'platform',
          role: 'saas_admin',
          realm: 'provider',
          authenticated: false,
          ready: true,
        });
        setView('signin');
      }
    },
    [apiRequest, clearAuthenticatedCaches, queryClient]
  );

  // Bootstrap initial route:
  // 1) /:schoolSlug -> locks browser slug & renders that school's white-labeled Sign-In
  // 2) / with stored slug -> redirects URL to /:slug & renders that school's Sign-In
  // 3) / without stored slug (or /platform) -> opens SaaS Platform at root
  useEffect(() => {
    let cancelled = false;
    async function bootstrapSession() {
      try {
        await refreshOutboxState('');
        let schoolsList = [];
        try {
          schoolsList = await queryClient.fetchQuery({
            queryKey: ['schools'],
            queryFn: async () => {
              const res = await apiRequest('/api/schools');
              const list = res.schools || [];
              await setOfflineCache('schools', list);
              return list;
            },
            staleTime: 0,
          });
        } catch (err) {
          if (isNetworkOfflineError(err)) {
            schoolsList = (await getOfflineCache('schools')) || [];
            if (schoolsList.length > 0) {
              queryClient.setQueryData(['schools'], schoolsList);
            }
          } else {
            throw err;
          }
        }
        if (cancelled || tokenRef.current || sessionRef.current.authenticated) return;

        const route = getUrlRouteInfo();
        const savedSlug = readStoredSchoolSlug();

        if (route.type === 'platform') {
          await openRootPlatform(null, '/platform');
          return;
        }

        const candidateSlug = route.type === 'school' ? route.slug : savedSlug;
        if (candidateSlug) {
          const opened = await openSchoolSignInFromRoute(candidateSlug, schoolsList);
          if (cancelled || tokenRef.current || sessionRef.current.authenticated) return;
          if (opened) return;

          if (navigator.onLine !== false) {
            writeStoredSchoolSlug('');
            setStoredSchoolSlug('');
            if (route.type === 'school') {
              showToast(`School "${candidateSlug}" was not found. Opened CampusCare Cloud.`);
            }
          } else {
            setSession({
              schoolId: candidateSlug,
              role: '',
              realm: 'school',
              authenticated: false,
              ready: true,
            });
            setView('signin');
            return;
          }
        }

        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
          setSession({
            schoolId: savedSlug || 'platform',
            role: savedSlug ? '' : 'saas_admin',
            realm: savedSlug ? 'school' : 'provider',
            authenticated: false,
            ready: true,
          });
          setView('signin');
          return;
        }

        await openRootPlatform(null, '/');
      } catch {
        setSession((prev) => ({ ...prev, ready: true }));
      }
    }
    if (tokenRef.current || sessionRef.current.authenticated) return undefined;
    bootstrapSession();
    return () => {
      cancelled = true;
    };
  }, [apiRequest, openRootPlatform, openSchoolSignInFromRoute, queryClient, refreshOutboxState, showToast]);

  // Handle browser Back/Forward navigation between / and /:schoolSlug
  useEffect(() => {
    const onPopState = async () => {
      const route = getUrlRouteInfo();
      const currentSchools = queryClient.getQueryData(['schools']) || [];
      if (route.type === 'platform') {
        await openRootPlatform(null, '/platform');
        return;
      }
      if (route.type === 'school') {
        const opened = await openSchoolSignInFromRoute(route.slug, currentSchools);
        if (!opened) {
          await openRootPlatform(null, '/');
        }
        return;
      }
      const saved = readStoredSchoolSlug();
      if (saved) {
        await openSchoolSignInFromRoute(saved, currentSchools);
      } else {
        await openRootPlatform(null, '/');
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [openRootPlatform, openSchoolSignInFromRoute, queryClient]);

  // TanStack Query: Strictly isolated per (schoolId, userId) workspace cache with IndexedDB read-through
  const activeWorkspaceKey = ['workspace', session.schoolId, currentUser?.id || 'anon'];

  const workspaceQuery = useQuery({
    queryKey: activeWorkspaceKey,
    queryFn: async () => {
      const cacheKey = activeScopeKey ? `workspace:${activeScopeKey}` : '';
      try {
        const data = await apiRequest('/api/workspace');
        if (cacheKey) await setOfflineCache(cacheKey, data);
        setLastSyncedAt(new Date().toISOString());
        return data;
      } catch (err) {
        if (isNetworkOfflineError(err) && cacheKey) {
          const cached = await getOfflineCache(cacheKey);
          if (cached) return cached;
        }
        throw err;
      }
    },
    enabled:
      session.ready &&
      session.authenticated &&
      session.realm === 'school' &&
      Boolean(currentUser?.id) &&
      Boolean(tokenRef.current),
    placeholderData: keepPreviousData,
    retry: (failureCount, err) => !isNetworkOfflineError(err) && failureCount < 1,
    staleTime: 30 * 1000,
  });

  // TanStack Query: Isolated SaaS Provider portfolio overview cache with offline fallback
  const platformQuery = useQuery({
    queryKey: ['platformOverview'],
    queryFn: async () => {
      try {
        const data = await apiRequest('/api/platform/overview');
        await setOfflineCache('platformOverview', data);
        return data;
      } catch (err) {
        if (isNetworkOfflineError(err)) {
          const cached = await getOfflineCache('platformOverview');
          if (cached) return cached;
        }
        throw err;
      }
    },
    enabled:
      session.ready &&
      session.authenticated &&
      session.realm === 'provider' &&
      session.role === 'saas_admin' &&
      Boolean(tokenRef.current),
    retry: (failureCount, err) => !isNetworkOfflineError(err) && failureCount < 1,
    staleTime: 20 * 1000,
  });

  // TanStack Query: Isolated school-tenant messaging caches with IndexedDB fallback
  const messagesEnabled =
    session.ready &&
    session.authenticated &&
    session.realm === 'school' &&
    Boolean(currentUser?.id) &&
    Boolean(tokenRef.current);

  const conversationsKey = ['messages', session.schoolId, currentUser?.id || 'anon', 'conversations'];
  const contactsKey = ['messages', session.schoolId, currentUser?.id || 'anon', 'contacts'];

  const conversationsQuery = useQuery({
    queryKey: conversationsKey,
    queryFn: async () => {
      const cacheKey = activeScopeKey ? `conversations:${activeScopeKey}` : '';
      try {
        const data = await apiRequest('/api/messages/conversations');
        if (cacheKey) await setOfflineCache(cacheKey, data);
        return data;
      } catch (err) {
        if (isNetworkOfflineError(err) && cacheKey) {
          const cached = await getOfflineCache(cacheKey);
          if (cached) return cached;
        }
        throw err;
      }
    },
    enabled: messagesEnabled,
    retry: (failureCount, err) => !isNetworkOfflineError(err) && failureCount < 1,
    staleTime: 15 * 1000,
  });

  const contactsQuery = useQuery({
    queryKey: contactsKey,
    queryFn: async () => {
      const cacheKey = activeScopeKey ? `contacts:${activeScopeKey}` : '';
      try {
        const data = await apiRequest('/api/messages/contacts');
        if (cacheKey) await setOfflineCache(cacheKey, data);
        return data;
      } catch (err) {
        if (isNetworkOfflineError(err) && cacheKey) {
          const cached = await getOfflineCache(cacheKey);
          if (cached) return cached;
        }
        throw err;
      }
    },
    enabled: messagesEnabled,
    retry: (failureCount, err) => !isNetworkOfflineError(err) && failureCount < 1,
    staleTime: 30 * 1000,
  });

  useEffect(() => {
    if (Array.isArray(conversationsQuery.data?.onlineUserIds)) {
      setOnlineUserIds(conversationsQuery.data.onlineUserIds);
    }
  }, [conversationsQuery.data?.onlineUserIds]);

  // Real WebSocket messaging client (authenticates strictly via post-connect JSON frame, never URL query string)
  useEffect(() => {
    if (!messagesEnabled) {
      if (wsRef.current) {
        try {
          wsRef.current.close(1000, 'Signed out');
        } catch {
          // ignore
        }
        wsRef.current = null;
      }
      setWsConnected(false);
      setOnlineUserIds([]);
      return undefined;
    }

    let cancelled = false;
    let reconnectTimer = null;
    let reconnectAttempt = 0;
    const schoolIdForSocket = session.schoolId;
    const userIdForSocket = currentUser?.id || 'anon';
    const convsKey = ['messages', schoolIdForSocket, userIdForSocket, 'conversations'];
    const cKey = ['messages', schoolIdForSocket, userIdForSocket, 'contacts'];

    const connect = () => {
      if (cancelled || !tokenRef.current) return;
      const socket = new WebSocket(resolveWsUrl('/ws/messages'));
      wsRef.current = socket;

      socket.onopen = () => {
        if (cancelled) {
          socket.close(1000, 'Cancelled');
          return;
        }
        socket.send(JSON.stringify({ type: 'auth', token: tokenRef.current }));
      };

      socket.onmessage = (event) => {
        let payload = null;
        try {
          payload = JSON.parse(event.data);
        } catch {
          return;
        }
        if (!payload || typeof payload !== 'object') return;

        if (payload.type === 'auth:ok') {
          setWsConnected(true);
          if (Array.isArray(payload.onlineUserIds)) {
            setOnlineUserIds(payload.onlineUserIds);
          }
          // Full state sync on reconnect to avoid missing updates made while offline
          if (reconnectAttempt > 0) {
            queryClient.invalidateQueries({ queryKey: ['workspace', schoolIdForSocket] });
            queryClient.invalidateQueries({ queryKey: ['transport', schoolIdForSocket] });
            queryClient.invalidateQueries({ queryKey: convsKey });
            queryClient.invalidateQueries({ queryKey: cKey });
            if (activeConversationIdRef.current) {
              queryClient.invalidateQueries({
                queryKey: [
                  'messages',
                  schoolIdForSocket,
                  userIdForSocket,
                  'thread',
                  activeConversationIdRef.current,
                ],
              });
            }
          }
          reconnectAttempt = 0;
          return;
        }

        if (payload.type === 'presence:update') {
          if (Array.isArray(payload.onlineUserIds)) {
            setOnlineUserIds(payload.onlineUserIds);
          }
          queryClient.setQueryData(cKey, (prev) => {
            if (!prev?.contacts) return prev;
            const onlineSet = new Set(payload.onlineUserIds || []);
            return {
              ...prev,
              contacts: prev.contacts.map((c) => ({ ...c, online: onlineSet.has(c.id) })),
            };
          });
          return;
        }

        if (payload.type === 'message:created' && payload.message && payload.conversationId) {
          const threadKey = [
            'messages',
            schoolIdForSocket,
            userIdForSocket,
            'thread',
            payload.conversationId,
          ];
          queryClient.setQueryData(threadKey, (prev) => {
            if (!prev) return prev;
            const exists = (prev.messages || []).some(
              (m) =>
                m.id === payload.message.id ||
                (m.clientMsgId && m.clientMsgId === payload.message.clientMsgId)
            );
            if (exists) return prev;
            return {
              ...prev,
              messages: [...(prev.messages || []), payload.message],
            };
          });
          queryClient.invalidateQueries({ queryKey: convsKey });
          return;
        }

        if (payload.type === 'conversation:read' && payload.conversationId && payload.userId) {
          const threadKey = [
            'messages',
            schoolIdForSocket,
            userIdForSocket,
            'thread',
            payload.conversationId,
          ];
          queryClient.setQueryData(threadKey, (prev) => {
            if (!prev) return prev;
            return {
              ...prev,
              messages: (prev.messages || []).map((m) =>
                (m.readBy || []).includes(payload.userId)
                  ? m
                  : { ...m, readBy: [...(m.readBy || []), payload.userId] }
              ),
            };
          });
          if (payload.userId === userIdForSocket) {
            queryClient.invalidateQueries({ queryKey: convsKey });
          }
          return;
        }

        if (payload.type === 'workspace:updated') {
          queryClient.invalidateQueries({ queryKey: ['workspace', schoolIdForSocket] });
        }

        if (payload.type === 'transport:ping' || payload.type === 'transport:updated') {
          queryClient.invalidateQueries({ queryKey: ['transport', schoolIdForSocket] });
        }
      };

      socket.onclose = (ev) => {
        if (wsRef.current === socket) wsRef.current = null;
        setWsConnected(false);
        if (cancelled || !tokenRef.current) return;
        // Stop reconnecting on permanent auth/tenant rejection
        if (ev.code === 4001 || ev.code === 4003) return;
        reconnectAttempt += 1;
        const delay = Math.min(15000, 1000 * Math.pow(1.6, Math.min(reconnectAttempt, 6)));
        reconnectTimer = window.setTimeout(connect, delay);
      };

      socket.onerror = () => {
        // Handled cleanly by onclose backoff
      };
    };

    connect();

    return () => {
      cancelled = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      if (wsRef.current) {
        try {
          wsRef.current.close(1000, 'Switching context');
        } catch {
          // ignore
        }
        wsRef.current = null;
      }
      setWsConnected(false);
    };
  }, [currentUser?.id, messagesEnabled, queryClient, session.schoolId]);

  const snapshot =
    session.realm === 'school' && session.authenticated ? workspaceQuery.data : null;

  const schools = snapshot?.schools || schoolsQuery.data || [DEFAULT_SCHOOL_SUMMARY];
  const activeSchool =
    snapshot?.school || schools.find((s) => s.id === session.schoolId) || DEFAULT_SCHOOL_SUMMARY;

  // Apply white-label CSS variables, favicon & theme-color per active customer school, or reset in SaaS Provider Console
  useEffect(() => {
    const inProviderConsole =
      session.realm === 'provider' || session.schoolId === 'platform';
    applyThemeVariables(activeSchool?.branding, inProviderConsole, activeSchool?.name);
    if (typeof document !== 'undefined') {
      document.title = inProviderConsole
        ? `${PROVIDER_NAME} · ${PROVIDER_PLATFORM_NAME}`
        : `${activeSchool?.name || 'CampusCare'} — School Portal`;
    }
  }, [activeSchool?.branding, activeSchool?.name, session.realm, session.schoolId]);

  // Keep selectedStudentId valid inside the current user's scoped list
  useEffect(() => {
    const list = snapshot?.students;
    if (!list || list.length === 0) {
      if (selectedStudentId) setSelectedStudentId('');
      return;
    }
    if (!list.some((s) => s.id === selectedStudentId)) {
      setSelectedStudentId(list[0].id);
    }
  }, [snapshot?.students, selectedStudentId]);

  const syncSnapshotCaches = useCallback(
    (nextSnapshot) => {
      if (!nextSnapshot || typeof nextSnapshot !== 'object') return;
      const targetSchoolId = nextSnapshot.school?.id || sessionRef.current.schoolId;
      const targetUserId = nextSnapshot.currentUser?.id || currentUserRef.current?.id || 'anon';
      const targetRole =
        nextSnapshot.currentUser?.role || currentUserRef.current?.role || sessionRef.current.role;
      queryClient.setQueryData(['workspace', targetSchoolId, targetUserId], nextSnapshot);
      if (targetUserId !== 'anon' && targetSchoolId && targetSchoolId !== 'platform') {
        const targetScope = buildScopeKey(targetSchoolId, targetUserId, targetRole);
        setOfflineCache(`workspace:${targetScope}`, nextSnapshot);
      }
      if (nextSnapshot.schools && sessionRef.current.role === 'school_admin') {
        queryClient.setQueryData(['schools'], nextSnapshot.schools);
        setOfflineCache('schools', nextSnapshot.schools);
      }
    },
    [queryClient]
  );

  // Automatic FIFO replay of queued offline mutations for the active user/school ONLY
  const syncPendingMutations = useCallback(
    async ({ skipProbe = false, manual = false } = {}) => {
      const sess = sessionRef.current;
      const user = currentUserRef.current;
      if (
        syncingRef.current ||
        sess.realm !== 'school' ||
        !sess.authenticated ||
        !user?.id ||
        !tokenRef.current
      ) {
        return { syncedCount: 0, failedCount: 0, stoppedOffline: false, authExpired: false };
      }

      const scopeKey = buildScopeKey(sess.schoolId, user.id, user.role || sess.role);
      const currentScoped = await getOutboxItems(scopeKey);
      const pendingBefore = currentScoped.filter((item) => item.status === 'pending').length;

      if (pendingBefore === 0 && !manual) {
        await refreshOutboxState(scopeKey);
        return { syncedCount: 0, failedCount: 0, stoppedOffline: false, authExpired: false };
      }

      if (!skipProbe) {
        const reachable = await probeBackendReachable(resolveApiUrl('/api/health'));
        if (!reachable) {
          setIsOnline(false);
          if (manual) {
            showToast('Still offline. Queued changes remain safely saved on this device.');
          }
          return { syncedCount: 0, failedCount: 0, stoppedOffline: true, authExpired: false };
        }
        setIsOnline(true);
      }

      if (pendingBefore === 0) {
        await queryClient.invalidateQueries({ queryKey: ['workspace', sess.schoolId, user.id] });
        setLastSyncedAt(new Date().toISOString());
        if (manual) showToast('Everything is already up to date.');
        return { syncedCount: 0, failedCount: 0, stoppedOffline: false, authExpired: false };
      }

      syncingRef.current = true;
      setIsSyncing(true);
      setSyncPausedReason('');
      try {
        const result = await replayScopedOutbox({
          scopeKey,
          executeRequest: apiRequest,
          onSnapshot: (snap) => syncSnapshotCaches(snap),
          onOfflineDetected: () => setIsOnline(false),
          onAuthExpired: () => {
            setSyncPausedReason('session-expired');
            showToast('Session expired — sign in again to sync queued changes.');
          },
          onProgress: (remaining) => {
            setOutboxItems(remaining);
          },
        });

        await refreshOutboxState(scopeKey);

        if (result.syncedCount > 0) {
          setLastSyncedAt(new Date().toISOString());
          setSyncVersion((v) => v + 1);
          await Promise.all([
            queryClient.invalidateQueries({ queryKey: ['workspace', sess.schoolId, user.id] }),
            queryClient.invalidateQueries({ queryKey: ['messages', sess.schoolId, user.id] }),
            queryClient.invalidateQueries({ queryKey: ['transport', sess.schoolId] }),
          ]);
          const suffix =
            result.failedCount > 0
              ? ` ${result.failedCount} change(s) need review.`
              : '';
          showToast(
            `Synced ${result.syncedCount} offline change${result.syncedCount === 1 ? '' : 's'}.${suffix}`
          );
        } else if (result.failedCount > 0) {
          showToast(
            `${result.failedCount} queued change${result.failedCount === 1 ? '' : 's'} need attention.`
          );
        } else if (result.stoppedOffline && manual) {
          showToast('Connection lost mid-sync. Remaining changes will retry automatically.');
        }

        return result;
      } finally {
        syncingRef.current = false;
        setIsSyncing(false);
      }
    },
    [apiRequest, queryClient, refreshOutboxState, showToast, syncSnapshotCaches]
  );

  // Load scoped outbox when account/school changes and auto-sync when online
  useEffect(() => {
    refreshOutboxState(activeScopeKey);
    if (!activeScopeKey || !session.authenticated || !tokenRef.current) return;
    if (typeof navigator !== 'undefined' && navigator.onLine !== false) {
      getOutboxItems(activeScopeKey).then((items) => {
        if (items.some((i) => i.status === 'pending')) {
          syncPendingMutations({ skipProbe: false, manual: false });
        }
      });
    }
  }, [activeScopeKey, refreshOutboxState, session.authenticated, syncPendingMutations]);

  // Listen for browser online/offline transitions & tab visibility recovery
  useEffect(() => {
    const handleOnline = async () => {
      const reachable = await probeBackendReachable(resolveApiUrl('/api/health'));
      setIsOnline(reachable);
      if (reachable) {
        const result = await syncPendingMutations({ skipProbe: true, manual: false });
        const sess = sessionRef.current;
        const user = currentUserRef.current;
        if (
          result.syncedCount === 0 &&
          sess.realm === 'school' &&
          sess.authenticated &&
          user?.id
        ) {
          queryClient.invalidateQueries({ queryKey: ['workspace', sess.schoolId, user.id] });
          queryClient.invalidateQueries({ queryKey: ['messages', sess.schoolId, user.id] });
        }
      }
    };
    const handleOffline = () => {
      setIsOnline(false);
    };
    const handleVisibility = () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      syncPendingMutations({ skipProbe: false, manual: false });
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [queryClient, syncPendingMutations]);

  const pendingCount = outboxItems.filter((item) => item.status === 'pending').length;
  const failedMutations = outboxItems.filter((item) => item.status === 'failed');

  // Lightweight background retry strictly while queued items exist
  useEffect(() => {
    if (!activeScopeKey || !session.authenticated || pendingCount === 0) return undefined;
    const timer = window.setInterval(() => {
      syncPendingMutations({ skipProbe: false, manual: false });
    }, 30000);
    return () => window.clearInterval(timer);
  }, [activeScopeKey, pendingCount, session.authenticated, syncPendingMutations]);

  const retryFailedMutation = useCallback(
    async (id) => {
      await updateOutboxMutation(id, { status: 'pending', lastError: '' });
      await refreshOutboxState(activeScopeKey);
      await syncPendingMutations({ skipProbe: false, manual: true });
    },
    [activeScopeKey, refreshOutboxState, syncPendingMutations]
  );

  const retryAllFailedMutations = useCallback(async () => {
    const failed = (await getOutboxItems(activeScopeKey)).filter((i) => i.status === 'failed');
    if (failed.length === 0) return;
    await Promise.all(
      failed.map((item) => updateOutboxMutation(item.id, { status: 'pending', lastError: '' }))
    );
    await refreshOutboxState(activeScopeKey);
    await syncPendingMutations({ skipProbe: false, manual: true });
  }, [activeScopeKey, refreshOutboxState, syncPendingMutations]);

  const queueOfflineMutation = useCallback(
    async ({ method = 'POST', path, body, label, category = 'Workspace', dedupeKey = '' }) => {
      const sess = sessionRef.current;
      const user = currentUserRef.current;
      const scope =
        sess.realm === 'school' && user?.id
          ? buildScopeKey(sess.schoolId, user.id, user.role || sess.role)
          : '';
      if (!scope || !path) {
        throw new Error('Sign in to queue offline updates.');
      }
      const item = await enqueueOutboxMutation({
        scopeKey: scope,
        schoolId: sess.schoolId,
        userId: user.id,
        role: user.role || sess.role,
        method,
        path,
        body,
        label: label || 'Queued update',
        category,
        dedupeKey,
      });
      await refreshOutboxState(scope);
      return item;
    },
    [refreshOutboxState]
  );

  const discardQueuedMutation = useCallback(
    async (id) => {
      await removeOutboxMutation(id);
      await refreshOutboxState(activeScopeKey);
      if (sessionRef.current.authenticated && navigator.onLine !== false) {
        queryClient.invalidateQueries({ queryKey: activeWorkspaceKey });
      }
      showToast('Queued change discarded.');
    },
    [activeScopeKey, activeWorkspaceKey, queryClient, refreshOutboxState, showToast]
  );

  const refreshWorkspace = useCallback(async () => {
    if (session.realm === 'provider') {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        showToast('You are offline. Reconnect to refresh provider portfolio.');
        return;
      }
      await queryClient.invalidateQueries({ queryKey: ['platformOverview'] });
      showToast('SaaS Provider portfolio synchronized with server.');
      return;
    }
    if (pendingCount > 0) {
      await syncPendingMutations({ skipProbe: false, manual: true });
      return;
    }
    const reachable = await probeBackendReachable(resolveApiUrl('/api/health'));
    setIsOnline(reachable);
    if (!reachable) {
      showToast('Offline mode — showing latest cached school data.');
      return;
    }
    await queryClient.invalidateQueries({ queryKey: activeWorkspaceKey });
    setLastSyncedAt(new Date().toISOString());
    showToast('Your workspace cache has been refreshed.');
  }, [activeWorkspaceKey, pendingCount, queryClient, session.realm, showToast, syncPendingMutations]);

  const refreshPlatform = useCallback(async () => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      showToast('You are offline. Reconnect to refresh customer schools.');
      return;
    }
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['platformOverview'] }),
      queryClient.invalidateQueries({ queryKey: ['schools'] }),
    ]);
    showToast('Customer school portfolio refreshed.');
  }, [queryClient, showToast]);

  // Open a customer school site's white-labeled sign-in screen (used by SaaS Provider "Open Site")
  const switchSchool = async (nextSchoolId) => {
    if (!nextSchoolId) return;
    const opened = await openSchoolSignInFromRoute(nextSchoolId, schools);
    if (opened) {
      showToast(`Opened /${nextSchoolId} sign-in portal.`);
    } else {
      showToast('Selected school site was not found.');
    }
  };

  const enterProviderConsole = async (passcode = '') => {
    const res = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ role: 'saas_admin', schoolId: 'platform', passcode }),
    });
    tokenRef.current = res.token;
    clearAuthenticatedCaches();
    writeStoredSchoolSlug('');
    setStoredSchoolSlug('');
    syncBrowserUrl('/');
    setCurrentUser(res.user || null);
    setSession({
      schoolId: 'platform',
      role: 'saas_admin',
      realm: 'provider',
      authenticated: true,
      ready: true,
    });
    setView('overview');
    await queryClient.fetchQuery({
      queryKey: ['platformOverview'],
      queryFn: () => apiRequest('/api/platform/overview'),
      staleTime: 0,
    });
    return res;
  };

  const exitToPlatformRoot = async () => {
    writeStoredSchoolSlug('');
    setStoredSchoolSlug('');
    syncBrowserUrl('/');
    await openRootPlatform(null, '/');
    showToast(`Returned to ${PROVIDER_NAME}.`);
  };

  const lookupAccountEmail = async (targetSchoolId, email) => {
    return apiRequest('/api/auth/lookup', {
      method: 'POST',
      body: JSON.stringify({ schoolId: targetSchoolId, email }),
    });
  };

  const finishSchoolLogin = async (res) => {
    tokenRef.current = res.token;
    clearAuthenticatedCaches();
    writeStoredSchoolSlug(res.schoolId);
    setStoredSchoolSlug(res.schoolId);
    syncBrowserUrl(`/${res.schoolId}`);
    setCurrentUser(res.user);
    setSelectedStudentId(res.user?.linkedStudentIds?.[0] || '');
    setSession({
      schoolId: res.schoolId,
      role: res.user.role,
      realm: 'school',
      authenticated: true,
      ready: true,
    });
    setView('overview');
    const initialSnap = await queryClient.fetchQuery({
      queryKey: ['workspace', res.schoolId, res.user.id],
      queryFn: () => apiRequest('/api/workspace'),
      staleTime: 0,
    });
    const loginScopeKey = buildScopeKey(res.schoolId, res.user.id, res.user.role);
    if (initialSnap) {
      await setOfflineCache(`workspace:${loginScopeKey}`, initialSnap);
      setLastSyncedAt(new Date().toISOString());
    }
    return res;
  };

  const loginWithCredentials = async ({ schoolId: targetSchoolId, email, password }) => {
    const res = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ schoolId: targetSchoolId, email, password }),
    });
    return finishSchoolLogin(res);
  };

  const activateAccount = async ({ schoolId: targetSchoolId, email, password }) => {
    const res = await apiRequest('/api/auth/activate', {
      method: 'POST',
      body: JSON.stringify({ schoolId: targetSchoolId, email, password }),
    });
    return finishSchoolLogin(res);
  };

  const logout = useCallback(() => {
    const savedPending = pendingCount;
    tokenRef.current = '';
    clearAuthenticatedCaches();
    setCurrentUser(null);
    setSelectedStudentId('');
    setSession((prev) => ({
      ...prev,
      role: prev.realm === 'provider' ? 'saas_admin' : '',
      authenticated: false,
      ready: true,
    }));
    setView('signin');
    refreshOutboxState('');
    showToast(
      savedPending > 0
        ? `Signed out. ${savedPending} offline change${savedPending === 1 ? '' : 's'} remain saved on this device for your next sign-in.`
        : 'Signed out cleanly. Your session token has been cleared.'
    );
  }, [clearAuthenticatedCaches, pendingCount, refreshOutboxState, showToast]);

  // SaaS Provider Mutations (/api/platform/*)
  const onboardCustomerSchoolMutation = useMutation({
    mutationFn: (payload) =>
      apiRequest('/api/platform/schools', { method: 'POST', body: JSON.stringify(payload) }),
    onSuccess: (res) => {
      if (res.platform) {
        queryClient.setQueryData(['platformOverview'], res.platform);
      }
      if (res.schools) {
        queryClient.setQueryData(['schools'], res.schools);
      }
      showToast(`${res.school?.name} onboarded with custom theme & plan.`);
    },
    onError: (err) => showToast(err.message || 'Unable to onboard customer school.'),
  });

  const updateCustomerSchoolMutation = useMutation({
    mutationFn: ({ schoolId: targetId, ...payload }) =>
      apiRequest(`/api/platform/schools/${encodeURIComponent(targetId)}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    onSuccess: (platformData) => {
      queryClient.setQueryData(['platformOverview'], platformData);
      queryClient.invalidateQueries({ queryKey: ['schools'] });
      queryClient.invalidateQueries({ queryKey: ['workspace'] });
      showToast('Customer school theme & plan updated.');
    },
    onError: (err) => showToast(err.message || 'Unable to update customer school.'),
  });

  // School Admin User Account Management Mutations
  const createSchoolUserMutation = useMutation({
    mutationFn: (payload) =>
      apiRequest('/api/school-admin/users', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: (res) => {
      if (res.snapshot) syncSnapshotCaches(res.snapshot);
      showToast(`Account created for ${res.user?.name}.`);
    },
    onError: (err) => showToast(err.message || 'Unable to create user account.'),
  });

  const resetSchoolUserPasswordMutation = useMutation({
    mutationFn: ({ userId, password }) =>
      apiRequest(`/api/school-admin/users/${encodeURIComponent(userId)}/password`, {
        method: 'PATCH',
        body: JSON.stringify({ password }),
      }),
    onSuccess: (nextSnap) => {
      syncSnapshotCaches(nextSnap);
      showToast('Account password updated securely.');
    },
    onError: (err) => showToast(err.message || 'Unable to update account password.'),
  });

  const toggleSchoolUserStatusMutation = useMutation({
    mutationFn: ({ userId, status }) =>
      apiRequest(`/api/school-admin/users/${encodeURIComponent(userId)}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
    onSuccess: (nextSnap, vars) => {
      syncSnapshotCaches(nextSnap);
      showToast(`Account marked ${vars.status}.`);
    },
    onError: (err) => showToast(err.message || 'Unable to update account status.'),
  });

  const updateSchoolUserMutation = useMutation({
    mutationFn: ({ userId, ...payload }) =>
      apiRequest(`/api/school-admin/users/${encodeURIComponent(userId)}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    onSuccess: (res) => {
      if (res.snapshot) syncSnapshotCaches(res.snapshot);
      showToast(`Updated account for ${res.user?.name || 'user'}.`);
    },
    onError: (err) => showToast(err.message || 'Unable to update user account.'),
  });

  const deleteSchoolUserMutation = useMutation({
    mutationFn: (userId) =>
      apiRequest(`/api/school-admin/users/${encodeURIComponent(userId)}`, {
        method: 'DELETE',
      }),
    onSuccess: (nextSnap) => {
      syncSnapshotCaches(nextSnap);
      showToast('User account removed from this school.');
    },
    onError: (err) => showToast(err.message || 'Unable to remove user account.'),
  });

  // Helper to persist optimistic roll updates for non-today dates in offline cache
  const patchCachedAttendanceDate = useCallback(
    async (dateStr, patcher) => {
      if (!activeScopeKey || !dateStr) return;
      const cacheKey = `attendance:${activeScopeKey}:${dateStr}`;
      const existing = await getOfflineCache(cacheKey);
      if (existing && typeof existing === 'object') {
        await setOfflineCache(cacheKey, patcher(existing));
      }
    },
    [activeScopeKey]
  );

  // Guard helper for actions that fundamentally require a live server response
  const requireOnlineGuard = (label = 'This action') => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      throw new Error(`${label} requires an internet connection.`);
    }
  };

  // Offline-first optimistic workspace mutation factory
  const createWorkspaceMutation = (mutationFn, updaterFn, toastMsg, offlineConfig = null) =>
    useMutation({
      mutationFn: async (vars) => {
        const meta = typeof offlineConfig === 'function' ? offlineConfig(vars) : offlineConfig;
        const canQueue = Boolean(meta?.path && activeScopeKey);

        const queueOffline = async () => {
          const item = await enqueueOutboxMutation({
            scopeKey: activeScopeKey,
            schoolId: sessionRef.current.schoolId,
            userId: currentUserRef.current?.id || '',
            role: currentUserRef.current?.role || sessionRef.current.role,
            method: meta.method || 'POST',
            path: meta.path,
            body: meta.body,
            label: meta.label || 'School update',
            category: meta.category || 'Workspace',
            dedupeKey: meta.dedupeKey || '',
          });
          await refreshOutboxState(activeScopeKey);
          const latestCached = queryClient.getQueryData(activeWorkspaceKey);
          if (latestCached) {
            await setOfflineCache(`workspace:${activeScopeKey}`, latestCached);
          }
          if (typeof meta.onQueuedOffline === 'function') {
            await meta.onQueuedOffline(vars);
          }
          return { __queuedOffline: true, item };
        };

        if (canQueue && typeof navigator !== 'undefined' && navigator.onLine === false) {
          setIsOnline(false);
          return queueOffline();
        }

        try {
          const data = await mutationFn(vars);
          return { __queuedOffline: false, data };
        } catch (err) {
          if (canQueue && isNetworkOfflineError(err)) {
            setIsOnline(false);
            return queueOffline();
          }
          throw err;
        }
      },
      onMutate: async (vars) => {
        if (!updaterFn) return undefined;
        await queryClient.cancelQueries({ queryKey: activeWorkspaceKey });
        const previous = queryClient.getQueryData(activeWorkspaceKey);
        if (previous) {
          queryClient.setQueryData(activeWorkspaceKey, updaterFn(previous, vars));
        }
        return { previous };
      },
      onError: (err, _vars, context) => {
        if (context?.previous) {
          queryClient.setQueryData(activeWorkspaceKey, context.previous);
        }
        showToast(err.message || 'Action failed.');
      },
      onSuccess: (result, vars) => {
        if (result?.__queuedOffline) {
          const label = result.item?.label || 'Change';
          showToast(`${label} saved offline — will sync when connected.`);
          return;
        }
        const nextSnap = result?.data;
        if (nextSnap?.snapshot) {
          syncSnapshotCaches(nextSnap.snapshot);
        } else {
          syncSnapshotCaches(nextSnap);
        }
        if (toastMsg) {
          showToast(typeof toastMsg === 'function' ? toastMsg(nextSnap, vars) : toastMsg);
        }
      },
    });

  const nudgeMutation = createWorkspaceMutation(
    (id) => apiRequest(`/api/triage/${encodeURIComponent(id)}/nudge`, { method: 'POST' }),
    (prev, id) => ({
      ...prev,
      triageItems: prev.triageItems.map((item) =>
        item.id === id ? { ...item, nudged: true } : item
      ),
    }),
    'WhatsApp & app reminder sent to class teacher.',
    (id) => ({
      method: 'POST',
      path: `/api/triage/${encodeURIComponent(id)}/nudge`,
      label: 'Homeroom reminder',
      category: 'Attendance',
      dedupeKey: `triage:nudge:${id}`,
    })
  );

  const verifyAllMutation = createWorkspaceMutation(
    () => apiRequest('/api/triage/verify-all', { method: 'POST' }),
    (prev) => ({
      ...prev,
      triageItems: prev.triageItems.map((item) => ({ ...item, nudged: true })),
    }),
    `All open class rolls verified for ${snapshot?.school?.shortName || 'school'}.`,
    () => ({
      method: 'POST',
      path: '/api/triage/verify-all',
      label: 'Verify all open rolls',
      category: 'Attendance',
      dedupeKey: 'triage:verify-all',
    })
  );

  const enrollStudentMutation = useMutation({
    mutationFn: (input) => {
      requireOnlineGuard('Admitting a new student');
      return apiRequest('/api/students', { method: 'POST', body: JSON.stringify(input) });
    },
    onSuccess: (result) => {
      syncSnapshotCaches(result.snapshot);
      if (result.student?.id) {
        setSelectedStudentId(result.student.id);
        showToast(
          `${result.student.name} (${result.student.id}) admitted to ${result.student.campusName}.`
        );
      }
    },
    onError: (err) => showToast(err.message || 'Unable to admit student.'),
  });

  const updateStudentMutation = createWorkspaceMutation(
    ({ studentId, ...payload }) =>
      apiRequest(`/api/students/${encodeURIComponent(studentId)}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    (prev, { studentId, ...payload }) => ({
      ...prev,
      students: (prev.students || []).map((s) =>
        s.id === studentId ? { ...s, ...payload } : s
      ),
    }),
    (result) => `${result?.student?.name || 'Student'} record updated and synced.`,
    ({ studentId, ...payload }) => ({
      method: 'PATCH',
      path: `/api/students/${encodeURIComponent(studentId)}`,
      body: payload,
      label: `Update student ${studentId}`,
      category: 'Students',
      dedupeKey: `student:update:${studentId}`,
    })
  );

  const deleteStudentMutation = useMutation({
    mutationFn: (studentId) => {
      requireOnlineGuard('Withdrawing a student');
      return apiRequest(`/api/students/${encodeURIComponent(studentId)}`, {
        method: 'DELETE',
      });
    },
    onSuccess: (nextSnap) => {
      syncSnapshotCaches(nextSnap);
      setSelectedStudentId(nextSnap?.students?.[0]?.id || '');
      showToast('Student withdrawn and removed from roll & gradebook.');
    },
    onError: (err) => showToast(err.message || 'Unable to withdraw student.'),
  });

  const addNoteMutation = createWorkspaceMutation(
    ({ studentId, note }) =>
      apiRequest(`/api/students/${encodeURIComponent(studentId)}/notes`, {
        method: 'POST',
        body: JSON.stringify({ note }),
      }),
    (prev, { studentId, note }) => ({
      ...prev,
      students: prev.students.map((s) =>
        s.id === studentId ? { ...s, advisorNotes: [note, ...s.advisorNotes] } : s
      ),
    }),
    'Advisor note saved to student care record.',
    ({ studentId, note }) => ({
      method: 'POST',
      path: `/api/students/${encodeURIComponent(studentId)}/notes`,
      body: { note },
      label: `Advisor note (${studentId})`,
      category: 'Students',
    })
  );

  const fetchAttendanceByDate = useCallback(
    async (dateStr) => {
      const targetDate = dateStr || getTodayIsoDate();
      const cacheKey = activeScopeKey ? `attendance:${activeScopeKey}:${targetDate}` : '';
      try {
        const res = await apiRequest(`/api/attendance?date=${encodeURIComponent(targetDate)}`);
        if (cacheKey) await setOfflineCache(cacheKey, res);
        return res;
      } catch (err) {
        if (isNetworkOfflineError(err) && cacheKey) {
          const cached = await getOfflineCache(cacheKey);
          if (cached) return cached;
        }
        throw err;
      }
    },
    [activeScopeKey, apiRequest]
  );

  const rollStatusMutation = createWorkspaceMutation(
    ({ id, status, date, section }) =>
      apiRequest(`/api/roll/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status, date, section }),
      }),
    (prev, { id, status, date }) => {
      const todayIso = prev.todayIso || getTodayIsoDate();
      if (date && date !== todayIso) return prev;
      return {
        ...prev,
        rollStudents: prev.rollStudents.map((s) => (s.id === id ? { ...s, status } : s)),
      };
    },
    null,
    ({ id, status, date, section }) => ({
      method: 'PATCH',
      path: `/api/roll/${encodeURIComponent(id)}`,
      body: { status, date, section },
      label: `Mark ${id} ${status}`,
      category: 'Attendance',
      dedupeKey: `roll:${id}:${date || 'today'}`,
      onQueuedOffline: async () => {
        if (date) {
          await patchCachedAttendanceDate(date, (prev) => ({
            ...prev,
            students: (prev.students || []).map((s) => (s.id === id ? { ...s, status } : s)),
            rollStudents: (prev.rollStudents || []).map((s) =>
              s.id === id ? { ...s, status } : s
            ),
          }));
        }
      },
    })
  );

  const markAllPresentMutation = createWorkspaceMutation(
    (vars) => {
      const section = typeof vars === 'string' ? vars : vars?.section;
      const date = typeof vars === 'object' ? vars?.date : undefined;
      return apiRequest('/api/roll/mark-all-present', {
        method: 'POST',
        body: JSON.stringify({ section: section || undefined, date: date || undefined }),
      });
    },
    (prev, vars) => {
      const section = typeof vars === 'string' ? vars : vars?.section;
      const date = typeof vars === 'object' ? vars?.date : undefined;
      const todayIso = prev.todayIso || getTodayIsoDate();
      if (date && date !== todayIso) return prev;
      return {
        ...prev,
        rollStudents: prev.rollStudents.map((s) =>
          !section || s.section === section ? { ...s, status: 'present' } : s
        ),
      };
    },
    'Students marked present.',
    (vars) => {
      const section = typeof vars === 'string' ? vars : vars?.section;
      const date = typeof vars === 'object' ? vars?.date : undefined;
      return {
        method: 'POST',
        path: '/api/roll/mark-all-present',
        body: { section: section || undefined, date: date || undefined },
        label: `Mark all present (${section || 'all'})`,
        category: 'Attendance',
        dedupeKey: `roll:mark-all:${section || 'all'}:${date || 'today'}`,
        onQueuedOffline: async () => {
          if (date) {
            await patchCachedAttendanceDate(date, (prev) => ({
              ...prev,
              students: (prev.students || []).map((s) =>
                !section || s.section === section ? { ...s, status: 'present' } : s
              ),
              rollStudents: (prev.rollStudents || []).map((s) =>
                !section || s.section === section ? { ...s, status: 'present' } : s
              ),
            }));
          }
        },
      };
    }
  );

  const submitRollMutation = createWorkspaceMutation(
    (vars) => {
      const section = typeof vars === 'string' ? vars : vars?.section;
      const date = typeof vars === 'object' ? vars?.date : undefined;
      return apiRequest('/api/roll/submit', {
        method: 'POST',
        body: JSON.stringify({ section: section || undefined, date: date || undefined }),
      });
    },
    (prev, vars) => {
      const section = typeof vars === 'string' ? vars : vars?.section;
      const date = typeof vars === 'object' ? vars?.date : undefined;
      const todayIso = prev.todayIso || getTodayIsoDate();
      if (date && date !== todayIso) return prev;
      const nowTime = formatTimeLabel();
      const targetSections = section ? [section] : Object.keys(prev.rollSubmissions || { '10b': {}, '11a': {} });
      const nextSubmissions = { ...(prev.rollSubmissions || {}) };
      for (const sec of targetSections) {
        if (nextSubmissions[sec]) {
          nextSubmissions[sec] = {
            ...nextSubmissions[sec],
            submitted: true,
            submittedAt: nowTime,
            submittedByName: currentUser?.name || nextSubmissions[sec].submittedByName || '',
          };
        }
      }
      const nextKeys = Object.keys(nextSubmissions);
      const allDone = nextKeys.length > 0 && nextKeys.every((k) => Boolean(nextSubmissions[k]?.submitted));
      return {
        ...prev,
        rollSubmissions: nextSubmissions,
        rollSubmitted: allDone,
        rollSubmittedAt: nowTime,
        triageItems: prev.triageItems.map((t) => ({ ...t, nudged: true })),
      };
    },
    (_nextSnap, vars) => {
      const section = typeof vars === 'string' ? vars : vars?.section;
      const label =
        section === '11a'
          ? 'Class XI-A'
          : section === '10b'
            ? 'Class X-B'
            : snapshot?.school?.rollSectionLabel || 'Morning';
      return `${label} roll verified and submitted.`;
    },
    (vars) => {
      const section = typeof vars === 'string' ? vars : vars?.section;
      const date = typeof vars === 'object' ? vars?.date : undefined;
      return {
        method: 'POST',
        path: '/api/roll/submit',
        body: { section: section || undefined, date: date || undefined },
        label: `Submit roll (${section || 'all'})`,
        category: 'Attendance',
        dedupeKey: `roll:submit:${section || 'all'}:${date || 'today'}`,
      };
    }
  );

  const publishGradebookMutation = createWorkspaceMutation(
    (section) =>
      apiRequest(`/api/gradebook/${encodeURIComponent(section)}/publish`, { method: 'POST' }),
    (prev, section) => ({
      ...prev,
      publishedSections: { ...prev.publishedSections, [section]: true },
    }),
    ( _next, section) =>
      `Term II report cards published for Class ${section === '10b' ? 'X-B' : 'XI-A'}.`,
    (section) => ({
      method: 'POST',
      path: `/api/gradebook/${encodeURIComponent(section)}/publish`,
      label: `Publish gradebook (${section})`,
      category: 'Gradebook',
      dedupeKey: `gradebook:publish:${section}`,
    })
  );

  const updateScoreMutation = createWorkspaceMutation(
    ({ section, studentId, field, value }) =>
      apiRequest(`/api/gradebook/${encodeURIComponent(section)}/${encodeURIComponent(studentId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ field, value }),
      }),
    (prev, { section, studentId, field, value }) => ({
      ...prev,
      gradebook: {
        ...prev.gradebook,
        [section]: (prev.gradebook[section] || []).map((entry) => {
          if (entry.studentId !== studentId) return entry;
          const nextUnit4 = field === 'unit4Lab' ? value : entry.unit4Lab;
          const nextMidterm = field === 'midterm' ? value : entry.midterm;
          const avg = Math.round((nextUnit4 + nextMidterm) / 2);
          return {
            ...entry,
            unit4Lab: nextUnit4,
            midterm: nextMidterm,
            termAvg: avg,
            letter: computeCbseGrade(avg),
          };
        }),
      },
    }),
    null,
    ({ section, studentId, field, value }) => ({
      method: 'PATCH',
      path: `/api/gradebook/${encodeURIComponent(section)}/${encodeURIComponent(studentId)}`,
      body: { field, value },
      label: `Update ${field} (${studentId})`,
      category: 'Gradebook',
      dedupeKey: `gradebook:${section}:${studentId}:${field}`,
    })
  );

  const updateRemarkMutation = createWorkspaceMutation(
    ({ section, studentId, remark }) =>
      apiRequest(`/api/gradebook/${encodeURIComponent(section)}/${encodeURIComponent(studentId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ field: 'remark', value: remark }),
      }),
    (prev, { section, studentId, remark }) => ({
      ...prev,
      gradebook: {
        ...prev.gradebook,
        [section]: (prev.gradebook[section] || []).map((entry) =>
          entry.studentId === studentId ? { ...entry, remark } : entry
        ),
      },
    }),
    'Report card remark saved.',
    ({ section, studentId, remark }) => ({
      method: 'PATCH',
      path: `/api/gradebook/${encodeURIComponent(section)}/${encodeURIComponent(studentId)}`,
      body: { field: 'remark', value: remark },
      label: `Report remark (${studentId})`,
      category: 'Gradebook',
      dedupeKey: `gradebook:${section}:${studentId}:remark`,
    })
  );

  const createInvoiceMutation = createWorkspaceMutation(
    (input) =>
      apiRequest('/api/invoices', { method: 'POST', body: JSON.stringify(input) }),
    (prev, input) => ({
      ...prev,
      invoices: [
        {
          id: `offline-inv-${Date.now()}`,
          studentId: input.studentId || '',
          studentName: input.studentName || 'Student',
          feeHead: input.feeHead || 'Fee Challan',
          amountINR: Number(input.amountINR || 0),
          dueDate: input.dueDate || formatShortDateLabel(),
          status: 'Due',
          offlinePending: true,
        },
        ...(prev.invoices || []),
      ],
    }),
    (_res, vars) => `Fee challan created for ${vars.studentName}.`,
    (input) => ({
      method: 'POST',
      path: '/api/invoices',
      body: input,
      label: `Create challan (${input.studentName || 'student'})`,
      category: 'Fees',
    })
  );

  const createBulkInvoicesMutation = useMutation({
    mutationFn: (input) => {
      requireOnlineGuard('Bulk challan generation');
      return apiRequest('/api/invoices/bulk', { method: 'POST', body: JSON.stringify(input) });
    },
    onSuccess: (res) => {
      if (res?.snapshot) {
        syncSnapshotCaches(res.snapshot);
      }
      const created = Number(res?.createdCount || 0);
      const skipped = Number(res?.skippedCount || 0);
      if (created === 0 && skipped > 0) {
        showToast(`All ${skipped} student(s) already had this fee head — 0 created.`);
      } else {
        showToast(
          `Issued ${created} fee challan${created === 1 ? '' : 's'}${skipped > 0 ? ` (${skipped} duplicate${skipped === 1 ? '' : 's'} skipped)` : ''}.`
        );
      }
    },
    onError: (err) => showToast(err.message || 'Unable to generate bulk class challans.'),
  });

  const remindInvoiceMutation = createWorkspaceMutation(
    (id) => apiRequest(`/api/invoices/${encodeURIComponent(id)}/remind`, { method: 'POST' }),
    (prev, id) => ({
      ...prev,
      invoices: prev.invoices.map((inv) => (inv.id === id ? { ...inv, reminded: true } : inv)),
    }),
    'UPI & fee challan reminder dispatched to parent.',
    (id) => ({
      method: 'POST',
      path: `/api/invoices/${encodeURIComponent(id)}/remind`,
      label: `Fee reminder (${id})`,
      category: 'Fees',
      dedupeKey: `invoice:remind:${id}`,
    })
  );

  const remindAllInvoicesMutation = createWorkspaceMutation(
    () => apiRequest('/api/invoices/remind-all', { method: 'POST' }),
    (prev) => ({
      ...prev,
      invoices: prev.invoices.map((inv) =>
        inv.status !== 'Paid' ? { ...inv, reminded: true } : inv
      ),
    }),
    'Batch UPI / challan reminders sent for open invoices.',
    () => ({
      method: 'POST',
      path: '/api/invoices/remind-all',
      label: 'Batch fee reminders',
      category: 'Fees',
      dedupeKey: 'invoice:remind-all',
    })
  );

  const markInvoicePaidMutation = createWorkspaceMutation(
    (vars) => {
      const id = typeof vars === 'string' ? vars : vars.id;
      const paymentMode = typeof vars === 'object' && vars?.paymentMode ? vars.paymentMode : 'UPI';
      return apiRequest(`/api/invoices/${encodeURIComponent(id)}/pay`, {
        method: 'POST',
        body: JSON.stringify({ paymentMode }),
      });
    },
    (prev, vars) => {
      const id = typeof vars === 'string' ? vars : vars.id;
      const paymentMode = typeof vars === 'object' && vars?.paymentMode ? vars.paymentMode : 'UPI';
      return {
        ...prev,
        invoices: prev.invoices.map((inv) =>
          inv.id === id
            ? {
                ...inv,
                status: 'Paid',
                paidDate: formatShortDateLabel(),
                paymentMode:
                  inv.status === 'Pending Verification' && inv.paymentMode === 'Razorpay'
                    ? 'Razorpay'
                    : paymentMode,
                reminded: false,
              }
            : inv
        ),
      };
    },
    'Payment approved, receipt issued, and posted to ledger.',
    (vars) => {
      const id = typeof vars === 'string' ? vars : vars.id;
      const paymentMode = typeof vars === 'object' && vars?.paymentMode ? vars.paymentMode : 'UPI';
      return {
        method: 'POST',
        path: `/api/invoices/${encodeURIComponent(id)}/pay`,
        body: { paymentMode },
        label: `Record payment (${id})`,
        category: 'Fees',
        dedupeKey: `invoice:pay:${id}`,
      };
    }
  );

  const approveInvoicePaymentMutation = createWorkspaceMutation(
    ({ id, paymentMode = 'UPI' }) =>
      apiRequest(`/api/invoices/${encodeURIComponent(id)}/approve`, {
        method: 'POST',
        body: JSON.stringify({ paymentMode }),
      }),
    (prev, { id, paymentMode = 'UPI' }) => ({
      ...prev,
      invoices: prev.invoices.map((inv) =>
        inv.id === id
          ? {
              ...inv,
              status: 'Paid',
              paidDate: formatShortDateLabel(),
              paymentMode,
              reminded: false,
            }
          : inv
      ),
    }),
    'Payment approved, official receipt issued, and posted to ledger.',
    ({ id, paymentMode = 'UPI' }) => ({
      method: 'POST',
      path: `/api/invoices/${encodeURIComponent(id)}/approve`,
      body: { paymentMode },
      label: `Approve payment (${id})`,
      category: 'Fees',
      dedupeKey: `invoice:approve:${id}`,
    })
  );

  const submitInvoiceUtrMutation = createWorkspaceMutation(
    ({ id, paymentRef }) =>
      apiRequest(`/api/invoices/${encodeURIComponent(id)}/submit-utr`, {
        method: 'POST',
        body: JSON.stringify({ paymentRef }),
      }),
    (prev, { id, paymentRef }) => ({
      ...prev,
      invoices: prev.invoices.map((inv) =>
        inv.id === id
          ? { ...inv, status: 'Pending Verification', paymentRef, paymentMode: 'UPI / UTR' }
          : inv
      ),
    }),
    'UTR reference submitted. Accounts desk will verify and approve your receipt.',
    ({ id, paymentRef }) => ({
      method: 'POST',
      path: `/api/invoices/${encodeURIComponent(id)}/submit-utr`,
      body: { paymentRef },
      label: `Submit UTR (${id})`,
      category: 'Fees',
      dedupeKey: `invoice:utr:${id}`,
    })
  );

  const rejectInvoiceUtrMutation = createWorkspaceMutation(
    ({ id, reason }) =>
      apiRequest(`/api/invoices/${encodeURIComponent(id)}/reject-utr`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      }),
    (prev, { id, reason }) => ({
      ...prev,
      invoices: prev.invoices.map((inv) =>
        inv.id === id ? { ...inv, status: 'Due', rejectionReason: reason || '' } : inv
      ),
    }),
    'Payment submission rejected and returned to parent with reason.',
    ({ id, reason }) => ({
      method: 'POST',
      path: `/api/invoices/${encodeURIComponent(id)}/reject-utr`,
      body: { reason },
      label: `Reject UTR (${id})`,
      category: 'Fees',
      dedupeKey: `invoice:reject-utr:${id}`,
    })
  );

  const deleteInvoiceMutation = useMutation({
    mutationFn: (id) => {
      requireOnlineGuard('Deleting a fee challan');
      return apiRequest(`/api/invoices/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
    },
    onSuccess: (nextSnap) => {
      syncSnapshotCaches(nextSnap);
      showToast('Unpaid fee challan removed.');
    },
    onError: (err) => showToast(err.message || 'Unable to delete fee challan.'),
  });

  const createAssignmentMutation = createWorkspaceMutation(
    (payload) =>
      apiRequest('/api/assignments', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    (prev, payload) => ({
      ...prev,
      assignments: [
        {
          id: `offline-asg-${Date.now()}`,
          ...payload,
          submissions: [],
          offlinePending: true,
        },
        ...(prev.assignments || []),
      ],
    }),
    (_res, vars) =>
      `Homework "${vars.title}" assigned to Class ${vars.section === '11a' ? 'XI-A' : 'X-B'}.`,
    (payload) => ({
      method: 'POST',
      path: '/api/assignments',
      body: payload,
      label: `Assign homework (${payload.title || 'homework'})`,
      category: 'Homework',
    })
  );

  const submitAssignmentMutation = createWorkspaceMutation(
    ({ assignmentId, text }) =>
      apiRequest(`/api/assignments/${encodeURIComponent(assignmentId)}/submit`, {
        method: 'POST',
        body: JSON.stringify({ text }),
      }),
    (prev, { assignmentId, text }) => ({
      ...prev,
      assignments: (prev.assignments || []).map((a) => {
        if (a.id !== assignmentId) return a;
        const studentId = currentUser?.linkedStudentIds?.[0] || currentUser?.id || 'me';
        const filtered = (a.submissions || []).filter((s) => s.studentId !== studentId);
        return {
          ...a,
          submissions: [
            ...filtered,
            { studentId, text, submittedAt: formatShortDateLabel(), offlinePending: true },
          ],
        };
      }),
    }),
    'Homework submitted successfully to your teacher.',
    ({ assignmentId, text }) => ({
      method: 'POST',
      path: `/api/assignments/${encodeURIComponent(assignmentId)}/submit`,
      body: { text },
      label: `Submit homework (${assignmentId})`,
      category: 'Homework',
      dedupeKey: `assignment:submit:${assignmentId}`,
    })
  );

  const gradeSubmissionMutation = createWorkspaceMutation(
    ({ assignmentId, studentId, marks, feedback }) =>
      apiRequest(
        `/api/assignments/${encodeURIComponent(assignmentId)}/submissions/${encodeURIComponent(studentId)}/grade`,
        {
          method: 'PATCH',
          body: JSON.stringify({ marks, feedback }),
        }
      ),
    (prev, { assignmentId, studentId, marks, feedback }) => ({
      ...prev,
      assignments: (prev.assignments || []).map((a) => {
        if (a.id !== assignmentId) return a;
        return {
          ...a,
          submissions: (a.submissions || []).map((s) =>
            s.studentId === studentId ? { ...s, marks, feedback, graded: true } : s
          ),
        };
      }),
    }),
    'Submission graded and feedback saved.',
    ({ assignmentId, studentId, marks, feedback }) => ({
      method: 'PATCH',
      path: `/api/assignments/${encodeURIComponent(assignmentId)}/submissions/${encodeURIComponent(studentId)}/grade`,
      body: { marks, feedback },
      label: `Grade submission (${studentId})`,
      category: 'Homework',
      dedupeKey: `assignment:grade:${assignmentId}:${studentId}`,
    })
  );

  const deleteAssignmentMutation = useMutation({
    mutationFn: (id) => {
      requireOnlineGuard('Removing an assignment');
      return apiRequest(`/api/assignments/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
    },
    onSuccess: (nextSnap) => {
      syncSnapshotCaches(nextSnap);
      showToast('Homework assignment removed.');
    },
    onError: (err) => showToast(err.message || 'Unable to remove assignment.'),
  });

  const createLeaveRequestMutation = createWorkspaceMutation(
    (payload) =>
      apiRequest('/api/leave-requests', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    (prev, payload) => ({
      ...prev,
      leaveRequests: [
        {
          id: `offline-lv-${Date.now()}`,
          ...payload,
          status: 'Pending',
          createdAt: formatShortDateLabel(),
          offlinePending: true,
        },
        ...(prev.leaveRequests || []),
      ],
    }),
    'Leave / gate-pass request submitted for review.',
    (payload) => ({
      method: 'POST',
      path: '/api/leave-requests',
      body: payload,
      label: `Leave request (${payload.studentName || payload.type || 'leave'})`,
      category: 'Leave & Gate',
    })
  );

  const decideLeaveRequestMutation = createWorkspaceMutation(
    ({ id, status, decisionNote }) =>
      apiRequest(`/api/leave-requests/${encodeURIComponent(id)}/decision`, {
        method: 'PATCH',
        body: JSON.stringify({ status, decisionNote }),
      }),
    (prev, { id, status, decisionNote }) => ({
      ...prev,
      leaveRequests: (prev.leaveRequests || []).map((lr) =>
        lr.id === id ? { ...lr, status, decisionNote: decisionNote || lr.decisionNote } : lr
      ),
    }),
    (_res, vars) =>
      vars.status === 'Approved'
        ? 'Leave approved. Gate pass / excused attendance updated automatically.'
        : `Leave request marked ${vars.status}.`,
    ({ id, status, decisionNote }) => ({
      method: 'PATCH',
      path: `/api/leave-requests/${encodeURIComponent(id)}/decision`,
      body: { status, decisionNote },
      label: `Leave ${status.toLowerCase()} (${id})`,
      category: 'Leave & Gate',
      dedupeKey: `leave:decision:${id}`,
    })
  );

  const withdrawLeaveRequestMutation = useMutation({
    mutationFn: (id) => {
      requireOnlineGuard('Withdrawing a leave request');
      return apiRequest(`/api/leave-requests/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
    },
    onSuccess: (nextSnap) => {
      syncSnapshotCaches(nextSnap);
      showToast('Leave request withdrawn.');
    },
    onError: (err) => showToast(err.message || 'Unable to withdraw leave request.'),
  });

  const createNoticeMutation = createWorkspaceMutation(
    (payload) =>
      apiRequest('/api/notices', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    (prev, payload) => ({
      ...prev,
      notices: [
        {
          id: `offline-ntc-${Date.now()}`,
          ...payload,
          date: formatShortDateLabel(),
          authorName: currentUser?.name || '',
          offlinePending: true,
        },
        ...(prev.notices || []),
      ],
    }),
    'School circular published.',
    (payload) => ({
      method: 'POST',
      path: '/api/notices',
      body: payload,
      label: `Notice (${payload.title || 'circular'})`,
      category: 'Notices',
    })
  );

  const deleteNoticeMutation = useMutation({
    mutationFn: (id) => {
      requireOnlineGuard('Removing a circular');
      return apiRequest(`/api/notices/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
    },
    onSuccess: (nextSnap) => {
      syncSnapshotCaches(nextSnap);
      showToast('Circular removed.');
    },
    onError: (err) => showToast(err.message || 'Unable to remove circular.'),
  });

  const addCareMutation = createWorkspaceMutation(
    (item) =>
      apiRequest('/api/care', { method: 'POST', body: JSON.stringify(item) }),
    (prev, item) => ({
      ...prev,
      careItems: [
        {
          id: `offline-care-${Date.now()}`,
          ...item,
          status: item.status || 'Open',
          offlinePending: true,
        },
        ...(prev.careItems || []),
      ],
    }),
    'Care desk entry logged.',
    (item) => ({
      method: 'POST',
      path: '/api/care',
      body: item,
      label: `Care entry (${item.studentName || item.type || 'gate'})`,
      category: 'Care & Gate',
    })
  );

  const deleteCareMutation = useMutation({
    mutationFn: (id) => {
      requireOnlineGuard('Removing a care entry');
      return apiRequest(`/api/care/${encodeURIComponent(id)}`, { method: 'DELETE' });
    },
    onSuccess: (nextSnap) => {
      syncSnapshotCaches(nextSnap);
      showToast('Care desk entry removed.');
    },
    onError: (err) => showToast(err.message || 'Unable to remove care desk entry.'),
  });

  const updateCareStatusMutation = createWorkspaceMutation(
    ({ id, status }) =>
      apiRequest(`/api/care/${encodeURIComponent(id)}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
    (prev, { id, status }) => ({
      ...prev,
      careItems: (prev.careItems || []).map((c) => (c.id === id ? { ...c, status } : c)),
    }),
    (_res, vars) => `Care entry marked ${vars.status}.`,
    ({ id, status }) => ({
      method: 'PATCH',
      path: `/api/care/${encodeURIComponent(id)}/status`,
      body: { status },
      label: `Care status ${status} (${id})`,
      category: 'Care & Gate',
      dedupeKey: `care:status:${id}`,
    })
  );

  // Internal School Messaging API helpers with offline caching & outbox queueing
  const fetchConversationMessages = useCallback(
    async (conversationId) => {
      const cacheKey =
        activeScopeKey && conversationId ? `thread:${activeScopeKey}:${conversationId}` : '';
      try {
        const data = await apiRequest(
          `/api/messages/conversations/${encodeURIComponent(conversationId)}`
        );
        if (cacheKey) await setOfflineCache(cacheKey, data);
        return data;
      } catch (err) {
        if (isNetworkOfflineError(err) && cacheKey) {
          const cached = await getOfflineCache(cacheKey);
          if (cached) return cached;
        }
        throw err;
      }
    },
    [activeScopeKey, apiRequest]
  );

  const createConversation = useCallback(
    async ({ recipientIds, title, type }) => {
      requireOnlineGuard('Starting a new conversation');
      const res = await apiRequest('/api/messages/conversations', {
        method: 'POST',
        body: JSON.stringify({ recipientIds, title, type }),
      });
      if (Array.isArray(res.conversations)) {
        const payload = {
          conversations: res.conversations,
          onlineUserIds,
        };
        queryClient.setQueryData(conversationsKey, payload);
        if (activeScopeKey) setOfflineCache(`conversations:${activeScopeKey}`, payload);
      } else {
        queryClient.invalidateQueries({ queryKey: conversationsKey });
      }
      if (res.conversation?.id) {
        setActiveConversationId(res.conversation.id);
      }
      return res;
    },
    [activeScopeKey, apiRequest, conversationsKey, onlineUserIds, queryClient]
  );

  const sendMessage = useCallback(
    async (conversationId, body, clientMsgId) => {
      const queueOfflineMessage = async () => {
        const queuedMsg = {
          id: clientMsgId || `cli-${Date.now()}`,
          clientMsgId: clientMsgId || `cli-${Date.now()}`,
          conversationId,
          senderId: currentUserRef.current?.id || '',
          senderName: currentUserRef.current?.name || 'You',
          senderRole: currentUserRef.current?.role || sessionRef.current.role,
          body,
          createdAtIso: new Date().toISOString(),
          readBy: currentUserRef.current?.id ? [currentUserRef.current.id] : [],
          pending: true,
          offlineQueued: true,
        };
        await enqueueOutboxMutation({
          scopeKey: activeScopeKey,
          schoolId: sessionRef.current.schoolId,
          userId: currentUserRef.current?.id || '',
          role: currentUserRef.current?.role || sessionRef.current.role,
          method: 'POST',
          path: `/api/messages/conversations/${encodeURIComponent(conversationId)}/messages`,
          body: { body, clientMsgId: queuedMsg.clientMsgId },
          label: `Message: ${String(body).slice(0, 36)}`,
          category: 'Messages',
          clientMsgId: queuedMsg.clientMsgId,
        });
        await refreshOutboxState(activeScopeKey);

        const threadKey = [
          'messages',
          sessionRef.current.schoolId,
          currentUserRef.current?.id || 'anon',
          'thread',
          conversationId,
        ];
        const nextThread = queryClient.setQueryData(threadKey, (prev) => {
          const list = (prev?.messages || []).filter(
            (m) => m.id !== queuedMsg.clientMsgId && m.clientMsgId !== queuedMsg.clientMsgId
          );
          return { ...(prev || {}), messages: [...list, queuedMsg] };
        });
        if (activeScopeKey && nextThread) {
          await setOfflineCache(`thread:${activeScopeKey}:${conversationId}`, nextThread);
        }
        const nextConvs = queryClient.setQueryData(conversationsKey, (prev) => {
          if (!prev?.conversations) return prev;
          return {
            ...prev,
            conversations: prev.conversations.map((c) =>
              c.id === conversationId
                ? { ...c, lastMessageText: body, lastMessageAtIso: queuedMsg.createdAtIso }
                : c
            ),
          };
        });
        if (activeScopeKey && nextConvs) {
          await setOfflineCache(`conversations:${activeScopeKey}`, nextConvs);
        }
        showToast('Message saved offline — will send when connected.');
        return { queuedOffline: true, message: queuedMsg };
      };

      if (activeScopeKey && typeof navigator !== 'undefined' && navigator.onLine === false) {
        setIsOnline(false);
        return queueOfflineMessage();
      }

      try {
        const res = await apiRequest(
          `/api/messages/conversations/${encodeURIComponent(conversationId)}/messages`,
          {
            method: 'POST',
            body: JSON.stringify({ body, clientMsgId }),
          }
        );
        if (res.message) {
          const threadKey = [
            'messages',
            session.schoolId,
            currentUser?.id || 'anon',
            'thread',
            conversationId,
          ];
          const nextThread = queryClient.setQueryData(threadKey, (prev) => {
            if (!prev) return prev;
            const exists = (prev.messages || []).some(
              (m) =>
                m.id === res.message.id ||
                (m.clientMsgId && m.clientMsgId === res.message.clientMsgId)
            );
            if (exists) return prev;
            return { ...prev, messages: [...(prev.messages || []), res.message] };
          });
          if (activeScopeKey && nextThread) {
            setOfflineCache(`thread:${activeScopeKey}:${conversationId}`, nextThread);
          }
          queryClient.invalidateQueries({ queryKey: conversationsKey });
        }
        return res;
      } catch (err) {
        if (activeScopeKey && isNetworkOfflineError(err)) {
          setIsOnline(false);
          return queueOfflineMessage();
        }
        throw err;
      }
    },
    [
      activeScopeKey,
      apiRequest,
      conversationsKey,
      currentUser?.id,
      queryClient,
      refreshOutboxState,
      session.schoolId,
      showToast,
    ]
  );

  const markConversationRead = useCallback(
    async (conversationId) => {
      if (!conversationId) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      await apiRequest(
        `/api/messages/conversations/${encodeURIComponent(conversationId)}/read`,
        { method: 'POST' }
      ).catch(() => {});
      queryClient.invalidateQueries({ queryKey: conversationsKey });
    },
    [apiRequest, conversationsKey, queryClient]
  );

  const updateSettingsMutation = createWorkspaceMutation(
    (next) => apiRequest('/api/settings', { method: 'PUT', body: JSON.stringify(next) }),
    (prev, next) => ({ ...prev, settings: next }),
    `${snapshot?.school?.shortName || 'School'} configuration saved.`,
    (next) => ({
      method: 'PUT',
      path: '/api/settings',
      body: next,
      label: 'Update school settings',
      category: 'Settings',
      dedupeKey: 'settings',
    })
  );

  const updateTimetableMutation = createWorkspaceMutation(
    (nextTimetable) =>
      apiRequest('/api/timetable', {
        method: 'PUT',
        body: JSON.stringify({ timetable: nextTimetable }),
      }),
    (prev, nextTimetable) => ({ ...prev, timetable: nextTimetable }),
    'Master timetable and substitutions saved.',
    (nextTimetable) => ({
      method: 'PUT',
      path: '/api/timetable',
      body: { timetable: nextTimetable },
      label: 'Update timetable',
      category: 'Timetable',
      dedupeKey: 'timetable',
    })
  );

  const resetTimetableMutation = createWorkspaceMutation(
    () => apiRequest('/api/timetable/reset', { method: 'POST' }),
    (prev) => ({ ...prev, timetable: TIMETABLE_BY_DAY }),
    'Timetable reset to default weekly schedule.',
    () => ({
      method: 'POST',
      path: '/api/timetable/reset',
      label: 'Reset timetable',
      category: 'Timetable',
      dedupeKey: 'timetable',
    })
  );

  const payParentLabFeeMutation = createWorkspaceMutation(
    (studentId) =>
      apiRequest('/api/parent/pay-lab-fee', {
        method: 'POST',
        body: JSON.stringify(studentId ? { studentId } : {}),
      }),
    null,
    'Excursion fee challan (₹1,450) issued as Due. Pay online or submit UTR for Accounts verification.',
    (studentId) => ({
      method: 'POST',
      path: '/api/parent/pay-lab-fee',
      body: studentId ? { studentId } : {},
      label: 'Issue excursion fee challan',
      category: 'Fees',
      dedupeKey: `parent:lab-fee:${studentId || 'default'}`,
    })
  );

  const signParentSlipMutation = createWorkspaceMutation(
    (studentId) =>
      apiRequest('/api/parent/sign-slip', {
        method: 'POST',
        body: JSON.stringify(studentId ? { studentId } : {}),
      }),
    (prev, studentId) => {
      const todayShort = formatShortDateLabel();
      return {
        ...prev,
        students: prev.students.map((s) =>
          !studentId || s.id === studentId
            ? { ...s, excursionSlipSigned: true, excursionSlipSignedAt: todayShort }
            : s
        ),
        parentSlipSigned: true,
      };
    },
    'Botanical excursion permission slip signed.',
    (studentId) => ({
      method: 'POST',
      path: '/api/parent/sign-slip',
      body: studentId ? { studentId } : {},
      label: 'Sign excursion slip',
      category: 'Parent',
      dedupeKey: `parent:sign-slip:${studentId || 'default'}`,
    })
  );

  const resetDemoMutation = useMutation({
    mutationFn: () => {
      requireOnlineGuard('Resetting school snapshot');
      return apiRequest('/api/workspace/reset', { method: 'POST' });
    },
    onSuccess: (nextSnap) => {
      syncSnapshotCaches(nextSnap);
      showToast(`${nextSnap.school?.shortName} workspace restored to initial Term II snapshot.`);
    },
    onError: (err) =>
      showToast(err.message || 'Only School Admin or Principal can reset school workspace.'),
  });

  const authStatus = authStatusQuery.data || {
    dbMode: snapshot?.dbMode || 'local-store',
    schoolId: session.schoolId,
    platformProtected: false,
  };

  const openStudentProfile = (studentId) => {
    setSelectedStudentId(studentId);
    setView('student-profile');
  };

  const isMutating =
    nudgeMutation.isPending ||
    verifyAllMutation.isPending ||
    enrollStudentMutation.isPending ||
    updateStudentMutation.isPending ||
    deleteStudentMutation.isPending ||
    addNoteMutation.isPending ||
    rollStatusMutation.isPending ||
    markAllPresentMutation.isPending ||
    submitRollMutation.isPending ||
    publishGradebookMutation.isPending ||
    updateScoreMutation.isPending ||
    updateRemarkMutation.isPending ||
    createInvoiceMutation.isPending ||
    createBulkInvoicesMutation.isPending ||
    remindInvoiceMutation.isPending ||
    remindAllInvoicesMutation.isPending ||
    markInvoicePaidMutation.isPending ||
    approveInvoicePaymentMutation.isPending ||
    submitInvoiceUtrMutation.isPending ||
    rejectInvoiceUtrMutation.isPending ||
    deleteInvoiceMutation.isPending ||
    createAssignmentMutation.isPending ||
    submitAssignmentMutation.isPending ||
    gradeSubmissionMutation.isPending ||
    deleteAssignmentMutation.isPending ||
    createLeaveRequestMutation.isPending ||
    decideLeaveRequestMutation.isPending ||
    withdrawLeaveRequestMutation.isPending ||
    createNoticeMutation.isPending ||
    deleteNoticeMutation.isPending ||
    addCareMutation.isPending ||
    updateCareStatusMutation.isPending ||
    deleteCareMutation.isPending ||
    updateSettingsMutation.isPending ||
    updateTimetableMutation.isPending ||
    resetTimetableMutation.isPending ||
    payParentLabFeeMutation.isPending ||
    signParentSlipMutation.isPending ||
    resetDemoMutation.isPending ||
    onboardCustomerSchoolMutation.isPending ||
    updateCustomerSchoolMutation.isPending ||
    createSchoolUserMutation.isPending ||
    updateSchoolUserMutation.isPending ||
    resetSchoolUserPasswordMutation.isPending ||
    toggleSchoolUserStatusMutation.isPending ||
    deleteSchoolUserMutation.isPending;

  const conversations = conversationsQuery.data?.conversations || [];
  const messageContacts = contactsQuery.data?.contacts || [];
  const unreadMessagesCount = conversations.reduce(
    (sum, conv) => sum + (Number(conv.unreadCount) || 0),
    0
  );

  return (
    <CampusContext.Provider
      value={{
        schoolId: session.schoolId,
        storedSchoolSlug,
        realm: session.realm,
        authenticated: session.authenticated,
        currentUser: snapshot?.currentUser || currentUser,
        activeSchool,
        schools,
        schoolUsers: snapshot?.schoolUsers || [],
        staffDirectory: snapshot?.staffDirectory || [],
        role: currentUser?.role || session.role,
        view,
        selectedStudentId,
        triageItems: snapshot?.triageItems || [],
        students: snapshot?.students || [],
        todayIso: snapshot?.todayIso || getTodayIsoDate(),
        rollStudents: snapshot?.rollStudents || [],
        rollSubmissions: snapshot?.rollSubmissions || {},
        rollSubmitted: Boolean(snapshot?.rollSubmitted),
        rollSubmittedAt: snapshot?.rollSubmittedAt || '',
        gradebook: snapshot?.gradebook || { '10b': [], '11a': [] },
        publishedSections: snapshot?.publishedSections || { '10b': false, '11a': false },
        invoices: snapshot?.invoices || [],
        assignments: snapshot?.assignments || [],
        leaveRequests: snapshot?.leaveRequests || [],
        notices: snapshot?.notices || [],
        careItems: snapshot?.careItems || [],
        settings: snapshot?.settings || DEFAULT_SETTINGS,
        timetable: snapshot?.timetable || TIMETABLE_BY_DAY,
        notifications: Array.isArray(snapshot?.notifications) ? snapshot.notifications : [],
        parentLabFeePaid: Boolean(snapshot?.parentLabFeePaid),
        parentSlipSigned: Boolean(snapshot?.parentSlipSigned),
        platformOverview: platformQuery.data || null,
        isLoadingPlatform: platformQuery.isLoading,
        isFetchingPlatform: platformQuery.isFetching,
        darkMode,
        toast,
        authStatus,
        isLoadingWorkspace: workspaceQuery.isLoading,
        isFetchingWorkspace: workspaceQuery.isFetching,
        isMutating,
        workspaceSyncedAt: snapshot?.syncedAt || '',
        dataUpdatedAt: workspaceQuery.dataUpdatedAt || 0,
        refreshWorkspace,
        refreshPlatform,
        showToast,
        switchSchool,
        enterProviderConsole,
        exitToPlatformRoot,
        lookupAccountEmail,
        loginWithCredentials,
        activateAccount,
        logout,
        onboardCustomerSchool: (payload) => onboardCustomerSchoolMutation.mutateAsync(payload),
        updateCustomerSchool: (payload) => updateCustomerSchoolMutation.mutateAsync(payload),
        createSchoolUser: (payload) => createSchoolUserMutation.mutateAsync(payload),
        updateSchoolUser: (userId, payload) =>
          updateSchoolUserMutation.mutateAsync({ userId, ...payload }),
        resetSchoolUserPassword: (userId, password) =>
          resetSchoolUserPasswordMutation.mutateAsync({ userId, password }),
        toggleSchoolUserStatus: (userId, status) =>
          toggleSchoolUserStatusMutation.mutateAsync({ userId, status }),
        deleteSchoolUser: (userId) => deleteSchoolUserMutation.mutateAsync(userId),
        setView,
        openStudentProfile,
        setSelectedStudentId,
        nudgeHomeroom: (id) => nudgeMutation.mutate(id),
        verifyAllHomerooms: () => verifyAllMutation.mutate(),
        enrollStudent: (input) => enrollStudentMutation.mutate(input),
        updateStudent: (studentId, payload) =>
          updateStudentMutation.mutateAsync({ studentId, ...payload }),
        deleteStudent: (studentId) => deleteStudentMutation.mutateAsync(studentId),
        addAdvisorNote: (studentId, note) => {
          const trimmed = note.trim();
          if (trimmed) addNoteMutation.mutate({ studentId, note: trimmed });
        },
        fetchAttendanceByDate,
        setRollStudentStatus: (id, status, date, section) =>
          rollStatusMutation.mutateAsync({ id, status, date, section }),
        markRemainingPresent: (section, date) =>
          markAllPresentMutation.mutateAsync({ section: section || undefined, date: date || undefined }),
        submitRoll: (section, date) =>
          submitRollMutation.mutateAsync({ section: section || undefined, date: date || undefined }),
        publishGradebookSection: (section) => publishGradebookMutation.mutate(section),
        updateGradebookScore: (section, studentId, field, value) => {
          const clamped = Math.max(0, Math.min(100, Math.round(value)));
          updateScoreMutation.mutate({ section, studentId, field, value: clamped });
        },
        updateGradebookRemark: (section, studentId, remark) =>
          updateRemarkMutation.mutateAsync({ section, studentId, remark }),
        createInvoice: (input) => createInvoiceMutation.mutate(input),
        createBulkInvoices: (input) => createBulkInvoicesMutation.mutateAsync(input),
        sendInvoiceReminder: (id) => remindInvoiceMutation.mutate(id),
        remindAllInvoices: () => remindAllInvoicesMutation.mutate(),
        markInvoicePaid: (id, paymentMode = 'UPI') =>
          markInvoicePaidMutation.mutate({ id, paymentMode }),
        approveInvoicePayment: (id, paymentMode = 'UPI') =>
          approveInvoicePaymentMutation.mutateAsync({ id, paymentMode }),
        submitInvoiceUtr: (id, paymentRef) =>
          submitInvoiceUtrMutation.mutateAsync({ id, paymentRef }),
        rejectInvoiceUtr: (id, reason) => rejectInvoiceUtrMutation.mutateAsync({ id, reason }),
        deleteInvoice: (id) => deleteInvoiceMutation.mutateAsync(id),
        createAssignment: (payload) => createAssignmentMutation.mutateAsync(payload),
        submitAssignment: (assignmentId, text) =>
          submitAssignmentMutation.mutateAsync({ assignmentId, text }),
        gradeSubmission: (assignmentId, studentId, marks, feedback) =>
          gradeSubmissionMutation.mutateAsync({ assignmentId, studentId, marks, feedback }),
        deleteAssignment: (id) => deleteAssignmentMutation.mutateAsync(id),
        createLeaveRequest: (payload) => createLeaveRequestMutation.mutateAsync(payload),
        decideLeaveRequest: (id, status, decisionNote = '') =>
          decideLeaveRequestMutation.mutateAsync({ id, status, decisionNote }),
        withdrawLeaveRequest: (id) => withdrawLeaveRequestMutation.mutateAsync(id),
        createNotice: (payload) => createNoticeMutation.mutateAsync(payload),
        deleteNotice: (id) => deleteNoticeMutation.mutateAsync(id),
        addCareLogItem: (item) => addCareMutation.mutate(item),
        updateCareItemStatus: (id, status) => updateCareStatusMutation.mutateAsync({ id, status }),
        deleteCareItem: (id) => deleteCareMutation.mutateAsync(id),
        conversations,
        messageContacts,
        unreadMessagesCount,
        wsConnected,
        onlineUserIds,
        activeConversationId,
        setActiveConversationId,
        fetchConversationMessages,
        createConversation,
        sendMessage,
        markConversationRead,
        isLoadingConversations: conversationsQuery.isLoading,
        isLoadingContacts: contactsQuery.isLoading,
        updateSettings: (next) => updateSettingsMutation.mutate(next),
        updateTimetable: (nextTimetable) => updateTimetableMutation.mutateAsync(nextTimetable),
        resetTimetable: () => resetTimetableMutation.mutateAsync(),
        payParentLabFee: (studentId) => payParentLabFeeMutation.mutate(studentId),
        signParentSlip: (studentId) => signParentSlipMutation.mutate(studentId),
        toggleDarkMode: () => setDarkMode((d) => !d),
        resetDemoData: () => resetDemoMutation.mutate(),
        isOnline,
        isSyncing,
        syncVersion,
        activeScopeKey,
        lastSyncedAt,
        syncPausedReason,
        outboxItems,
        pendingCount,
        devicePendingCount,
        failedMutations,
        syncNow: () => syncPendingMutations({ skipProbe: false, manual: true }),
        retryFailedMutation,
        retryAllFailedMutations,
        discardQueuedMutation,
        queueOfflineMutation,
        apiRequest,
        syncSnapshotCaches,
      }}
    >
      {children}
    </CampusContext.Provider>
  );
}

export function useCampus() {
  const ctx = useContext(CampusContext);
  if (!ctx) throw new Error('useCampus must be used inside CampusProvider');
  return ctx;
}

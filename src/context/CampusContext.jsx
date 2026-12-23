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

  // Bearer token held strictly in React memory (never written to browser storage)
  const tokenRef = useRef('');
  const wsRef = useRef(null);
  const activeConversationIdRef = useRef('');
  useEffect(() => {
    activeConversationIdRef.current = activeConversationId;
  }, [activeConversationId]);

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
      const err = new Error(
        `Cannot reach API server (${targetOrigin}). Check VITE_API_BASE_URL, Render backend status, and CORS settings.`
      );
      err.cause = networkErr;
      err.status = 0;
      throw err;
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || 'Request failed');
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }, []);

  // Clear all cached user/school data whenever signing out or switching accounts
  const clearAuthenticatedCaches = useCallback(() => {
    queryClient.removeQueries({ queryKey: ['workspace'] });
    queryClient.removeQueries({ queryKey: ['platformOverview'] });
    queryClient.removeQueries({ queryKey: ['messages'] });
    setOnlineUserIds([]);
    setWsConnected(false);
    setActiveConversationId('');
  }, [queryClient]);

  // Public schools directory (branding & route resolution only)
  const schoolsQuery = useQuery({
    queryKey: ['schools'],
    queryFn: async () => {
      const res = await apiRequest('/api/schools');
      return res.schools || [];
    },
    staleTime: 60 * 1000,
  });

  // Public auth status for current school / platform
  const authStatusQuery = useQuery({
    queryKey: ['authStatus', session.schoolId],
    queryFn: () =>
      apiRequest(
        `/api/auth/status?schoolId=${encodeURIComponent(
          session.schoolId === 'platform' ? 'chinar-valley-rajbagh' : session.schoolId
        )}`
      ),
    staleTime: 30 * 1000,
  });

  const openSchoolSignInFromRoute = useCallback(
    async (targetSlug, schoolsList) => {
      const status = await queryClient.fetchQuery({
        queryKey: ['authStatus', targetSlug],
        queryFn: () => apiRequest(`/api/auth/status?schoolId=${encodeURIComponent(targetSlug)}`),
        staleTime: 0,
      });
      if (status?.schools) {
        queryClient.setQueryData(['schools'], status.schools);
      }
      const validSchools = status?.schools || schoolsList || [];
      if (!validSchools.some((s) => s.id === targetSlug)) {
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
      const status =
        statusOverride ||
        (await queryClient.fetchQuery({
          queryKey: ['authStatus', 'chinar-valley-rajbagh'],
          queryFn: () => apiRequest('/api/auth/status?schoolId=chinar-valley-rajbagh'),
          staleTime: 0,
        }));

      syncBrowserUrl(targetUrl, true);
      clearAuthenticatedCaches();
      setSelectedStudentId('');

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
        const schoolsList = await queryClient.fetchQuery({
          queryKey: ['schools'],
          queryFn: async () => {
            const res = await apiRequest('/api/schools');
            return res.schools || [];
          },
          staleTime: 0,
        });
        if (cancelled) return;

        const route = getUrlRouteInfo();
        const savedSlug = readStoredSchoolSlug();

        if (route.type === 'platform') {
          await openRootPlatform(null, '/platform');
          return;
        }

        const candidateSlug = route.type === 'school' ? route.slug : savedSlug;
        if (candidateSlug) {
          const opened = await openSchoolSignInFromRoute(candidateSlug, schoolsList);
          if (cancelled) return;
          if (opened) return;

          writeStoredSchoolSlug('');
          setStoredSchoolSlug('');
          if (route.type === 'school') {
            showToast(`School "${candidateSlug}" was not found. Opened CampusCare Cloud.`);
          }
        }

        await openRootPlatform(null, '/');
      } catch {
        setSession((prev) => ({ ...prev, ready: true }));
      }
    }
    bootstrapSession();
    return () => {
      cancelled = true;
    };
  }, [apiRequest, openRootPlatform, openSchoolSignInFromRoute, queryClient, showToast]);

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

  // TanStack Query: Strictly isolated per (schoolId, userId) workspace cache
  const activeWorkspaceKey = ['workspace', session.schoolId, currentUser?.id || 'anon'];

  const workspaceQuery = useQuery({
    queryKey: activeWorkspaceKey,
    queryFn: () => apiRequest('/api/workspace'),
    enabled:
      session.ready &&
      session.authenticated &&
      session.realm === 'school' &&
      Boolean(currentUser?.id) &&
      Boolean(tokenRef.current),
    placeholderData: keepPreviousData,
    staleTime: 30 * 1000,
  });

  // TanStack Query: Isolated SaaS Provider portfolio overview cache
  const platformQuery = useQuery({
    queryKey: ['platformOverview'],
    queryFn: () => apiRequest('/api/platform/overview'),
    enabled:
      session.ready &&
      session.authenticated &&
      session.realm === 'provider' &&
      session.role === 'saas_admin' &&
      Boolean(tokenRef.current),
    staleTime: 20 * 1000,
  });

  // TanStack Query: Isolated school-tenant messaging caches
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
    queryFn: () => apiRequest('/api/messages/conversations'),
    enabled: messagesEnabled,
    staleTime: 15 * 1000,
  });

  const contactsQuery = useQuery({
    queryKey: contactsKey,
    queryFn: () => apiRequest('/api/messages/contacts'),
    enabled: messagesEnabled,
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
          // Full state sync on reconnect to avoid missing messages sent while offline
          if (reconnectAttempt > 0) {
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
      const targetSchoolId = nextSnapshot.school?.id || session.schoolId;
      const targetUserId = nextSnapshot.currentUser?.id || currentUser?.id || 'anon';
      queryClient.setQueryData(['workspace', targetSchoolId, targetUserId], nextSnapshot);
      if (nextSnapshot.schools && session.role === 'school_admin') {
        queryClient.setQueryData(['schools'], nextSnapshot.schools);
      }
    },
    [currentUser?.id, queryClient, session.role, session.schoolId]
  );

  const refreshWorkspace = useCallback(async () => {
    if (session.realm === 'provider') {
      await queryClient.invalidateQueries({ queryKey: ['platformOverview'] });
      showToast('SaaS Provider portfolio synchronized with server.');
      return;
    }
    await queryClient.invalidateQueries({ queryKey: activeWorkspaceKey });
    showToast('Your workspace cache has been refreshed.');
  }, [activeWorkspaceKey, queryClient, session.realm, showToast]);

  const refreshPlatform = useCallback(async () => {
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
    await queryClient.fetchQuery({
      queryKey: ['workspace', res.schoolId, res.user.id],
      queryFn: () => apiRequest('/api/workspace'),
      staleTime: 0,
    });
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
    showToast('Signed out cleanly. Your session token has been cleared.');
  }, [clearAuthenticatedCaches, showToast]);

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

  // Optimistic / cache-synchronized TanStack Query workspace mutations
  const createWorkspaceMutation = (mutationFn, updaterFn, toastMsg) =>
    useMutation({
      mutationFn,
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
      onSuccess: (nextSnap) => {
        syncSnapshotCaches(nextSnap);
        if (toastMsg) {
          showToast(typeof toastMsg === 'function' ? toastMsg(nextSnap) : toastMsg);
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
    'WhatsApp & app reminder sent to class teacher.'
  );

  const verifyAllMutation = createWorkspaceMutation(
    () => apiRequest('/api/triage/verify-all', { method: 'POST' }),
    (prev) => ({
      ...prev,
      triageItems: prev.triageItems.map((item) => ({ ...item, nudged: true })),
    }),
    `All open class rolls verified for ${snapshot?.school?.shortName || 'school'}.`
  );

  const enrollStudentMutation = useMutation({
    mutationFn: (input) =>
      apiRequest('/api/students', { method: 'POST', body: JSON.stringify(input) }),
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

  const updateStudentMutation = useMutation({
    mutationFn: ({ studentId, ...payload }) =>
      apiRequest(`/api/students/${encodeURIComponent(studentId)}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    onSuccess: (result) => {
      syncSnapshotCaches(result.snapshot);
      showToast(`${result.student?.name || 'Student'} record updated and synced.`);
    },
    onError: (err) => showToast(err.message || 'Unable to update student record.'),
  });

  const deleteStudentMutation = useMutation({
    mutationFn: (studentId) =>
      apiRequest(`/api/students/${encodeURIComponent(studentId)}`, {
        method: 'DELETE',
      }),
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
    'Advisor note saved to student care record.'
  );

  const fetchAttendanceByDate = useCallback(
    (dateStr) =>
      apiRequest(`/api/attendance?date=${encodeURIComponent(dateStr || getTodayIsoDate())}`),
    [apiRequest]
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
    }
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
    'Students marked present.'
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
    }
  );

  const publishGradebookMutation = createWorkspaceMutation(
    (section) =>
      apiRequest(`/api/gradebook/${encodeURIComponent(section)}/publish`, { method: 'POST' }),
    (prev, section) => ({
      ...prev,
      publishedSections: { ...prev.publishedSections, [section]: true },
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
    })
  );

  const updateRemarkMutation = useMutation({
    mutationFn: ({ section, studentId, remark }) =>
      apiRequest(`/api/gradebook/${encodeURIComponent(section)}/${encodeURIComponent(studentId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ field: 'remark', value: remark }),
      }),
    onSuccess: (nextSnap) => {
      syncSnapshotCaches(nextSnap);
      showToast('Report card remark saved.');
    },
    onError: (err) => showToast(err.message || 'Unable to save report remark.'),
  });

  const createInvoiceMutation = useMutation({
    mutationFn: (input) =>
      apiRequest('/api/invoices', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: (nextSnap, vars) => {
      syncSnapshotCaches(nextSnap);
      showToast(`Fee challan created for ${vars.studentName}.`);
    },
    onError: (err) => showToast(err.message || 'Unable to create fee invoice.'),
  });

  const createBulkInvoicesMutation = useMutation({
    mutationFn: (input) =>
      apiRequest('/api/invoices/bulk', { method: 'POST', body: JSON.stringify(input) }),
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
    'UPI & fee challan reminder dispatched to parent.'
  );

  const remindAllInvoicesMutation = createWorkspaceMutation(
    () => apiRequest('/api/invoices/remind-all', { method: 'POST' }),
    (prev) => ({
      ...prev,
      invoices: prev.invoices.map((inv) =>
        inv.status !== 'Paid' ? { ...inv, reminded: true } : inv
      ),
    }),
    'Batch UPI / challan reminders sent for open invoices.'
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
    'Payment approved, receipt issued, and posted to ledger.'
  );

  const approveInvoicePaymentMutation = useMutation({
    mutationFn: ({ id, paymentMode = 'UPI' }) =>
      apiRequest(`/api/invoices/${encodeURIComponent(id)}/approve`, {
        method: 'POST',
        body: JSON.stringify({ paymentMode }),
      }),
    onSuccess: (nextSnap) => {
      syncSnapshotCaches(nextSnap);
      showToast('Payment approved, official receipt issued, and posted to ledger.');
    },
    onError: (err) => showToast(err.message || 'Unable to approve payment.'),
  });

  const submitInvoiceUtrMutation = useMutation({
    mutationFn: ({ id, paymentRef }) =>
      apiRequest(`/api/invoices/${encodeURIComponent(id)}/submit-utr`, {
        method: 'POST',
        body: JSON.stringify({ paymentRef }),
      }),
    onSuccess: (nextSnap) => {
      syncSnapshotCaches(nextSnap);
      showToast('UTR reference submitted. Accounts desk will verify and approve your receipt.');
    },
    onError: (err) => showToast(err.message || 'Unable to submit payment reference.'),
  });

  const rejectInvoiceUtrMutation = useMutation({
    mutationFn: ({ id, reason }) =>
      apiRequest(`/api/invoices/${encodeURIComponent(id)}/reject-utr`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      }),
    onSuccess: (nextSnap) => {
      syncSnapshotCaches(nextSnap);
      showToast('Payment submission rejected and returned to parent with reason.');
    },
    onError: (err) => showToast(err.message || 'Unable to reject payment submission.'),
  });

  const deleteInvoiceMutation = useMutation({
    mutationFn: (id) =>
      apiRequest(`/api/invoices/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      }),
    onSuccess: (nextSnap) => {
      syncSnapshotCaches(nextSnap);
      showToast('Unpaid fee challan removed.');
    },
    onError: (err) => showToast(err.message || 'Unable to delete fee challan.'),
  });

  const createAssignmentMutation = useMutation({
    mutationFn: (payload) =>
      apiRequest('/api/assignments', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: (nextSnap, vars) => {
      syncSnapshotCaches(nextSnap);
      showToast(`Homework "${vars.title}" assigned to Class ${vars.section === '11a' ? 'XI-A' : 'X-B'}.`);
    },
    onError: (err) => showToast(err.message || 'Unable to post assignment.'),
  });

  const submitAssignmentMutation = useMutation({
    mutationFn: ({ assignmentId, text }) =>
      apiRequest(`/api/assignments/${encodeURIComponent(assignmentId)}/submit`, {
        method: 'POST',
        body: JSON.stringify({ text }),
      }),
    onSuccess: (nextSnap) => {
      syncSnapshotCaches(nextSnap);
      showToast('Homework submitted successfully to your teacher.');
    },
    onError: (err) => showToast(err.message || 'Unable to submit assignment.'),
  });

  const gradeSubmissionMutation = useMutation({
    mutationFn: ({ assignmentId, studentId, marks, feedback }) =>
      apiRequest(
        `/api/assignments/${encodeURIComponent(assignmentId)}/submissions/${encodeURIComponent(studentId)}/grade`,
        {
          method: 'PATCH',
          body: JSON.stringify({ marks, feedback }),
        }
      ),
    onSuccess: (nextSnap) => {
      syncSnapshotCaches(nextSnap);
      showToast('Submission graded and feedback saved.');
    },
    onError: (err) => showToast(err.message || 'Unable to save grade.'),
  });

  const deleteAssignmentMutation = useMutation({
    mutationFn: (id) =>
      apiRequest(`/api/assignments/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      }),
    onSuccess: (nextSnap) => {
      syncSnapshotCaches(nextSnap);
      showToast('Homework assignment removed.');
    },
    onError: (err) => showToast(err.message || 'Unable to remove assignment.'),
  });

  const createLeaveRequestMutation = useMutation({
    mutationFn: (payload) =>
      apiRequest('/api/leave-requests', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: (nextSnap) => {
      syncSnapshotCaches(nextSnap);
      showToast('Leave / gate-pass request submitted for review.');
    },
    onError: (err) => showToast(err.message || 'Unable to submit leave request.'),
  });

  const decideLeaveRequestMutation = useMutation({
    mutationFn: ({ id, status, decisionNote }) =>
      apiRequest(`/api/leave-requests/${encodeURIComponent(id)}/decision`, {
        method: 'PATCH',
        body: JSON.stringify({ status, decisionNote }),
      }),
    onSuccess: (nextSnap, vars) => {
      syncSnapshotCaches(nextSnap);
      showToast(
        vars.status === 'Approved'
          ? 'Leave approved. Gate pass / excused attendance updated automatically.'
          : `Leave request marked ${vars.status}.`
      );
    },
    onError: (err) => showToast(err.message || 'Unable to update leave request.'),
  });

  const withdrawLeaveRequestMutation = useMutation({
    mutationFn: (id) =>
      apiRequest(`/api/leave-requests/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      }),
    onSuccess: (nextSnap) => {
      syncSnapshotCaches(nextSnap);
      showToast('Leave request withdrawn.');
    },
    onError: (err) => showToast(err.message || 'Unable to withdraw leave request.'),
  });

  const createNoticeMutation = useMutation({
    mutationFn: (payload) =>
      apiRequest('/api/notices', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: (nextSnap) => {
      syncSnapshotCaches(nextSnap);
      showToast('School circular published.');
    },
    onError: (err) => showToast(err.message || 'Unable to publish circular.'),
  });

  const deleteNoticeMutation = useMutation({
    mutationFn: (id) =>
      apiRequest(`/api/notices/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      }),
    onSuccess: (nextSnap) => {
      syncSnapshotCaches(nextSnap);
      showToast('Circular removed.');
    },
    onError: (err) => showToast(err.message || 'Unable to remove circular.'),
  });

  const addCareMutation = useMutation({
    mutationFn: (item) =>
      apiRequest('/api/care', { method: 'POST', body: JSON.stringify(item) }),
    onSuccess: (nextSnap) => {
      syncSnapshotCaches(nextSnap);
      showToast('Care desk entry logged.');
    },
    onError: (err) => showToast(err.message || 'Unable to log care desk entry.'),
  });

  const deleteCareMutation = useMutation({
    mutationFn: (id) =>
      apiRequest(`/api/care/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    onSuccess: (nextSnap) => {
      syncSnapshotCaches(nextSnap);
      showToast('Care desk entry removed.');
    },
    onError: (err) => showToast(err.message || 'Unable to remove care desk entry.'),
  });

  const updateCareStatusMutation = useMutation({
    mutationFn: ({ id, status }) =>
      apiRequest(`/api/care/${encodeURIComponent(id)}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
    onSuccess: (nextSnap, vars) => {
      syncSnapshotCaches(nextSnap);
      showToast(`Care entry marked ${vars.status}.`);
    },
    onError: (err) => showToast(err.message || 'Unable to update care status.'),
  });

  // Internal School Messaging API helpers
  const fetchConversationMessages = useCallback(
    (conversationId) => apiRequest(`/api/messages/conversations/${encodeURIComponent(conversationId)}`),
    [apiRequest]
  );

  const createConversation = useCallback(
    async ({ recipientIds, title, type }) => {
      const res = await apiRequest('/api/messages/conversations', {
        method: 'POST',
        body: JSON.stringify({ recipientIds, title, type }),
      });
      if (Array.isArray(res.conversations)) {
        queryClient.setQueryData(conversationsKey, (prev) => ({
          ...(prev || {}),
          conversations: res.conversations,
          onlineUserIds: prev?.onlineUserIds || onlineUserIds,
        }));
      } else {
        queryClient.invalidateQueries({ queryKey: conversationsKey });
      }
      if (res.conversation?.id) {
        setActiveConversationId(res.conversation.id);
      }
      return res;
    },
    [apiRequest, conversationsKey, onlineUserIds, queryClient]
  );

  const sendMessage = useCallback(
    async (conversationId, body, clientMsgId) => {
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
        queryClient.setQueryData(threadKey, (prev) => {
          if (!prev) return prev;
          const exists = (prev.messages || []).some(
            (m) =>
              m.id === res.message.id ||
              (m.clientMsgId && m.clientMsgId === res.message.clientMsgId)
          );
          if (exists) return prev;
          return { ...prev, messages: [...(prev.messages || []), res.message] };
        });
        queryClient.invalidateQueries({ queryKey: conversationsKey });
      }
      return res;
    },
    [apiRequest, conversationsKey, currentUser?.id, queryClient, session.schoolId]
  );

  const markConversationRead = useCallback(
    async (conversationId) => {
      if (!conversationId) return;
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
    `${snapshot?.school?.shortName || 'School'} configuration saved.`
  );

  const updateTimetableMutation = useMutation({
    mutationFn: (nextTimetable) =>
      apiRequest('/api/timetable', {
        method: 'PUT',
        body: JSON.stringify({ timetable: nextTimetable }),
      }),
    onSuccess: (nextSnap) => {
      syncSnapshotCaches(nextSnap);
      showToast('Master timetable and substitutions saved.');
    },
    onError: (err) => showToast(err.message || 'Unable to save timetable.'),
  });

  const resetTimetableMutation = useMutation({
    mutationFn: () => apiRequest('/api/timetable/reset', { method: 'POST' }),
    onSuccess: (nextSnap) => {
      syncSnapshotCaches(nextSnap);
      showToast('Timetable reset to default weekly schedule.');
    },
    onError: (err) => showToast(err.message || 'Unable to reset timetable.'),
  });

  const payParentLabFeeMutation = createWorkspaceMutation(
    (studentId) =>
      apiRequest('/api/parent/pay-lab-fee', {
        method: 'POST',
        body: JSON.stringify(studentId ? { studentId } : {}),
      }),
    null,
    'Excursion fee challan (₹1,450) issued as Due. Pay online or submit UTR for Accounts verification.'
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
    'Botanical excursion permission slip signed.'
  );

  const resetDemoMutation = useMutation({
    mutationFn: () => apiRequest('/api/workspace/reset', { method: 'POST' }),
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
        publishGradebookSection: (section) => {
          showToast(
            `Term II report cards published for Class ${section === '10b' ? 'X-B' : 'XI-A'}.`
          );
          publishGradebookMutation.mutate(section);
        },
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

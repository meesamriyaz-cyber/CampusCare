import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, useColorScheme } from 'react-native';
import {
  AI_CHAT_ENV_ENABLED,
  API_BASE_URL,
  buildWsUrl,
  PAYMENTS_ENV_ENABLED,
  TRANSPORT_ENV_ENABLED,
} from '../config';
import { apiRequest } from '../lib/api';
import { isMobileModuleActive } from '../lib/modules';
import { startMobileRazorpayPayment } from '../lib/payments';
import { getTodayIsoDate } from '../lib/format';
import {
  buildScopeKey,
  enqueueOutboxMutation,
  getAllOutboxItems,
  getOfflineCache,
  getOutboxItems,
  isNetworkOfflineError,
  probeBackendReachable,
  removeOutboxMutation,
  replayScopedOutbox,
  setOfflineCache,
  updateOutboxMutation,
} from '../lib/offlineStore';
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
const LAST_USER_CACHE_KEY = 'lastSessionUser';

function normalizeUserWithSchool(user, fallbackSchoolId = '') {
  if (!user || typeof user !== 'object') return user;
  const schoolId = String(user.schoolId || fallbackSchoolId || '').trim().toLowerCase();
  return schoolId ? { ...user, schoolId } : { ...user };
}

function safeScopeKey(schoolId, userId, role) {
  if (typeof buildScopeKey === 'function') {
    return buildScopeKey(schoolId, userId, role);
  }
  const safeSchool = String(schoolId || 'anon').trim().toLowerCase() || 'anon';
  const safeUser = String(userId || 'anon').trim() || 'anon';
  const safeRole = String(role || 'anon').trim().toLowerCase() || 'anon';
  return `${safeSchool}::${safeUser}::${safeRole}`;
}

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

  // Offline & automatic sync state
  const [isOnline, setIsOnline] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState('');
  const [syncPausedReason, setSyncPausedReason] = useState('');
  const [outboxItems, setOutboxItems] = useState([]);
  const [devicePendingCount, setDevicePendingCount] = useState(0);

  const tokenRef = useRef('');
  const currentUserRef = useRef(null);
  const snapshotRef = useRef(null);
  const transportRef = useRef(null);
  const conversationsRef = useRef([]);
  const contactsRef = useRef([]);
  const activeScopeKeyRef = useRef('');
  const isOnlineRef = useRef(true);
  const selectedSchoolSlugRef = useRef('');
  const syncingRef = useRef(false);
  const toastTimerRef = useRef(null);
  const wsRef = useRef(null);
  const wsSeqRef = useRef(0);
  const hasBootedRef = useRef(false);

  const activeScopeKey = useMemo(() => {
    const user = currentUser;
    const schoolId = user?.schoolId || snapshot?.school?.id || selectedSchoolSlug || '';
    if (!user?.id || !schoolId) return '';
    return safeScopeKey(schoolId, user.id, user.role);
  }, [currentUser, selectedSchoolSlug, snapshot?.school?.id]);

  activeScopeKeyRef.current = activeScopeKey;
  isOnlineRef.current = isOnline;
  selectedSchoolSlugRef.current = selectedSchoolSlug;
  currentUserRef.current = currentUser;
  snapshotRef.current = snapshot;
  transportRef.current = transportData;
  conversationsRef.current = conversations;
  contactsRef.current = contacts;

  const showToast = useCallback((message) => {
    setToast(String(message || ''));
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(''), 3400);
  }, []);

  const refreshOutboxState = useCallback(async (scopeOverride) => {
    const targetScope =
      scopeOverride !== undefined ? scopeOverride : activeScopeKeyRef.current;
    const raw = await getAllOutboxItems();
    const all = Array.isArray(raw) ? raw : [];
    setDevicePendingCount(all.filter((i) => i && i.status === 'pending').length);
    if (targetScope) {
      setOutboxItems(all.filter((i) => i && i.scopeKey === targetScope));
    } else {
      setOutboxItems([]);
    }
  }, []);

  const persistSnapshot = useCallback(async (nextSnap, scopeOverride) => {
    if (!nextSnap || typeof nextSnap !== 'object') return;
    setSnapshot(nextSnap);
    snapshotRef.current = nextSnap;
    const user = nextSnap.currentUser || currentUserRef.current;
    const schoolId =
      nextSnap.school?.id || user?.schoolId || selectedSchoolSlugRef.current || '';
    const scope =
      scopeOverride ||
      (user?.id && schoolId
        ? safeScopeKey(schoolId, user.id, user.role)
        : activeScopeKeyRef.current);
    if (scope) {
      await setOfflineCache(`workspace:${scope}`, nextSnap);
    }
  }, []);

  const persistTransport = useCallback(async (nextTransport, scopeOverride) => {
    if (!nextTransport || typeof nextTransport !== 'object') return;
    setTransportData(nextTransport);
    transportRef.current = nextTransport;
    const scope = scopeOverride || activeScopeKeyRef.current;
    if (scope) {
      await setOfflineCache(`transport:${scope}`, nextTransport);
    }
  }, []);

  const loadSchools = useCallback(async () => {
    try {
      const res = await apiRequest('/api/schools');
      const list = Array.isArray(res?.schools) ? res.schools : [];
      setIsOnline(true);
      setSchools(list);
      await setOfflineCache('schools', list);
      return list;
    } catch (err) {
      if (isNetworkOfflineError(err)) {
        setIsOnline(false);
        const cached = await getOfflineCache('schools');
        if (Array.isArray(cached) && cached.length > 0) {
          setSchools(cached);
          return cached;
        }
      }
      throw err;
    }
  }, []);

  const refreshWorkspace = useCallback(
    async (activeToken = tokenRef.current, scopeOverride = '', options = {}) => {
      if (!activeToken) return null;
      const silent = Boolean(options?.silent);
      const scope = scopeOverride || activeScopeKeyRef.current;
      if (!silent) setRefreshing(true);
      try {
        const snap = await apiRequest('/api/workspace', { token: activeToken });
        setIsOnline(true);
        isOnlineRef.current = true;
        setLastSyncedAt(new Date().toISOString());
        const resolvedSchoolId =
          snap?.school?.id ||
          currentUserRef.current?.schoolId ||
          selectedSchoolSlugRef.current ||
          '';
        const effectiveScope =
          scope ||
          (snap?.currentUser?.id && resolvedSchoolId
            ? safeScopeKey(resolvedSchoolId, snap.currentUser.id, snap.currentUser.role)
            : activeScopeKeyRef.current);
        if (snap?.currentUser) {
          // /api/workspace omits schoolId on currentUser; always preserve it for offline scoping
          const mergedUser = normalizeUserWithSchool(snap.currentUser, resolvedSchoolId);
          setCurrentUser(mergedUser);
          currentUserRef.current = mergedUser;
          await setOfflineCache(LAST_USER_CACHE_KEY, mergedUser);
        }
        if (effectiveScope && !activeScopeKeyRef.current) {
          activeScopeKeyRef.current = effectiveScope;
        }
        await persistSnapshot(snap, effectiveScope);
        await refreshOutboxState(effectiveScope);
        return snap;
      } catch (err) {
        if (err?.status === 401) {
          tokenRef.current = '';
          setToken('');
          setCurrentUser(null);
          setSnapshot(null);
          setSyncPausedReason('session-expired');
          await clearSessionToken();
        } else if (isNetworkOfflineError(err)) {
          setIsOnline(false);
          isOnlineRef.current = false;
          if (scope) {
            const cached = await getOfflineCache(`workspace:${scope}`);
            if (cached) {
              setSnapshot(cached);
              snapshotRef.current = cached;
              return cached;
            }
          }
        } else if (!silent) {
          showToast(err?.message || 'Unable to sync school workspace.');
        }
        return null;
      } finally {
        if (!silent) setRefreshing(false);
      }
    },
    [persistSnapshot, refreshOutboxState, showToast]
  );

  const refreshConversations = useCallback(
    async (activeToken = tokenRef.current, scopeOverride = '') => {
      if (!activeToken) return;
      const scope = scopeOverride || activeScopeKeyRef.current;
      try {
        const [convRes, contactRes] = await Promise.all([
          apiRequest('/api/messages/conversations', { token: activeToken }),
          apiRequest('/api/messages/contacts', { token: activeToken }),
        ]);
        const nextConvs = Array.isArray(convRes?.conversations) ? convRes.conversations : [];
        const nextContacts = Array.isArray(contactRes?.contacts) ? contactRes.contacts : [];
        setConversations(nextConvs);
        setContacts(nextContacts);
        setIsOnline(true);
        if (scope) {
          await Promise.all([
            setOfflineCache(`conversations:${scope}`, nextConvs),
            setOfflineCache(`contacts:${scope}`, nextContacts),
          ]);
        }
      } catch (err) {
        if (isNetworkOfflineError(err)) {
          setIsOnline(false);
          if (scope) {
            const [cachedConvs, cachedContacts] = await Promise.all([
              getOfflineCache(`conversations:${scope}`),
              getOfflineCache(`contacts:${scope}`),
            ]);
            if (Array.isArray(cachedConvs)) setConversations(cachedConvs);
            if (Array.isArray(cachedContacts)) setContacts(cachedContacts);
          }
        }
      }
    },
    []
  );

  const refreshTransport = useCallback(
    async (activeToken = tokenRef.current, scopeOverride = '') => {
      if (!activeToken) return null;
      const scope = scopeOverride || activeScopeKeyRef.current;
      setTransportLoading(true);
      try {
        const data = await apiRequest('/api/transport/overview', { token: activeToken });
        setIsOnline(true);
        await persistTransport(data, scope);
        return data;
      } catch (err) {
        if (err?.status === 403 || err?.status === 404) {
          setTransportData(null);
        } else if (isNetworkOfflineError(err)) {
          setIsOnline(false);
          if (scope) {
            const cached = await getOfflineCache(`transport:${scope}`);
            if (cached) {
              setTransportData(cached);
              transportRef.current = cached;
              return cached;
            }
          }
        }
        return null;
      } finally {
        setTransportLoading(false);
      }
    },
    [persistTransport]
  );

  // Automatic FIFO replay of queued offline mutations strictly for the signed-in account
  const syncPendingMutations = useCallback(
    async ({ skipProbe = false, manual = false } = {}) => {
      const activeToken = tokenRef.current;
      const user = currentUserRef.current;
      const scope = activeScopeKeyRef.current;
      if (syncingRef.current || !activeToken || !user?.id || !scope) {
        return { syncedCount: 0, failedCount: 0, stoppedOffline: false, authExpired: false };
      }

      const currentScoped = await getOutboxItems(scope);
      const pendingBefore = currentScoped.filter((i) => i.status === 'pending').length;

      if (pendingBefore === 0 && !manual) {
        await refreshOutboxState(scope);
        return { syncedCount: 0, failedCount: 0, stoppedOffline: false, authExpired: false };
      }

      if (!skipProbe) {
        const reachable = await probeBackendReachable(`${API_BASE_URL}/api/health`);
        if (!reachable) {
          setIsOnline(false);
          if (manual) {
            showToast('Still offline. Changes remain safely saved on this device.');
          }
          return { syncedCount: 0, failedCount: 0, stoppedOffline: true, authExpired: false };
        }
        setIsOnline(true);
      }

      if (pendingBefore === 0) {
        await Promise.all([
          refreshWorkspace(activeToken, scope),
          refreshConversations(activeToken, scope),
        ]);
        if (manual) showToast('Everything is already up to date.');
        return { syncedCount: 0, failedCount: 0, stoppedOffline: false, authExpired: false };
      }

      syncingRef.current = true;
      setIsSyncing(true);
      setSyncPausedReason('');
      try {
        const result = await replayScopedOutbox({
          scopeKey: scope,
          executeRequest: (path, options) =>
            apiRequest(path, { ...options, token: tokenRef.current }),
          onSnapshot: (snap) => {
            persistSnapshot(snap, scope);
          },
          onTransportOverview: (overview) => {
            persistTransport(overview, scope);
          },
          onOfflineDetected: () => setIsOnline(false),
          onAuthExpired: () => {
            setSyncPausedReason('session-expired');
            showToast('Session expired — sign in again to sync queued changes.');
          },
          onProgress: (remaining) => {
            setOutboxItems(remaining);
          },
        });

        await refreshOutboxState(scope);

        if (result.syncedCount > 0) {
          setLastSyncedAt(new Date().toISOString());
          await Promise.all([
            refreshWorkspace(tokenRef.current, scope),
            refreshConversations(tokenRef.current, scope),
            refreshTransport(tokenRef.current, scope),
          ]);
          const suffix =
            result.failedCount > 0 ? ` ${result.failedCount} change(s) need review.` : '';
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
    [persistSnapshot, persistTransport, refreshConversations, refreshOutboxState, refreshTransport, refreshWorkspace, showToast]
  );

  // Boot session from encrypted SecureStore + AsyncStorage offline cache
  useEffect(() => {
    if (hasBootedRef.current) return undefined;
    hasBootedRef.current = true;
    let active = true;

    (async () => {
      try {
        const [
          savedTheme,
          savedSlug,
          savedProfile,
          savedBranding,
          savedToken,
          savedLastUser,
          savedModStatus,
        ] = await Promise.all([
          readThemePref(),
          readSchoolSlug(),
          readSchoolProfile(),
          readSchoolBranding(),
          readSessionToken(),
          getOfflineCache(LAST_USER_CACHE_KEY),
          getOfflineCache('moduleStatus'),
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

        if (savedModStatus && typeof savedModStatus === 'object') {
          if (typeof savedModStatus.aiChat === 'boolean') {
            setAiChatServerEnabled(savedModStatus.aiChat);
          }
          if (typeof savedModStatus.payments === 'boolean') {
            setPaymentsServerEnabled(savedModStatus.payments);
          }
          if (typeof savedModStatus.transport === 'boolean') {
            setTransportServerEnabled(savedModStatus.transport);
          }
        }

        await refreshOutboxState('');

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

        // Refresh module availability statuses without wiping cached values on network error
        const nextStatus = {
          aiChat: savedModStatus?.aiChat ?? AI_CHAT_ENV_ENABLED,
          payments: savedModStatus?.payments ?? PAYMENTS_ENV_ENABLED,
          transport: savedModStatus?.transport ?? TRANSPORT_ENV_ENABLED,
        };
        const statusChecks = [];
        if (AI_CHAT_ENV_ENABLED) {
          statusChecks.push(
            apiRequest('/api/chat/status')
              .then((data) => {
                if (typeof data?.enabled === 'boolean') {
                  nextStatus.aiChat = data.enabled;
                  if (active) setAiChatServerEnabled(data.enabled);
                }
              })
              .catch(() => {})
          );
        } else {
          nextStatus.aiChat = false;
          setAiChatServerEnabled(false);
        }
        if (PAYMENTS_ENV_ENABLED) {
          statusChecks.push(
            apiRequest('/api/payments/status')
              .then((data) => {
                if (typeof data?.enabled === 'boolean') {
                  nextStatus.payments = data.enabled;
                  if (active) setPaymentsServerEnabled(data.enabled);
                }
              })
              .catch(() => {})
          );
        } else {
          nextStatus.payments = false;
          setPaymentsServerEnabled(false);
        }
        if (TRANSPORT_ENV_ENABLED) {
          statusChecks.push(
            apiRequest('/api/transport/status')
              .then((data) => {
                if (typeof data?.enabled === 'boolean') {
                  nextStatus.transport = data.enabled;
                  if (active) setTransportServerEnabled(data.enabled);
                }
              })
              .catch(() => {
                // Keep cached/default value on network error so Fleet tab doesn't disappear offline
              })
          );
        } else {
          nextStatus.transport = false;
          setTransportServerEnabled(false);
        }
        Promise.all(statusChecks).then(() => {
          setOfflineCache('moduleStatus', nextStatus).catch(() => {});
        });

        if (savedToken) {
          try {
            const me = await apiRequest('/api/me', { token: savedToken });
            // /api/me returns { user } without an `authenticated` boolean
            if (active && me?.user && me.user.id && me.user.role !== 'saas_admin') {
              const restoredSchoolId = String(me.user.schoolId || effectiveSavedSlug || '')
                .trim()
                .toLowerCase();
              const mergedUser = normalizeUserWithSchool(me.user, restoredSchoolId);
              const scope = safeScopeKey(restoredSchoolId, mergedUser.id, mergedUser.role);
              setIsOnline(true);
              isOnlineRef.current = true;
              tokenRef.current = savedToken;
              currentUserRef.current = mergedUser;
              activeScopeKeyRef.current = scope;
              setToken(savedToken);
              setCurrentUser(mergedUser);
              await setOfflineCache(LAST_USER_CACHE_KEY, mergedUser);
              if (restoredSchoolId) {
                setSelectedSchoolSlug(restoredSchoolId);
                setSchoolLocked(true);
                await saveSchoolSlug(restoredSchoolId);
              }
              await refreshOutboxState(scope);
              // Drain any queued offline changes BEFORE pulling fresh snapshot so nothing is overwritten!
              await syncPendingMutations({ skipProbe: true, manual: false });
              await Promise.all([
                refreshWorkspace(savedToken, scope),
                refreshConversations(savedToken, scope),
                refreshTransport(savedToken, scope),
              ]);
            } else {
              await clearSessionToken();
            }
          } catch (err) {
            if (err?.status === 401) {
              await clearSessionToken();
            } else if (
              isNetworkOfflineError(err) &&
              savedLastUser?.id &&
              (savedLastUser?.schoolId || effectiveSavedSlug)
            ) {
              // Cold start completely offline: restore cached session & workspace seamlessly!
              const restoredSchoolId = String(savedLastUser.schoolId || effectiveSavedSlug || '')
                .trim()
                .toLowerCase();
              const restoredUser = normalizeUserWithSchool(savedLastUser, restoredSchoolId);
              const scope = safeScopeKey(restoredSchoolId, restoredUser.id, restoredUser.role);
              const [cachedSnap, cachedConvs, cachedContacts, cachedTransport] = await Promise.all([
                getOfflineCache(`workspace:${scope}`),
                getOfflineCache(`conversations:${scope}`),
                getOfflineCache(`contacts:${scope}`),
                getOfflineCache(`transport:${scope}`),
              ]);
              if (active && cachedSnap) {
                setIsOnline(false);
                isOnlineRef.current = false;
                tokenRef.current = savedToken;
                currentUserRef.current = restoredUser;
                activeScopeKeyRef.current = scope;
                setToken(savedToken);
                setCurrentUser(restoredUser);
                setSnapshot(cachedSnap);
                snapshotRef.current = cachedSnap;
                if (Array.isArray(cachedConvs)) setConversations(cachedConvs);
                if (Array.isArray(cachedContacts)) setContacts(cachedContacts);
                if (cachedTransport) {
                  setTransportData(cachedTransport);
                  transportRef.current = cachedTransport;
                }
                if (restoredSchoolId) {
                  setSelectedSchoolSlug(restoredSchoolId);
                  setSchoolLocked(true);
                }
                await refreshOutboxState(scope);
              }
            }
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
  }, [loadSchools, refreshConversations, refreshOutboxState, refreshTransport, refreshWorkspace, syncPendingMutations]);

  // Automatic sync + fresh pull on app foreground (AppState -> active)
  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active' && tokenRef.current) {
        syncPendingMutations({ skipProbe: false, manual: false })
          .then((result) => {
            if (
              tokenRef.current &&
              result &&
              result.syncedCount === 0 &&
              !result.stoppedOffline &&
              !result.authExpired
            ) {
              refreshWorkspace(tokenRef.current, activeScopeKeyRef.current, { silent: true });
              refreshConversations(tokenRef.current, activeScopeKeyRef.current);
              if (transportRef.current) {
                refreshTransport(tokenRef.current, activeScopeKeyRef.current);
              }
            }
          })
          .catch(() => {});
      }
    });
    return () => {
      sub?.remove?.();
    };
  }, [refreshConversations, refreshTransport, refreshWorkspace, syncPendingMutations]);

  const pendingCount = outboxItems.filter((i) => i.status === 'pending').length;
  const failedMutations = outboxItems.filter((i) => i.status === 'failed');

  // Automatic health-probe + sync loop while offline or while queued mutations remain
  useEffect(() => {
    if (!token || (!pendingCount && isOnline)) return undefined;
    const timer = setInterval(async () => {
      const reachable = await probeBackendReachable(`${API_BASE_URL}/api/health`);
      if (reachable) {
        setIsOnline(true);
        const result = await syncPendingMutations({ skipProbe: true, manual: false });
        if (result.syncedCount === 0 && pendingCount === 0) {
          refreshWorkspace(tokenRef.current, activeScopeKeyRef.current, { silent: true });
          refreshConversations(tokenRef.current, activeScopeKeyRef.current);
        }
      } else {
        setIsOnline(false);
      }
    }, 15000);
    return () => clearInterval(timer);
  }, [isOnline, pendingCount, refreshConversations, refreshWorkspace, syncPendingMutations, token]);

  // Tenant-isolated WebSocket connection for real-time messaging + instant reconnect sync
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
              setIsOnline(true);
              isOnlineRef.current = true;
              syncPendingMutations({ skipProbe: true, manual: false })
                .then((result) => {
                  if (
                    tokenRef.current &&
                    result &&
                    result.syncedCount === 0 &&
                    !result.stoppedOffline &&
                    !result.authExpired
                  ) {
                    refreshWorkspace(tokenRef.current, activeScopeKeyRef.current, { silent: true });
                    refreshConversations(tokenRef.current, activeScopeKeyRef.current);
                    if (transportRef.current) {
                      refreshTransport(tokenRef.current, activeScopeKeyRef.current);
                    }
                  }
                })
                .catch(() => {});
            } else if (
              payload?.type === 'message:created' ||
              payload?.type === 'conversation:read'
            ) {
              wsSeqRef.current += 1;
              setLastWsEvent({ ...payload, seq: wsSeqRef.current });
              refreshConversations(tokenRef.current);
            } else if (payload?.type === 'workspace:updated') {
              // Drain any queued offline changes before pulling fresh server state
              const currentScope = activeScopeKeyRef.current;
              getOutboxItems(currentScope)
                .then((items) => {
                  const hasPending = Array.isArray(items) && items.some((i) => i.status === 'pending');
                  if (hasPending) {
                    return syncPendingMutations({ skipProbe: true, manual: false });
                  }
                  return refreshWorkspace(tokenRef.current, currentScope, { silent: true });
                })
                .catch(() => {
                  refreshWorkspace(tokenRef.current, currentScope, { silent: true });
                });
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
  }, [currentUser?.id, refreshConversations, refreshTransport, refreshWorkspace, syncPendingMutations, token]);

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
      let step = 'auth';
      try {
        const cleanEmail = String(email || '').trim().toLowerCase();
        const res = await apiRequest('/api/auth/login', {
          method: 'POST',
          body: { schoolId, email: cleanEmail, password },
        });
        if (!res?.token || res?.role === 'saas_admin' || !res?.user?.id) {
          throw new Error('Use a school account (Admin, Teacher, Finance, Parent, or Student) on mobile.');
        }

        step = 'reset';
        if (typeof wsRef.current?.close === 'function') {
          wsRef.current.close();
          wsRef.current = null;
        }
        setIsOnline(true);
        isOnlineRef.current = true;
        setSyncPausedReason('');
        setSnapshot(null);
        snapshotRef.current = null;
        setConversations([]);
        setContacts([]);
        setTransportData(null);
        transportRef.current = null;
        setWsConnected(false);
        setLastWsEvent(null);

        step = 'scope';
        const cleanSchoolId = String(res.schoolId || res.user.schoolId || schoolId || '')
          .trim()
          .toLowerCase();
        const loginUser = cleanSchoolId ? { ...res.user, schoolId: cleanSchoolId } : { ...res.user };
        const scope = safeScopeKey(cleanSchoolId, loginUser.id, loginUser.role);
        tokenRef.current = res.token;
        currentUserRef.current = loginUser;
        activeScopeKeyRef.current = scope;
        selectedSchoolSlugRef.current = cleanSchoolId;
        setToken(res.token);
        setCurrentUser(loginUser);
        setSelectedSchoolSlug(cleanSchoolId);
        setSchoolLocked(Boolean(cleanSchoolId));

        step = 'persist';
        const matchedSchool = Array.isArray(schools)
          ? schools.find((s) => s && s.id === cleanSchoolId)
          : null;
        const persistOps = [
          saveSessionToken(res.token),
          saveSchoolSlug(cleanSchoolId),
          setOfflineCache(LAST_USER_CACHE_KEY, loginUser),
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

        step = 'outbox';
        if (typeof refreshOutboxState === 'function') {
          await refreshOutboxState(scope);
        }
        // Replay any previously queued items for this user before refreshing live data
        step = 'sync';
        if (typeof syncPendingMutations === 'function') {
          await syncPendingMutations({ skipProbe: true, manual: false });
        }

        step = 'hydrate';
        await Promise.all([
          refreshWorkspace(res.token, scope),
          refreshConversations(res.token, scope),
          refreshTransport(res.token, scope),
        ]);
        return res;
      } catch (err) {
        if (err?.name === 'TypeError' && /not a function/i.test(String(err?.message || ''))) {
          throw new Error(`Sign-in error (${step}): ${err.message}`);
        }
        throw err;
      } finally {
        setBusy(false);
      }
    },
    [refreshConversations, refreshOutboxState, refreshTransport, refreshWorkspace, schools, syncPendingMutations]
  );

  const logout = useCallback(async () => {
    const savedPending = outboxItems.filter((i) => i.status === 'pending').length;
    tokenRef.current = '';
    currentUserRef.current = null;
    activeScopeKeyRef.current = '';
    setToken('');
    setCurrentUser(null);
    setSnapshot(null);
    snapshotRef.current = null;
    setConversations([]);
    setContacts([]);
    setTransportData(null);
    transportRef.current = null;
    setWsConnected(false);
    setLastWsEvent(null);
    setSyncPausedReason('');
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    await clearSessionToken();
    await refreshOutboxState('');
    if (savedPending > 0) {
      showToast(
        `Signed out. ${savedPending} offline change${savedPending === 1 ? '' : 's'} remain saved for your next sign-in.`
      );
    }
  }, [outboxItems, refreshOutboxState, showToast]);

  const retryFailedMutation = useCallback(
    async (id) => {
      await updateOutboxMutation(id, { status: 'pending', lastError: '' });
      await refreshOutboxState(activeScopeKeyRef.current);
      await syncPendingMutations({ skipProbe: false, manual: true });
    },
    [refreshOutboxState, syncPendingMutations]
  );

  const retryAllFailedMutations = useCallback(async () => {
    const scope = activeScopeKeyRef.current;
    const failed = (await getOutboxItems(scope)).filter((i) => i.status === 'failed');
    if (failed.length === 0) return;
    await Promise.all(
      failed.map((item) => updateOutboxMutation(item.id, { status: 'pending', lastError: '' }))
    );
    await refreshOutboxState(scope);
    await syncPendingMutations({ skipProbe: false, manual: true });
  }, [refreshOutboxState, syncPendingMutations]);

  const discardQueuedMutation = useCallback(
    async (id) => {
      await removeOutboxMutation(id);
      await refreshOutboxState(activeScopeKeyRef.current);
      if (tokenRef.current && isOnline) {
        refreshWorkspace(tokenRef.current, activeScopeKeyRef.current);
      }
      showToast('Queued change discarded.');
    },
    [isOnline, refreshOutboxState, refreshWorkspace, showToast]
  );

  const runMutation = useCallback(
    async (fn, successMsg = '') => {
      setBusy(true);
      try {
        const res = await fn();
        setIsOnline(true);
        if (res && res.snapshot) {
          await persistSnapshot(res.snapshot);
        } else if (res && (res.school || res.students)) {
          await persistSnapshot(res);
        }
        if (successMsg) showToast(successMsg);
        return res;
      } catch (err) {
        if (isNetworkOfflineError(err)) setIsOnline(false);
        showToast(err?.message || 'Action failed. Please try again.');
        throw err;
      } finally {
        setBusy(false);
      }
    },
    [persistSnapshot, showToast]
  );

  // Offline-first mutation runner: saves locally & queues in FIFO outbox when offline
  const runOfflineMutation = useCallback(
    async ({
      path,
      method = 'POST',
      body,
      label,
      category = 'Workspace',
      dedupeKey = '',
      successMsg = '',
      applyOptimistic,
      applyOptimisticTransport,
    }) => {
      setBusy(true);
      const user = currentUserRef.current;
      const resolvedSchoolId =
        user?.schoolId || snapshotRef.current?.school?.id || selectedSchoolSlugRef.current || '';
      const scope =
        activeScopeKeyRef.current ||
        (user?.id && resolvedSchoolId
          ? safeScopeKey(resolvedSchoolId, user.id, user.role)
          : '');

      const queueLocally = async () => {
        if (!scope || !user?.id) {
          const authErr = new Error('Sign in required to save changes offline.');
          showToast(authErr.message);
          throw authErr;
        }
        const item = await enqueueOutboxMutation({
          scopeKey: scope,
          schoolId: resolvedSchoolId,
          userId: user.id,
          role: user.role,
          method,
          path,
          body,
          label: label || 'Queued update',
          category,
          dedupeKey,
        });
        if (typeof applyOptimistic === 'function' && snapshotRef.current) {
          const nextSnap = applyOptimistic(snapshotRef.current);
          if (nextSnap) await persistSnapshot(nextSnap, scope);
        }
        if (typeof applyOptimisticTransport === 'function' && transportRef.current) {
          const nextTrans = applyOptimisticTransport(transportRef.current);
          if (nextTrans) await persistTransport(nextTrans, scope);
        }
        await refreshOutboxState(scope);
        showToast(`${label || 'Change'} saved offline — will sync when connected.`);
        return { __queuedOffline: true, item };
      };

      try {
        // Queue immediately when already known to be offline (avoids 15s wait with disabled buttons)
        if (!isOnlineRef.current) {
          return await queueLocally();
        }
        const res = await apiRequest(path, {
          method,
          token: tokenRef.current,
          body,
          timeoutMs: 6000,
        });
        setIsOnline(true);
        isOnlineRef.current = true;
        if (res?.snapshot) {
          await persistSnapshot(res.snapshot, scope);
        } else if (res?.school && res?.students) {
          await persistSnapshot(res, scope);
        }
        if (res?.overview) {
          await persistTransport(res.overview, scope);
        }
        if (successMsg) showToast(successMsg);
        return res;
      } catch (err) {
        if (isNetworkOfflineError(err)) {
          setIsOnline(false);
          isOnlineRef.current = false;
          return await queueLocally();
        }
        showToast(err?.message || 'Action failed. Please try again.');
        throw err;
      } finally {
        setBusy(false);
      }
    },
    [persistSnapshot, persistTransport, refreshOutboxState, showToast]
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
    currentUser: normalizeUserWithSchool(snapshot?.currentUser || currentUser, activeSchoolId),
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
    isOnline,
    isSyncing,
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
        if (!isOnline) throw new Error('Adding a bus route requires an internet connection.');
        const res = await apiRequest('/api/transport/buses', {
          method: 'POST',
          token: tokenRef.current,
          body: payload,
        });
        if (res?.overview) await persistTransport(res.overview);
        return res;
      }, 'Bus route added.'),
    updateTransportBus: (busId, payload) =>
      runMutation(async () => {
        if (!isOnline) throw new Error('Updating a bus route requires an internet connection.');
        const res = await apiRequest(`/api/transport/buses/${encodeURIComponent(busId)}`, {
          method: 'PATCH',
          token: tokenRef.current,
          body: payload,
        });
        if (res?.overview) await persistTransport(res.overview);
        return res;
      }, 'Bus route updated.'),
    deleteTransportBus: (busId) =>
      runMutation(async () => {
        if (!isOnline) throw new Error('Removing a bus route requires an internet connection.');
        const res = await apiRequest(`/api/transport/buses/${encodeURIComponent(busId)}`, {
          method: 'DELETE',
          token: tokenRef.current,
        });
        if (res?.overview) await persistTransport(res.overview);
        return res;
      }, 'Bus route removed.'),
    advanceTransportBus: (busId) =>
      runOfflineMutation({
        path: `/api/transport/buses/${encodeURIComponent(busId)}/advance`,
        method: 'POST',
        label: `Advance bus stop (${busId})`,
        category: 'Transport',
        successMsg: 'Bus moved to next stop.',
      }),
    pingTransportBus: (busId, payload) =>
      runOfflineMutation({
        path: `/api/transport/buses/${encodeURIComponent(busId)}/ping`,
        method: 'POST',
        body: payload,
        label: `GPS ping (${busId})`,
        category: 'Transport',
        dedupeKey: `transport:ping:${busId}`,
        successMsg: 'Live GPS ping saved.',
        applyOptimisticTransport: (prev) => ({
          ...prev,
          buses: (prev.buses || []).map((b) =>
            b.id === busId
              ? { ...b, lat: payload.lat, lng: payload.lng, status: payload.status || b.status }
              : b
          ),
        }),
      }),
    recordTransportBoarding: (payload) =>
      runOfflineMutation({
        path: '/api/transport/boarding',
        method: 'POST',
        body: payload,
        label: `Boarding (${payload.studentId || 'student'} · ${payload.status || ''})`,
        category: 'Transport',
        successMsg: 'Boarding entry recorded.',
        applyOptimisticTransport: (prev) => {
          const studentObj = (snapshotRef.current?.students || []).find(
            (s) => s.id === payload.studentId
          );
          return {
            ...prev,
            boardingLogs: [
              {
                id: `offline-brd-${Date.now()}`,
                ...payload,
                studentName: studentObj?.name || payload.studentId,
                date: snapshotRef.current?.todayIso || getTodayIsoDate(),
                loggedAt: new Date().toISOString(),
                offlinePending: true,
              },
              ...(prev.boardingLogs || []),
            ],
          };
        },
      }),
    createTransportAlert: (payload) =>
      runOfflineMutation({
        path: '/api/transport/alerts',
        method: 'POST',
        body: payload,
        label: `Route alert: ${String(payload.message || '').slice(0, 28)}`,
        category: 'Transport',
        successMsg: 'Route alert posted.',
        applyOptimisticTransport: (prev) => ({
          ...prev,
          alerts: [
            {
              id: `offline-alt-${Date.now()}`,
              ...payload,
              resolved: false,
              createdAt: new Date().toISOString(),
              offlinePending: true,
            },
            ...(prev.alerts || []),
          ],
        }),
      }),
    resolveTransportAlert: (alertId) =>
      runOfflineMutation({
        path: `/api/transport/alerts/${encodeURIComponent(alertId)}/resolve`,
        method: 'PATCH',
        label: `Resolve alert (${alertId})`,
        category: 'Transport',
        dedupeKey: `transport:alert:resolve:${alertId}`,
        successMsg: 'Alert resolved.',
        applyOptimisticTransport: (prev) => ({
          ...prev,
          alerts: (prev.alerts || []).map((a) =>
            a.id === alertId ? { ...a, resolved: true, offlinePending: true } : a
          ),
        }),
      }),
    setRollStatus: (studentId, status, date, section) =>
      runOfflineMutation({
        path: `/api/roll/${encodeURIComponent(studentId)}`,
        method: 'PATCH',
        body: { status, date, section },
        label: `Mark ${studentId} ${status}`,
        category: 'Attendance',
        dedupeKey: `roll:${studentId}:${date || 'today'}`,
        applyOptimistic: (prev) => {
          const today = prev.todayIso || getTodayIsoDate();
          if (date && date !== today) return prev;
          return {
            ...prev,
            rollStudents: (prev.rollStudents || []).map((s) =>
              s.id === studentId ? { ...s, status } : s
            ),
          };
        },
      }),
    markAllPresent: (section, date) =>
      runOfflineMutation({
        path: '/api/roll/mark-all-present',
        method: 'POST',
        body: { section, date },
        label: `Mark all present (${section || 'all'})`,
        category: 'Attendance',
        dedupeKey: `roll:mark-all:${section || 'all'}:${date || 'today'}`,
        successMsg: 'Marked class scholars present.',
        applyOptimistic: (prev) => {
          const today = prev.todayIso || getTodayIsoDate();
          if (date && date !== today) return prev;
          return {
            ...prev,
            rollStudents: (prev.rollStudents || []).map((s) =>
              !section || s.section === section ? { ...s, status: 'present' } : s
            ),
          };
        },
      }),
    submitRoll: (section, date) =>
      runOfflineMutation({
        path: '/api/roll/submit',
        method: 'POST',
        body: { section, date },
        label: `Submit roll (${section || 'all'})`,
        category: 'Attendance',
        dedupeKey: `roll:submit:${section || 'all'}:${date || 'today'}`,
        successMsg: 'Morning attendance roll submitted.',
        applyOptimistic: (prev) => {
          const today = prev.todayIso || getTodayIsoDate();
          if (date && date !== today) return prev;
          const nextSubs = { ...(prev.rollSubmissions || {}) };
          const keys = section
            ? [section]
            : Object.keys(nextSubs).length > 0
              ? Object.keys(nextSubs)
              : ['10b', '11a'];
          for (const k of keys) {
            nextSubs[k] = {
              ...(nextSubs[k] || {}),
              submitted: true,
              submittedAt: nextSubs[k]?.submittedAt || 'Pending sync',
            };
          }
          return { ...prev, rollSubmissions: nextSubs, rollSubmitted: true };
        },
      }),
    submitInvoiceUtr: (invoiceId, paymentRef) =>
      runOfflineMutation({
        path: `/api/invoices/${encodeURIComponent(invoiceId)}/submit-utr`,
        method: 'POST',
        body: { paymentRef },
        label: `Submit UTR (${invoiceId})`,
        category: 'Fees',
        dedupeKey: `invoice:utr:${invoiceId}`,
        successMsg: 'UTR reference submitted for verification.',
        applyOptimistic: (prev) => ({
          ...prev,
          invoices: (prev.invoices || []).map((inv) =>
            inv.id === invoiceId
              ? { ...inv, status: 'Pending Verification', paymentRef, paymentMode: 'UPI / UTR' }
              : inv
          ),
        }),
      }),
    markInvoicePaid: (invoiceId, paymentMode = 'UPI') =>
      runOfflineMutation({
        path: `/api/invoices/${encodeURIComponent(invoiceId)}/pay`,
        method: 'POST',
        body: { paymentMode },
        label: `Record payment (${invoiceId})`,
        category: 'Fees',
        dedupeKey: `invoice:pay:${invoiceId}`,
        successMsg: 'Payment recorded.',
        applyOptimistic: (prev) => ({
          ...prev,
          invoices: (prev.invoices || []).map((inv) =>
            inv.id === invoiceId ? { ...inv, status: 'Paid', paymentMode, reminded: false } : inv
          ),
        }),
      }),
    createInvoice: (payload) =>
      runOfflineMutation({
        path: '/api/invoices',
        method: 'POST',
        body: payload,
        label: `Create challan (${payload.studentName || 'student'})`,
        category: 'Fees',
        successMsg: 'Fee challan created.',
        applyOptimistic: (prev) => ({
          ...prev,
          invoices: [
            {
              id: `offline-inv-${Date.now()}`,
              ...payload,
              status: 'Due',
              offlinePending: true,
            },
            ...(prev.invoices || []),
          ],
        }),
      }),
    createBulkInvoices: (payload) =>
      runMutation(async () => {
        if (!isOnline) throw new Error('Bulk challan generation requires an internet connection.');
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
      }),
    sendInvoiceReminder: (invoiceId) =>
      runOfflineMutation({
        path: `/api/invoices/${encodeURIComponent(invoiceId)}/remind`,
        method: 'POST',
        label: `Fee reminder (${invoiceId})`,
        category: 'Fees',
        dedupeKey: `invoice:remind:${invoiceId}`,
        successMsg: 'Payment reminder sent.',
        applyOptimistic: (prev) => ({
          ...prev,
          invoices: (prev.invoices || []).map((inv) =>
            inv.id === invoiceId ? { ...inv, reminded: true } : inv
          ),
        }),
      }),
    remindAllInvoices: () =>
      runOfflineMutation({
        path: '/api/invoices/remind-all',
        method: 'POST',
        label: 'Batch fee reminders',
        category: 'Fees',
        dedupeKey: 'invoice:remind-all',
        successMsg: 'Reminders sent for all open challans.',
        applyOptimistic: (prev) => ({
          ...prev,
          invoices: (prev.invoices || []).map((inv) =>
            inv.status !== 'Paid' ? { ...inv, reminded: true } : inv
          ),
        }),
      }),
    rejectInvoiceUtr: (invoiceId, reason = '') =>
      runOfflineMutation({
        path: `/api/invoices/${encodeURIComponent(invoiceId)}/reject-utr`,
        method: 'POST',
        body: { reason },
        label: `Reject UTR (${invoiceId})`,
        category: 'Fees',
        dedupeKey: `invoice:reject-utr:${invoiceId}`,
        successMsg: 'UTR rejected and challan reopened.',
        applyOptimistic: (prev) => ({
          ...prev,
          invoices: (prev.invoices || []).map((inv) =>
            inv.id === invoiceId ? { ...inv, status: 'Due', rejectionReason: reason } : inv
          ),
        }),
      }),
    deleteInvoice: (invoiceId) =>
      runMutation(() => {
        if (!isOnline) throw new Error('Deleting a challan requires an internet connection.');
        return apiRequest(`/api/invoices/${encodeURIComponent(invoiceId)}`, {
          method: 'DELETE',
          token: tokenRef.current,
        });
      }, 'Fee challan deleted.'),
    createLeaveRequest: (payload) =>
      runOfflineMutation({
        path: '/api/leave-requests',
        method: 'POST',
        body: payload,
        label: `Leave request (${payload.studentName || payload.type || 'leave'})`,
        category: 'Leave',
        successMsg: 'Leave / pickup request submitted.',
        applyOptimistic: (prev) => ({
          ...prev,
          leaveRequests: [
            {
              id: `offline-lv-${Date.now()}`,
              ...payload,
              status: 'Pending',
              offlinePending: true,
            },
            ...(prev.leaveRequests || []),
          ],
        }),
      }),
    decideLeaveRequest: (id, status, decisionNote = '') =>
      runOfflineMutation({
        path: `/api/leave-requests/${encodeURIComponent(id)}/decision`,
        method: 'PATCH',
        body: { status, decisionNote },
        label: `Leave ${status.toLowerCase()} (${id})`,
        category: 'Leave',
        dedupeKey: `leave:decision:${id}`,
        successMsg: `Leave request ${status.toLowerCase()}.`,
        applyOptimistic: (prev) => ({
          ...prev,
          leaveRequests: (prev.leaveRequests || []).map((lr) =>
            lr.id === id ? { ...lr, status, decisionNote } : lr
          ),
        }),
      }),
    withdrawLeaveRequest: (id) =>
      runMutation(() => {
        if (!isOnline) throw new Error('Withdrawing a leave request requires an internet connection.');
        return apiRequest(`/api/leave-requests/${encodeURIComponent(id)}`, {
          method: 'DELETE',
          token: tokenRef.current,
        });
      }, 'Leave request withdrawn.'),
    payLabFee: (studentId) =>
      runOfflineMutation({
        path: '/api/parent/pay-lab-fee',
        method: 'POST',
        body: studentId ? { studentId } : {},
        label: 'Issue excursion fee challan',
        category: 'Fees',
        dedupeKey: `parent:lab-fee:${studentId || 'default'}`,
        successMsg: 'Excursion fee challan issued as Due. Complete payment in Fees.',
      }),
    signExcursionSlip: (studentId) =>
      runOfflineMutation({
        path: '/api/parent/sign-slip',
        method: 'POST',
        body: studentId ? { studentId } : {},
        label: 'Sign excursion slip',
        category: 'Parent',
        dedupeKey: `parent:sign-slip:${studentId || 'default'}`,
        successMsg: 'Excursion permission slip signed.',
        applyOptimistic: (prev) => ({
          ...prev,
          parentSlipSigned: true,
          students: (prev.students || []).map((s) =>
            !studentId || s.id === studentId ? { ...s, excursionSlipSigned: true } : s
          ),
        }),
      }),
    updateGradebookField: (section, studentId, field, value) =>
      runOfflineMutation({
        path: `/api/gradebook/${encodeURIComponent(section)}/${encodeURIComponent(studentId)}`,
        method: 'PATCH',
        body: { field, value },
        label: `Update ${field} (${studentId})`,
        category: 'Gradebook',
        dedupeKey: `gradebook:${section}:${studentId}:${field}`,
        successMsg: 'Gradebook updated.',
        applyOptimistic: (prev) => ({
          ...prev,
          gradebook: {
            ...(prev.gradebook || {}),
            [section]: ((prev.gradebook || {})[section] || []).map((entry) =>
              entry.studentId === studentId ? { ...entry, [field]: value } : entry
            ),
          },
        }),
      }),
    publishGradebookSection: (section) =>
      runOfflineMutation({
        path: `/api/gradebook/${encodeURIComponent(section)}/publish`,
        method: 'POST',
        label: `Publish gradebook (${section})`,
        category: 'Gradebook',
        dedupeKey: `gradebook:publish:${section}`,
        successMsg: `Section ${section.toUpperCase()} report cards published.`,
        applyOptimistic: (prev) => ({
          ...prev,
          publishedSections: { ...(prev.publishedSections || {}), [section]: true },
        }),
      }),
    submitAssignment: (assignmentId, text) =>
      runOfflineMutation({
        path: `/api/assignments/${encodeURIComponent(assignmentId)}/submit`,
        method: 'POST',
        body: { text },
        label: `Submit homework (${assignmentId})`,
        category: 'Homework',
        dedupeKey: `assignment:submit:${assignmentId}`,
        successMsg: 'Assignment submitted.',
      }),
    fetchThread: async (conversationId) => {
      const scope = activeScopeKeyRef.current;
      const cacheKey = scope && conversationId ? `thread:${scope}:${conversationId}` : '';
      try {
        const res = await apiRequest(
          `/api/messages/conversations/${encodeURIComponent(conversationId)}`,
          { token: tokenRef.current }
        );
        setIsOnline(true);
        if (cacheKey) await setOfflineCache(cacheKey, res);
        return res;
      } catch (err) {
        if (isNetworkOfflineError(err) && cacheKey) {
          setIsOnline(false);
          const cached = await getOfflineCache(cacheKey);
          if (cached) return cached;
        }
        throw err;
      }
    },
    sendMessage: async (conversationId, body) => {
      const user = currentUserRef.current;
      const resolvedSchoolId =
        user?.schoolId || snapshotRef.current?.school?.id || selectedSchoolSlugRef.current || '';
      const scope =
        activeScopeKeyRef.current ||
        (user?.id && resolvedSchoolId
          ? safeScopeKey(resolvedSchoolId, user.id, user.role)
          : '');
      const clientMsgId = `m-${Date.now()}-${Math.floor(1000 + Math.random() * 8999)}`;

      const queueOfflineMsg = async () => {
        if (!scope || !user?.id) {
          throw new Error('Sign in required to save messages offline.');
        }
        const queuedMsg = {
          id: clientMsgId,
          clientMsgId,
          conversationId,
          senderId: user?.id || '',
          senderName: user?.name || 'You',
          senderRole: user?.role || '',
          body,
          createdAtIso: new Date().toISOString(),
          readBy: user?.id ? [user.id] : [],
          pending: true,
          offlineQueued: true,
        };
        await enqueueOutboxMutation({
          scopeKey: scope,
          schoolId: resolvedSchoolId,
          userId: user?.id,
          role: user?.role,
          method: 'POST',
          path: `/api/messages/conversations/${encodeURIComponent(conversationId)}/messages`,
          body: { body, clientMsgId },
          label: `Message: ${String(body).slice(0, 32)}`,
          category: 'Messages',
          clientMsgId,
        });
        await refreshOutboxState(scope);
        const threadCacheKey = `thread:${scope}:${conversationId}`;
        const existingThread = (await getOfflineCache(threadCacheKey)) || { messages: [] };
        await setOfflineCache(threadCacheKey, {
          ...existingThread,
          messages: [...(existingThread.messages || []), queuedMsg],
        });
        const nextConvs = conversationsRef.current.map((c) =>
          c.id === conversationId
            ? { ...c, lastMessageText: body, lastMessageAtIso: queuedMsg.createdAtIso }
            : c
        );
        setConversations(nextConvs);
        await setOfflineCache(`conversations:${scope}`, nextConvs);
        showToast('Message saved offline — will send when connected.');
        return { queuedOffline: true, message: queuedMsg };
      };

      if (!isOnlineRef.current) {
        return queueOfflineMsg();
      }

      try {
        const res = await apiRequest(
          `/api/messages/conversations/${encodeURIComponent(conversationId)}/messages`,
          {
            method: 'POST',
            token: tokenRef.current,
            body: { body, clientMsgId },
            timeoutMs: 6000,
          }
        );
        setIsOnline(true);
        isOnlineRef.current = true;
        await refreshConversations(tokenRef.current, scope);
        return res;
      } catch (err) {
        if (scope && isNetworkOfflineError(err)) {
          setIsOnline(false);
          isOnlineRef.current = false;
          return queueOfflineMsg();
        }
        throw err;
      }
    },
    startConversation: async (recipientIds, title = '') => {
      if (!isOnline) throw new Error('Starting a new conversation requires an internet connection.');
      const res = await apiRequest('/api/messages/conversations', {
        method: 'POST',
        token: tokenRef.current,
        body: { recipientIds, title, type: 'direct' },
      });
      await refreshConversations(tokenRef.current);
      return res;
    },
    markThreadRead: async (conversationId) => {
      if (!isOnline) return;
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
      runOfflineMutation({
        path: '/api/settings',
        method: 'PUT',
        body: payload,
        label: 'Update school settings',
        category: 'Settings',
        dedupeKey: 'settings',
        successMsg: 'School settings saved.',
        applyOptimistic: (prev) => ({ ...prev, settings: payload }),
      }),
    payInvoiceOnline: async (invoiceId) => {
      if (!isOnline) throw new Error('Online payment requires an internet connection.');
      const result = await startMobileRazorpayPayment(invoiceId, tokenRef.current);
      if (result?.snapshot) {
        await persistSnapshot(result.snapshot);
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

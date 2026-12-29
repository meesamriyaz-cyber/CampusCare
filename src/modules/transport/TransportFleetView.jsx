import React, { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCampus } from '../../context/CampusContext';
import { isSchoolModuleActive } from '../../data/moduleCatalog';
import {
  getOfflineCache,
  isNetworkOfflineError,
  setOfflineCache,
} from '../../utils/offlineStore';
import { BusFormModal } from './BusFormModal';
import { TransportMap } from './TransportMap';

const BUS_STATUS_STYLES = {
  on_route: 'bg-success-container text-on-success-container',
  delayed: 'bg-light-error-container text-light-on-error-container',
  parked: 'bg-light-surface-container-high text-light-on-surface-variant',
  completed: 'bg-light-surface-container text-light-primary',
};

function busStatusText(bus) {
  if (bus.status === 'delayed') {
    return bus.delayMinutes > 0 ? `Delayed +${bus.delayMinutes}m` : 'Delayed';
  }
  if (bus.status === 'completed') return 'Arrived';
  if (bus.status === 'parked') return 'Parked';
  return 'On route';
}

function formatTime(iso) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '—';
  }
}

export function TransportFleetView() {
  const queryClient = useQueryClient();
  const {
    activeSchool,
    activeScopeKey,
    syncVersion,
    queueOfflineMutation,
    role,
    students,
    apiRequest,
    showToast,
  } = useCampus();

  const isManager = role === 'school_admin' || role === 'admin';
  const canOperate = isManager || role === 'faculty';
  const isFamily = role === 'parent' || role === 'student';
  const moduleActive = isSchoolModuleActive(activeSchool, 'transport');

  const queryKey = ['transport', activeSchool?.id || 'default'];
  const transportCacheKey = activeScopeKey ? `transport:${activeScopeKey}` : '';

  const overviewQuery = useQuery({
    queryKey,
    enabled: Boolean(activeSchool?.id && moduleActive),
    queryFn: async () => {
      try {
        const data = await apiRequest('/api/transport/overview');
        if (transportCacheKey) await setOfflineCache(transportCacheKey, data);
        return data;
      } catch (err) {
        if (isNetworkOfflineError(err) && transportCacheKey) {
          const cached = await getOfflineCache(transportCacheKey);
          if (cached) return cached;
        }
        throw err;
      }
    },
    retry: (failureCount, err) => !isNetworkOfflineError(err) && failureCount < 1,
    refetchInterval: 20000,
  });

  useEffect(() => {
    if (syncVersion > 0 && activeSchool?.id && moduleActive) {
      queryClient.invalidateQueries({ queryKey });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [syncVersion]);

  const buses = overviewQuery.data?.buses || [];
  const boardingLogs = overviewQuery.data?.boardingLogs || [];
  const alerts = overviewQuery.data?.alerts || [];
  const schoolCenter = overviewQuery.data?.schoolCenter || { lat: 34.0695, lng: 74.8206 };

  const [selectedBusId, setSelectedBusId] = useState('');
  const [activeTab, setActiveTab] = useState('routes'); // 'routes' | 'boarding' | 'alerts'
  const [busModalOpen, setBusModalOpen] = useState(false);
  const [editingBus, setEditingBus] = useState(null);
  const [confirmDeleteBusId, setConfirmDeleteBusId] = useState('');
  const [gpsBusy, setGpsBusy] = useState(false);

  // Boarding draft
  const [boardingStudentId, setBoardingStudentId] = useState('');
  const [boardingStatus, setBoardingStatus] = useState('boarded');
  const [boardingStop, setBoardingStop] = useState('');

  // Alert draft
  const [alertMessage, setAlertMessage] = useState('');
  const [alertSeverity, setAlertSeverity] = useState('warning');
  const [alertDelay, setAlertDelay] = useState('10');

  useEffect(() => {
    if (!selectedBusId && buses.length > 0) {
      setSelectedBusId(buses[0].id);
    } else if (selectedBusId && !buses.some((b) => b.id === selectedBusId)) {
      setSelectedBusId(buses[0]?.id || '');
    }
  }, [buses, selectedBusId]);

  const selectedBus = useMemo(
    () => buses.find((b) => b.id === selectedBusId) || buses[0] || null,
    [buses, selectedBusId]
  );

  const openAlertsCount = alerts.filter((a) => !a.resolved).length;
  const activeBusCount = buses.filter((b) => b.status === 'on_route' || b.status === 'delayed').length;
  const delayedBusCount = buses.filter((b) => b.status === 'delayed').length;
  const todayIso = new Date().toISOString().slice(0, 10);
  const boardedTodayCount = boardingLogs.filter(
    (l) => l.date === todayIso && l.status === 'boarded'
  ).length;

  const updateCache = (overview) => {
    if (overview) {
      queryClient.setQueryData(queryKey, overview);
      if (transportCacheKey) setOfflineCache(transportCacheKey, overview);
    }
  };

  const requireTransportOnline = (label) => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      throw new Error(`${label} requires an internet connection.`);
    }
  };

  const saveBusMutation = useMutation({
    mutationFn: (payload) => {
      requireTransportOnline(editingBus ? 'Updating a bus route' : 'Adding a bus route');
      return editingBus
        ? apiRequest(`/api/transport/buses/${encodeURIComponent(editingBus.id)}`, {
            method: 'PATCH',
            body: JSON.stringify(payload),
          })
        : apiRequest('/api/transport/buses', {
            method: 'POST',
            body: JSON.stringify(payload),
          });
    },
    onSuccess: (res) => {
      updateCache(res.overview);
      if (res.bus?.id) setSelectedBusId(res.bus.id);
      setBusModalOpen(false);
      setEditingBus(null);
      showToast(editingBus ? 'Bus route updated.' : 'Bus route added.');
    },
    onError: (err) => showToast(err.message || 'Unable to save bus route.'),
  });

  const deleteBusMutation = useMutation({
    mutationFn: (busId) => {
      requireTransportOnline('Removing a bus route');
      return apiRequest(`/api/transport/buses/${encodeURIComponent(busId)}`, { method: 'DELETE' });
    },
    onSuccess: (res) => {
      updateCache(res.overview);
      setConfirmDeleteBusId('');
      showToast('Bus route removed.');
    },
    onError: (err) => showToast(err.message || 'Unable to remove bus route.'),
  });

  const advanceBusMutation = useMutation({
    mutationFn: async (busId) => {
      const queue = async () => {
        await queueOfflineMutation({
          method: 'POST',
          path: `/api/transport/buses/${encodeURIComponent(busId)}/advance`,
          label: `Advance bus stop (${busId})`,
          category: 'Transport',
        });
        return { __queuedOffline: true };
      };
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return queue();
      try {
        return await apiRequest(`/api/transport/buses/${encodeURIComponent(busId)}/advance`, {
          method: 'POST',
        });
      } catch (err) {
        if (isNetworkOfflineError(err)) return queue();
        throw err;
      }
    },
    onSuccess: (res) => {
      if (res?.__queuedOffline) {
        showToast('Stop advance queued offline — will sync when connected.');
        return;
      }
      updateCache(res.overview);
      showToast(`${res.bus?.busCode} moved to ${res.bus?.nextStop}.`);
    },
    onError: (err) => showToast(err.message || 'Unable to update bus location.'),
  });

  const pingBusMutation = useMutation({
    mutationFn: async ({ busId, ...coords }) => {
      const queue = async () => {
        await queueOfflineMutation({
          method: 'POST',
          path: `/api/transport/buses/${encodeURIComponent(busId)}/ping`,
          body: coords,
          label: `GPS ping (${busId})`,
          category: 'Transport',
          dedupeKey: `transport:ping:${busId}`,
        });
        const prev = queryClient.getQueryData(queryKey);
        if (prev?.buses) {
          updateCache({
            ...prev,
            buses: prev.buses.map((b) =>
              b.id === busId ? { ...b, lat: coords.lat, lng: coords.lng, status: coords.status || b.status } : b
            ),
          });
        }
        return { __queuedOffline: true };
      };
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return queue();
      try {
        return await apiRequest(`/api/transport/buses/${encodeURIComponent(busId)}/ping`, {
          method: 'POST',
          body: JSON.stringify(coords),
        });
      } catch (err) {
        if (isNetworkOfflineError(err)) return queue();
        throw err;
      }
    },
    onSuccess: (res) => {
      if (res?.__queuedOffline) {
        showToast('GPS ping saved offline — will sync when connected.');
        return;
      }
      updateCache(res.overview);
      showToast(`Live GPS updated for ${res.bus?.busCode}.`);
    },
    onError: (err) => showToast(err.message || 'Unable to send GPS ping.'),
  });

  const logBoardingMutation = useMutation({
    mutationFn: async (payload) => {
      const studentObj = students.find((s) => s.id === payload.studentId);
      const queue = async () => {
        await queueOfflineMutation({
          method: 'POST',
          path: '/api/transport/boarding',
          body: payload,
          label: `Boarding: ${studentObj?.name || payload.studentId} (${payload.status})`,
          category: 'Transport',
        });
        const prev = queryClient.getQueryData(queryKey);
        if (prev) {
          const entry = {
            id: `offline-brd-${Date.now()}`,
            ...payload,
            studentName: studentObj?.name || payload.studentId,
            date: new Date().toISOString().slice(0, 10),
            loggedAt: new Date().toISOString(),
            offlinePending: true,
          };
          updateCache({
            ...prev,
            boardingLogs: [entry, ...(prev.boardingLogs || [])],
          });
        }
        return { __queuedOffline: true, studentName: studentObj?.name || payload.studentId };
      };
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return queue();
      try {
        return await apiRequest('/api/transport/boarding', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      } catch (err) {
        if (isNetworkOfflineError(err)) return queue();
        throw err;
      }
    },
    onSuccess: (res) => {
      setBoardingStudentId('');
      setBoardingStop('');
      if (res?.__queuedOffline) {
        showToast(`${res.studentName} boarding saved offline — will sync when connected.`);
        return;
      }
      updateCache(res.overview);
      showToast(`${res.entry?.studentName} marked ${res.entry?.status}.`);
    },
    onError: (err) => showToast(err.message || 'Unable to log boarding.'),
  });

  const createAlertMutation = useMutation({
    mutationFn: async (payload) => {
      const queue = async () => {
        await queueOfflineMutation({
          method: 'POST',
          path: '/api/transport/alerts',
          body: payload,
          label: `Transport alert: ${String(payload.message || '').slice(0, 32)}`,
          category: 'Transport',
        });
        const prev = queryClient.getQueryData(queryKey);
        if (prev) {
          const alert = {
            id: `offline-alt-${Date.now()}`,
            ...payload,
            resolved: false,
            createdAt: new Date().toISOString(),
            offlinePending: true,
          };
          updateCache({
            ...prev,
            alerts: [alert, ...(prev.alerts || [])],
          });
        }
        return { __queuedOffline: true };
      };
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return queue();
      try {
        return await apiRequest('/api/transport/alerts', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      } catch (err) {
        if (isNetworkOfflineError(err)) return queue();
        throw err;
      }
    },
    onSuccess: (res) => {
      setAlertMessage('');
      if (res?.__queuedOffline) {
        showToast('Transport alert saved offline — will send when connected.');
        return;
      }
      updateCache(res.overview);
      showToast('Transport alert sent.');
    },
    onError: (err) => showToast(err.message || 'Unable to send alert.'),
  });

  const resolveAlertMutation = useMutation({
    mutationFn: async (alertId) => {
      const queue = async () => {
        await queueOfflineMutation({
          method: 'PATCH',
          path: `/api/transport/alerts/${encodeURIComponent(alertId)}/resolve`,
          label: `Resolve alert (${alertId})`,
          category: 'Transport',
          dedupeKey: `transport:alert:resolve:${alertId}`,
        });
        const prev = queryClient.getQueryData(queryKey);
        if (prev?.alerts) {
          updateCache({
            ...prev,
            alerts: prev.alerts.map((a) =>
              a.id === alertId ? { ...a, resolved: true, offlinePending: true } : a
            ),
          });
        }
        return { __queuedOffline: true };
      };
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return queue();
      try {
        return await apiRequest(`/api/transport/alerts/${encodeURIComponent(alertId)}/resolve`, {
          method: 'PATCH',
        });
      } catch (err) {
        if (isNetworkOfflineError(err)) return queue();
        throw err;
      }
    },
    onSuccess: (res) => {
      if (res?.__queuedOffline) {
        showToast('Alert resolution saved offline — will sync when connected.');
        return;
      }
      updateCache(res.overview);
      showToast('Alert resolved.');
    },
    onError: (err) => showToast(err.message || 'Unable to resolve alert.'),
  });

  const handleUseDeviceGps = () => {
    if (!selectedBus) return;
    if (!navigator.geolocation) {
      showToast('Device GPS is not supported in this browser.');
      return;
    }
    setGpsBusy(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const speedKmh =
          Number.isFinite(pos.coords.speed) && pos.coords.speed > 0
            ? Math.round(pos.coords.speed * 3.6)
            : 20;
        pingBusMutation.mutate(
          {
            busId: selectedBus.id,
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            speedKmh,
            heading: Number.isFinite(pos.coords.heading) ? pos.coords.heading : 0,
            source: 'device_gps',
            status: 'on_route',
          },
          { onSettled: () => setGpsBusy(false) }
        );
      },
      () => {
        setGpsBusy(false);
        showToast('Location permission denied or unavailable.');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  if (!moduleActive) {
    return (
      <main className="flex-1 max-w-[960px] w-full mx-auto px-gutter-md md:px-gutter-xl py-gutter-xl">
        <section className="rounded-xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container p-gutter-xl text-center flex flex-col items-center gap-gutter-sm">
          <span className="material-symbols-outlined text-[40px] text-light-on-surface-variant" aria-hidden="true">
            directions_bus
          </span>
          <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            Fleet &amp; Transport GPS is disabled
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant max-w-[460px]">
            Ask your school administrator or Cutting Edge Enterprise to enable the Fleet &amp; Transport GPS module.
          </p>
        </section>
      </main>
    );
  }

  return (
    <main className="flex-1 max-w-[1240px] w-full mx-auto px-gutter-md md:px-gutter-xl py-gutter-lg flex flex-col gap-gutter-lg">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-gutter-md">
        <div>
          <span className="font-mono text-mono-sm text-light-on-surface-variant">
            {isFamily ? 'ASSIGNED BUS TRACKING' : 'FLEET OPERATIONS'} · {activeSchool?.shortName?.toUpperCase()}
          </span>
          <h1 className="font-display text-display-lg-mobile md:text-display-lg text-light-on-surface dark:text-dark-on-surface">
            Fleet &amp; Transport GPS
          </h1>
        </div>
        <div className="flex items-center gap-gutter-sm flex-wrap">
          <button
            type="button"
            onClick={() => overviewQuery.refetch()}
            disabled={overviewQuery.isFetching}
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-light-surface-container dark:bg-dark-surface-container-high font-body text-label-md cursor-pointer"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              sync
            </span>
            <span>{overviewQuery.isFetching ? 'Syncing…' : 'Refresh'}</span>
          </button>
          {isManager && (
            <button
              type="button"
              onClick={() => {
                setEditingBus(null);
                setBusModalOpen(true);
              }}
              className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-light-primary text-light-on-primary font-body text-label-md cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                add
              </span>
              <span>Add bus</span>
            </button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md">
        <article className="rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container p-gutter-md">
          <span className="font-body text-body-sm text-light-on-surface-variant">
            {isFamily ? 'Assigned buses' : 'Active on route'}
          </span>
          <p className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface tabular-nums">
            {isFamily ? buses.length : `${activeBusCount} / ${buses.length}`}
          </p>
        </article>
        <article className="rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container p-gutter-md">
          <span className="font-body text-body-sm text-light-on-surface-variant">Delayed</span>
          <p className="font-headline text-headline-lg text-light-secondary tabular-nums">
            {delayedBusCount}
          </p>
        </article>
        <article className="rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container p-gutter-md">
          <span className="font-body text-body-sm text-light-on-surface-variant">Boarded today</span>
          <p className="font-headline text-headline-lg text-light-primary dark:text-dark-primary tabular-nums">
            {boardedTodayCount}
          </p>
        </article>
        <article className="rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container p-gutter-md">
          <span className="font-body text-body-sm text-light-on-surface-variant">Open alerts</span>
          <p className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface tabular-nums">
            {openAlertsCount}
          </p>
        </article>
      </section>

      {overviewQuery.isLoading ? (
        <div className="py-12 text-center font-body text-body-md text-light-on-surface-variant">
          Loading fleet routes and GPS telemetry…
        </div>
      ) : buses.length === 0 ? (
        <div className="rounded-xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container p-gutter-xl text-center">
          <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
            {isFamily ? 'No bus route assigned' : 'No buses configured yet'}
          </h2>
          <p className="font-body text-body-sm text-light-on-surface-variant mt-1">
            {isFamily
              ? 'Your linked student is currently marked for Parent Pickup or Day-care.'
              : 'Click "Add bus" to configure your first route and stops.'}
          </p>
        </div>
      ) : (
        <>
          {/* Live Map + Bus Selector Split */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
            <div className="lg:col-span-8 flex flex-col gap-gutter-sm">
              <TransportMap
                buses={buses}
                selectedBusId={selectedBus?.id || ''}
                onSelectBus={setSelectedBusId}
                schoolCenter={schoolCenter}
                schoolName={activeSchool?.name || 'School Campus'}
                primaryColor={activeSchool?.branding?.primaryColor || '#143C33'}
              />

              {selectedBus && (
                <div className="rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container p-gutter-md flex flex-wrap items-center justify-between gap-gutter-sm">
                  <div className="min-w-0">
                    <div className="flex items-center gap-gutter-xs flex-wrap">
                      <span className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                        {selectedBus.busCode} · {selectedBus.routeName}
                      </span>
                      <span
                        className={`px-gutter-sm py-0.5 rounded-full font-mono text-[11px] ${
                          BUS_STATUS_STYLES[selectedBus.status] || BUS_STATUS_STYLES.parked
                        }`}
                      >
                        {busStatusText(selectedBus)}
                      </span>
                    </div>
                    <p className="font-mono text-mono-sm text-light-on-surface-variant mt-0.5">
                      Next: {selectedBus.nextStop} · ETA {selectedBus.etaMinutes || 0} min · {selectedBus.speedKmh || 0} km/h · Ping {formatTime(selectedBus.lastUpdatedIso)}
                    </p>
                  </div>
                  {canOperate && (
                    <div className="flex items-center gap-gutter-xs flex-wrap">
                      <button
                        type="button"
                        disabled={advanceBusMutation.isPending}
                        onClick={() => advanceBusMutation.mutate(selectedBus.id)}
                        className="px-gutter-md py-1 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high font-body text-label-md cursor-pointer disabled:opacity-60"
                      >
                        {advanceBusMutation.isPending ? 'Moving…' : 'Next stop'}
                      </button>
                      <button
                        type="button"
                        disabled={gpsBusy || pingBusMutation.isPending}
                        onClick={handleUseDeviceGps}
                        className="inline-flex items-center gap-1 px-gutter-md py-1 rounded-full bg-light-primary text-light-on-primary font-body text-label-md cursor-pointer disabled:opacity-60"
                      >
                        <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                          my_location
                        </span>
                        <span>{gpsBusy ? 'Locating…' : 'Send my GPS'}</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Right Fleet List */}
            <aside className="lg:col-span-4 flex flex-col gap-gutter-sm">
              {buses.map((bus) => {
                const active = bus.id === selectedBus?.id;
                return (
                  <button
                    key={bus.id}
                    type="button"
                    onClick={() => setSelectedBusId(bus.id)}
                    className={`w-full text-left rounded-lg border p-gutter-md flex flex-col gap-1 transition-colors cursor-pointer ${
                      active
                        ? 'border-light-primary bg-light-surface-container-low dark:bg-dark-surface-container-high'
                        : 'border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-gutter-xs">
                      <span className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                        {bus.busCode}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full font-mono text-[10px] ${
                          BUS_STATUS_STYLES[bus.status] || BUS_STATUS_STYLES.parked
                        }`}
                      >
                        {busStatusText(bus)}
                      </span>
                    </div>
                    <p className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface truncate">
                      {bus.routeName}
                    </p>
                    <p className="font-body text-body-sm text-light-on-surface-variant truncate">
                      {bus.driverName}{bus.driverPhone ? ` · ${bus.driverPhone}` : ''}
                    </p>
                    <div className="flex items-center justify-between font-mono text-mono-sm text-light-on-surface-variant pt-1">
                      <span>ETA {bus.etaMinutes || 0}m</span>
                      <span>{bus.regNo}</span>
                    </div>
                  </button>
                );
              })}
            </aside>
          </div>

          {/* Detail Tabs */}
          <section className="rounded-xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container p-gutter-lg flex flex-col gap-gutter-md">
            <div className="flex items-center gap-gutter-xs flex-wrap border-b border-light-outline-variant dark:border-dark-outline-variant pb-gutter-sm">
              {[
                { id: 'routes', label: 'Stops & Schedule' },
                { id: 'boarding', label: `Boarding Log (${boardingLogs.length})` },
                { id: 'alerts', label: `Alerts (${openAlertsCount})` },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-gutter-md py-gutter-xs rounded-full font-body text-label-md cursor-pointer ${
                    activeTab === tab.id
                      ? 'bg-light-primary text-light-on-primary'
                      : 'bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {activeTab === 'routes' && selectedBus && (
              <div className="flex flex-col gap-gutter-md">
                <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                  <div>
                    <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                      {selectedBus.busCode} · {selectedBus.routeName}
                    </h2>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      Driver: {selectedBus.driverName} · Attendant: {selectedBus.attendantName} · Capacity {selectedBus.capacity}
                    </p>
                  </div>
                  {isManager && (
                    <div className="flex items-center gap-gutter-xs">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingBus(selectedBus);
                          setBusModalOpen(true);
                        }}
                        className="px-gutter-md py-1 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high font-body text-label-md cursor-pointer"
                      >
                        Edit bus
                      </button>
                      {confirmDeleteBusId === selectedBus.id ? (
                        <>
                          <button
                            type="button"
                            onClick={() => deleteBusMutation.mutate(selectedBus.id)}
                            className="px-gutter-md py-1 rounded-full bg-light-error text-white font-body text-label-md cursor-pointer"
                          >
                            Confirm delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteBusId('')}
                            className="px-gutter-sm py-1 rounded-full bg-light-surface-container font-body text-label-md cursor-pointer"
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteBusId(selectedBus.id)}
                          className="px-gutter-md py-1 rounded-full bg-light-error-container text-light-on-error-container font-body text-label-md cursor-pointer"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-gutter-sm">
                  {(selectedBus.stops || []).map((stop, idx) => {
                    const reached = idx < Number(selectedBus.activeStopIndex || 0);
                    const current = idx === Number(selectedBus.activeStopIndex || 0);
                    return (
                      <div
                        key={stop.id}
                        className={`rounded-lg border p-gutter-sm flex flex-col gap-1 ${
                          current
                            ? 'border-light-primary bg-light-surface-container-low dark:bg-dark-surface-container-high'
                            : 'border-light-outline-variant dark:border-dark-outline-variant'
                        }`}
                      >
                        <div className="flex items-center justify-between font-mono text-[11px] text-light-on-surface-variant">
                          <span>Stop {idx + 1}</span>
                          <span>{current ? 'Current' : reached ? 'Passed' : 'Upcoming'}</span>
                        </div>
                        <p className="font-body text-label-md text-light-on-surface dark:text-dark-on-surface">
                          {stop.name}
                        </p>
                        <span className="font-mono text-mono-sm text-light-on-surface-variant">
                          {stop.scheduledTime}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {activeTab === 'boarding' && (
              <div className="flex flex-col gap-gutter-md">
                {canOperate && selectedBus && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const student = (students || []).find((s) => s.id === boardingStudentId);
                      if (!student) return;
                      logBoardingMutation.mutate({
                        busId: selectedBus.id,
                        studentId: student.id,
                        studentName: student.name,
                        stopName: boardingStop || selectedBus.nextStop,
                        status: boardingStatus,
                      });
                    }}
                    className="grid grid-cols-1 sm:grid-cols-4 gap-gutter-sm items-end"
                  >
                    <label className="flex flex-col gap-1">
                      <span className="font-body text-body-sm text-light-on-surface-variant">Student</span>
                      <select
                        required
                        value={boardingStudentId}
                        onChange={(e) => setBoardingStudentId(e.target.value)}
                        className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low px-gutter-sm py-gutter-xs font-body text-body-sm"
                      >
                        <option value="">Select student…</option>
                        {(students || []).map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name} ({s.grade})
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="font-body text-body-sm text-light-on-surface-variant">Stop</span>
                      <input
                        type="text"
                        value={boardingStop}
                        onChange={(e) => setBoardingStop(e.target.value)}
                        placeholder={selectedBus.nextStop}
                        className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low px-gutter-sm py-gutter-xs font-body text-body-sm"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="font-body text-body-sm text-light-on-surface-variant">Status</span>
                      <select
                        value={boardingStatus}
                        onChange={(e) => setBoardingStatus(e.target.value)}
                        className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low px-gutter-sm py-gutter-xs font-body text-body-sm"
                      >
                        <option value="boarded">Boarded</option>
                        <option value="dropped">Dropped off</option>
                        <option value="absent">Missed / Absent</option>
                      </select>
                    </label>
                    <button
                      type="submit"
                      disabled={logBoardingMutation.isPending}
                      className="px-gutter-md py-gutter-xs rounded-full bg-light-primary text-light-on-primary font-body text-label-md cursor-pointer"
                    >
                      Log entry
                    </button>
                  </form>
                )}

                {boardingLogs.length === 0 ? (
                  <p className="font-body text-body-sm text-light-on-surface-variant py-4">
                    No boarding events recorded yet.
                  </p>
                ) : (
                  <div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                    {boardingLogs.map((log) => (
                      <div key={log.id} className="py-gutter-sm flex flex-wrap items-center justify-between gap-gutter-sm">
                        <div>
                          <p className="font-body text-label-md text-light-on-surface dark:text-dark-on-surface">
                            {log.studentName} · {log.busRoute}
                          </p>
                          <p className="font-mono text-mono-sm text-light-on-surface-variant">
                            {log.stopName} · Logged by {log.loggedBy}
                          </p>
                        </div>
                        <div className="flex items-center gap-gutter-sm">
                          <span className="px-gutter-sm py-0.5 rounded-full bg-light-surface-container font-mono text-[11px] capitalize">
                            {log.status}
                          </span>
                          <span className="font-mono text-mono-sm text-light-on-surface-variant">
                            {formatTime(log.timestampIso)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'alerts' && (
              <div className="flex flex-col gap-gutter-md">
                {canOperate && selectedBus && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!alertMessage.trim()) return;
                      createAlertMutation.mutate({
                        busId: selectedBus.id,
                        severity: alertSeverity,
                        delayMinutes: alertSeverity === 'info' ? 0 : Number(alertDelay) || 0,
                        message: alertMessage.trim(),
                      });
                    }}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-gutter-sm items-end"
                  >
                    <label className="sm:col-span-6 flex flex-col gap-1">
                      <span className="font-body text-body-sm text-light-on-surface-variant">
                        Alert for {selectedBus.busCode}
                      </span>
                      <input
                        type="text"
                        required
                        value={alertMessage}
                        onChange={(e) => setAlertMessage(e.target.value)}
                        placeholder="e.g. Snow clearing delay near Dalgate"
                        className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low px-gutter-sm py-gutter-xs font-body text-body-sm"
                      />
                    </label>
                    <label className="sm:col-span-2 flex flex-col gap-1">
                      <span className="font-body text-body-sm text-light-on-surface-variant">Severity</span>
                      <select
                        value={alertSeverity}
                        onChange={(e) => setAlertSeverity(e.target.value)}
                        className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low px-gutter-sm py-gutter-xs font-body text-body-sm"
                      >
                        <option value="warning">Delay</option>
                        <option value="critical">Urgent</option>
                        <option value="info">Info</option>
                      </select>
                    </label>
                    <label className="sm:col-span-2 flex flex-col gap-1">
                      <span className="font-body text-body-sm text-light-on-surface-variant">Delay (min)</span>
                      <input
                        type="number"
                        min="0"
                        max="180"
                        value={alertDelay}
                        onChange={(e) => setAlertDelay(e.target.value)}
                        className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low px-gutter-sm py-gutter-xs font-mono text-body-sm"
                      />
                    </label>
                    <button
                      type="submit"
                      disabled={createAlertMutation.isPending}
                      className="sm:col-span-2 px-gutter-md py-gutter-xs rounded-full bg-light-secondary text-light-on-secondary font-body text-label-md cursor-pointer"
                    >
                      Send alert
                    </button>
                  </form>
                )}

                {alerts.length === 0 ? (
                  <p className="font-body text-body-sm text-light-on-surface-variant py-4">
                    No active or past transport alerts.
                  </p>
                ) : (
                  <div className="flex flex-col gap-gutter-xs">
                    {alerts.map((alert) => (
                      <div
                        key={alert.id}
                        className={`rounded-lg border p-gutter-sm flex flex-wrap items-center justify-between gap-gutter-sm ${
                          alert.resolved
                            ? 'border-light-outline-variant opacity-65'
                            : alert.severity === 'critical'
                              ? 'border-light-error bg-light-error-container/40'
                              : 'border-light-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-high'
                        }`}
                      >
                        <div>
                          <p className="font-body text-label-md text-light-on-surface dark:text-dark-on-surface">
                            {alert.busCode} · {alert.message}
                          </p>
                          <p className="font-mono text-mono-sm text-light-on-surface-variant">
                            {alert.routeName} · {formatTime(alert.createdAtIso)} · {alert.createdBy}
                          </p>
                        </div>
                        {alert.resolved ? (
                          <span className="font-mono text-[11px] text-light-on-surface-variant">
                            Resolved
                          </span>
                        ) : isManager ? (
                          <button
                            type="button"
                            onClick={() => resolveAlertMutation.mutate(alert.id)}
                            className="px-gutter-sm py-0.5 rounded-full bg-light-primary text-light-on-primary font-body text-label-md cursor-pointer"
                          >
                            Resolve
                          </button>
                        ) : null}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>
        </>
      )}

      <BusFormModal
        open={busModalOpen}
        initialBus={editingBus}
        schoolCenter={schoolCenter}
        onClose={() => {
          setBusModalOpen(false);
          setEditingBus(null);
        }}
        onSave={(payload) => saveBusMutation.mutate(payload)}
        saving={saveBusMutation.isPending}
      />
    </main>
  );
}

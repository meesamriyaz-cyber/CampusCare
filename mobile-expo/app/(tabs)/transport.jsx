import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Linking,
  Modal,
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
import { Redirect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Circle, Line, Polyline, Text as SvgText } from 'react-native-svg';
import { useMobileCampus } from '../../src/context/MobileCampusContext';
import {
  ActionButton,
  Badge,
  Card,
  ConfirmModal,
  EmptyState,
  HeroCard,
} from '../../src/components/UI';

const ALLOWED_ROLES = new Set(['school_admin', 'admin', 'faculty', 'finance', 'parent']);
const BUS_STATUS_OPTIONS = [
  { key: 'on_route', label: 'On route' },
  { key: 'delayed', label: 'Delayed' },
  { key: 'parked', label: 'Parked' },
  { key: 'completed', label: 'Arrived' },
];
const SEVERITY_OPTIONS = ['info', 'warning', 'critical'];

function busStatusTone(status) {
  if (status === 'delayed') return 'error';
  if (status === 'completed' || status === 'on_route') return 'success';
  return 'neutral';
}

function busStatusLabel(status, delayMinutes) {
  if (status === 'delayed') {
    return delayMinutes > 0 ? `Delayed +${delayMinutes}m` : 'Delayed';
  }
  if (status === 'completed') return 'Arrived';
  if (status === 'parked') return 'Parked';
  return 'On route';
}

function formatPingTime(iso) {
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

function RouteCorridorSvg({ bus, schoolCenter, colors }) {
  const width = 320;
  const height = 168;
  const padX = 28;
  const padY = 26;

  const stops = useMemo(
    () =>
      (Array.isArray(bus?.stops) ? bus.stops : []).filter(
        (s) => Number.isFinite(Number(s.lat)) && Number.isFinite(Number(s.lng))
      ),
    [bus?.stops]
  );

  const projected = useMemo(() => {
    const points = [...stops.map((s) => ({ lat: Number(s.lat), lng: Number(s.lng) }))];
    if (
      Number.isFinite(Number(bus?.currentLat)) &&
      Number.isFinite(Number(bus?.currentLng))
    ) {
      points.push({ lat: Number(bus.currentLat), lng: Number(bus.currentLng) });
    }
    if (
      Number.isFinite(Number(schoolCenter?.lat)) &&
      Number.isFinite(Number(schoolCenter?.lng))
    ) {
      points.push({ lat: Number(schoolCenter.lat), lng: Number(schoolCenter.lng) });
    }

    if (points.length === 0) {
      return { stopPts: [], busPt: { x: width / 2, y: height / 2 }, hubPt: null };
    }

    let minLat = Math.min(...points.map((p) => p.lat));
    let maxLat = Math.max(...points.map((p) => p.lat));
    let minLng = Math.min(...points.map((p) => p.lng));
    let maxLng = Math.max(...points.map((p) => p.lng));

    const latSpan = Math.max(maxLat - minLat, 0.01);
    const lngSpan = Math.max(maxLng - minLng, 0.01);

    const toXY = (lat, lng) => ({
      x: padX + ((lng - minLng) / lngSpan) * (width - padX * 2),
      y: height - padY - ((lat - minLat) / latSpan) * (height - padY * 2),
    });

    const stopPts = stops.map((s, idx) => ({
      ...s,
      idx,
      ...toXY(Number(s.lat), Number(s.lng)),
    }));
    const busPt =
      Number.isFinite(Number(bus?.currentLat)) && Number.isFinite(Number(bus?.currentLng))
        ? toXY(Number(bus.currentLat), Number(bus.currentLng))
        : stopPts[0] || { x: width / 2, y: height / 2 };
    const hubPt =
      Number.isFinite(Number(schoolCenter?.lat)) && Number.isFinite(Number(schoolCenter?.lng))
        ? toXY(Number(schoolCenter.lat), Number(schoolCenter.lng))
        : null;

    return { stopPts, busPt, hubPt };
  }, [bus?.currentLat, bus?.currentLng, schoolCenter?.lat, schoolCenter?.lng, stops]);

  const polyStr = projected.stopPts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const activeColor = bus?.status === 'delayed' ? colors.secondary : colors.primary;

  return (
    <View
      style={[
        styles.mapBox,
        { backgroundColor: colors.cardLow, borderColor: colors.border },
      ]}
    >
      <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
        {/* Subtle coordinate grid */}
        <Line x1={0} y1={height / 3} x2={width} y2={height / 3} stroke={colors.border} strokeWidth={0.7} strokeDasharray="4,4" />
        <Line x1={0} y1={(height * 2) / 3} x2={width} y2={(height * 2) / 3} stroke={colors.border} strokeWidth={0.7} strokeDasharray="4,4" />
        <Line x1={width / 3} y1={0} x2={width / 3} y2={height} stroke={colors.border} strokeWidth={0.7} strokeDasharray="4,4" />
        <Line x1={(width * 2) / 3} y1={0} x2={(width * 2) / 3} y2={height} stroke={colors.border} strokeWidth={0.7} strokeDasharray="4,4" />

        {projected.stopPts.length >= 2 ? (
          <Polyline
            points={polyStr}
            fill="none"
            stroke={activeColor}
            strokeWidth={3.5}
            strokeOpacity={0.72}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : null}

        {projected.stopPts.map((pt) => {
          const reached = pt.idx <= Number(bus?.activeStopIndex || 0);
          return (
            <React.Fragment key={pt.id}>
              <Circle
                cx={pt.x}
                cy={pt.y}
                r={5.5}
                fill={reached ? activeColor : colors.card}
                stroke={activeColor}
                strokeWidth={2}
              />
              <SvgText
                x={pt.x}
                y={pt.y - 10}
                fill={colors.textMuted}
                fontSize="8.5"
                fontWeight="600"
                textAnchor="middle"
              >
                {pt.idx + 1}
              </SvgText>
            </React.Fragment>
          );
        })}

        {projected.hubPt ? (
          <Circle
            cx={projected.hubPt.x}
            cy={projected.hubPt.y}
            r={7}
            fill={colors.success}
            stroke="#FFFFFF"
            strokeWidth={2}
          />
        ) : null}

        {/* Live Bus Marker */}
        <Circle
          cx={projected.busPt.x}
          cy={projected.busPt.y}
          r={13}
          fill={activeColor}
          fillOpacity={0.22}
        />
        <Circle
          cx={projected.busPt.x}
          cy={projected.busPt.y}
          r={7.5}
          fill={activeColor}
          stroke="#FFFFFF"
          strokeWidth={2.5}
        />
      </Svg>

      <View style={styles.mapLegendRow}>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: activeColor }]} />
          <Text style={[styles.legendText, { color: colors.textMuted }]}>
            {bus?.busCode || 'Bus'} live pin
          </Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: colors.success }]} />
          <Text style={[styles.legendText, { color: colors.textMuted }]}>Campus hub</Text>
        </View>
        <Text style={[styles.legendCoord, { color: colors.textMuted }]}>
          {Number(bus?.currentLat || schoolCenter?.lat || 0).toFixed(4)},{' '}
          {Number(bus?.currentLng || schoolCenter?.lng || 0).toFixed(4)}
        </Text>
      </View>
    </View>
  );
}

export default function TransportScreen() {
  const {
    role,
    colors,
    busy,
    wsConnected,
    showToast,
    transportEnabled,
    transportData,
    transportLoading,
    students,
    refreshTransport,
    createTransportBus,
    updateTransportBus,
    deleteTransportBus,
    advanceTransportBus,
    pingTransportBus,
    recordTransportBoarding,
    createTransportAlert,
    resolveTransportAlert,
  } = useMobileCampus();

  const canAccess = ALLOWED_ROLES.has(role) && transportEnabled;
  const canManageRoutes = role === 'school_admin' || role === 'admin';
  const canOperate = role === 'school_admin' || role === 'admin' || role === 'faculty';

  const [selectedBusId, setSelectedBusId] = useState('');
  const [subTab, setSubTab] = useState('stops'); // stops | boarding | alerts

  // Bus add/edit modal
  const [busModalOpen, setBusModalOpen] = useState(false);
  const [editingBus, setEditingBus] = useState(null);
  const [busCode, setBusCode] = useState('');
  const [routeName, setRouteName] = useState('');
  const [regNo, setRegNo] = useState('');
  const [driverName, setDriverName] = useState('');
  const [driverPhone, setDriverPhone] = useState('');
  const [capacity, setCapacity] = useState('36');
  const [busStatus, setBusStatus] = useState('on_route');

  // GPS ping modal
  const [pingModalOpen, setPingModalOpen] = useState(false);
  const [pingLat, setPingLat] = useState('');
  const [pingLng, setPingLng] = useState('');
  const [pingSpeed, setPingSpeed] = useState('28');

  // Boarding form
  const [boardStudentId, setBoardStudentId] = useState('');
  const [boardStudentName, setBoardStudentName] = useState('');
  const [boardStopName, setBoardStopName] = useState('');
  const [boardStatus, setBoardStatus] = useState('boarded');

  // Alert form
  const [alertMessage, setAlertMessage] = useState('');
  const [alertSeverity, setAlertSeverity] = useState('warning');
  const [alertDelay, setAlertDelay] = useState('10');

  // Delete confirmation
  const [deleteTarget, setDeleteTarget] = useState(null);

  useEffect(() => {
    if (canAccess) {
      refreshTransport();
    }
  }, [canAccess, refreshTransport]);

  const buses = useMemo(
    () => (Array.isArray(transportData?.buses) ? transportData.buses : []),
    [transportData?.buses]
  );
  const boardingLogs = useMemo(
    () => (Array.isArray(transportData?.boardingLogs) ? transportData.boardingLogs : []),
    [transportData?.boardingLogs]
  );
  const alerts = useMemo(
    () => (Array.isArray(transportData?.alerts) ? transportData.alerts : []),
    [transportData?.alerts]
  );
  const schoolCenter = transportData?.schoolCenter || { lat: 34.0695, lng: 74.8206 };

  const selectedBus = useMemo(
    () => buses.find((b) => b.id === selectedBusId) || buses[0] || null,
    [buses, selectedBusId]
  );

  const metrics = useMemo(() => {
    const onRoute = buses.filter((b) => b.status === 'on_route').length;
    const delayed = buses.filter((b) => b.status === 'delayed').length;
    const openAlerts = alerts.filter((a) => !a.resolved).length;
    return { total: buses.length, onRoute, delayed, openAlerts };
  }, [alerts, buses]);

  if (!canAccess) {
    return <Redirect href="/(tabs)" />;
  }

  const openAddBus = () => {
    setEditingBus(null);
    setBusCode('');
    setRouteName('');
    setRegNo('');
    setDriverName('');
    setDriverPhone('');
    setCapacity('36');
    setBusStatus('on_route');
    setBusModalOpen(true);
  };

  const openEditBus = (bus) => {
    setEditingBus(bus);
    setBusCode(bus.busCode || '');
    setRouteName(bus.routeName || '');
    setRegNo(bus.regNo || '');
    setDriverName(bus.driverName || '');
    setDriverPhone(bus.driverPhone || '');
    setCapacity(String(bus.capacity || 36));
    setBusStatus(bus.status || 'on_route');
    setBusModalOpen(true);
  };

  const handleSaveBus = async () => {
    if (!busCode.trim() || !routeName.trim() || !driverName.trim()) {
      showToast('Bus code, route name, and driver name are required.');
      return;
    }
    const payload = {
      busCode: busCode.trim(),
      routeName: routeName.trim(),
      regNo: regNo.trim(),
      driverName: driverName.trim(),
      driverPhone: driverPhone.trim(),
      capacity: Number(capacity) || 36,
      status: busStatus,
    };
    try {
      if (editingBus?.id) {
        await updateTransportBus(editingBus.id, payload);
      } else {
        const res = await createTransportBus(payload);
        if (res?.bus?.id) setSelectedBusId(res.bus.id);
      }
      setBusModalOpen(false);
    } catch {
      // toast handled in context
    }
  };

  const openPingModal = () => {
    if (!selectedBus) return;
    setPingLat(String(selectedBus.currentLat ?? schoolCenter.lat));
    setPingLng(String(selectedBus.currentLng ?? schoolCenter.lng));
    setPingSpeed(String(selectedBus.speedKmh ?? 28));
    setPingModalOpen(true);
  };

  const handleSendPing = async () => {
    if (!selectedBus) return;
    const lat = Number(pingLat);
    const lng = Number(pingLng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      showToast('Enter valid latitude and longitude values.');
      return;
    }
    try {
      await pingTransportBus(selectedBus.id, {
        lat,
        lng,
        speedKmh: Number(pingSpeed) || 0,
        source: 'mobile_gps',
      });
      setPingModalOpen(false);
    } catch {
      // handled in context
    }
  };

  const handleOpenGoogleMaps = async () => {
    if (!selectedBus) return;
    const lat = Number(selectedBus.currentLat ?? schoolCenter.lat);
    const lng = Number(selectedBus.currentLng ?? schoolCenter.lng);
    const url = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${lat},${lng}`)}`;
    try {
      await Linking.openURL(url);
    } catch {
      showToast('Unable to open Google Maps on this device.');
    }
  };

  const handleLogBoarding = async () => {
    if (!selectedBus) return;
    const picked = students.find((s) => s.id === boardStudentId);
    const name = picked ? picked.name : boardStudentName.trim();
    if (!name) {
      showToast('Select or enter a student name.');
      return;
    }
    try {
      await recordTransportBoarding({
        busId: selectedBus.id,
        studentId: picked?.id || '',
        studentName: name,
        stopName: boardStopName.trim() || selectedBus.nextStop || 'Route Stop',
        status: boardStatus,
      });
      setBoardStudentId('');
      setBoardStudentName('');
      setBoardStopName('');
    } catch {
      // handled in context
    }
  };

  const handlePostAlert = async () => {
    if (!selectedBus || !alertMessage.trim()) {
      showToast('Enter a route alert message.');
      return;
    }
    try {
      await createTransportAlert({
        busId: selectedBus.id,
        severity: alertSeverity,
        message: alertMessage.trim(),
        delayMinutes: Number(alertDelay) || 0,
      });
      setAlertMessage('');
    } catch {
      // handled in context
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top']}>
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.headerTitle, { color: colors.text }]}>Fleet &amp; Transport GPS</Text>
          <Text style={[styles.headerSub, { color: colors.textMuted }]}>
            {role === 'parent'
              ? 'Live location & ETA for your assigned bus'
              : 'Live routes, boarding logs & delay alerts'}
          </Text>
        </View>
        <Badge
          label={wsConnected ? 'Live' : 'Sync'}
          tone={wsConnected ? 'success' : 'neutral'}
          colors={colors}
        />
        {canManageRoutes ? (
          <Pressable
            onPress={openAddBus}
            style={[styles.iconBtn, { backgroundColor: colors.primary }]}
            accessibilityLabel="Add bus route"
          >
            <Ionicons name="add" size={22} color="#FFFFFF" />
          </Pressable>
        ) : null}
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 32 }}
        refreshControl={
          <RefreshControl
            refreshing={transportLoading}
            onRefresh={refreshTransport}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
      >
        {/* KPI Hero Card */}
        <HeroCard colors={colors}>
          <View style={styles.between}>
            <Text style={[styles.heroEyebrow, { color: colors.onPrimaryContainer }]}>
              {role === 'parent' ? 'ASSIGNED ROUTE STATUS' : 'ACTIVE FLEET OVERVIEW'}
            </Text>
            {metrics.delayed > 0 ? (
              <Badge label={`${metrics.delayed} delayed`} tone="warning" colors={colors} />
            ) : (
              <Badge label="On schedule" tone="success" colors={colors} />
            )}
          </View>
          <View style={styles.kpiRow}>
            <View style={[styles.kpiBox, { backgroundColor: colors.primaryContainer }]}>
              <Text style={styles.kpiVal}>{metrics.total}</Text>
              <Text style={[styles.kpiLbl, { color: colors.onPrimaryContainer }]}>Buses</Text>
            </View>
            <View style={[styles.kpiBox, { backgroundColor: colors.primaryContainer }]}>
              <Text style={styles.kpiVal}>{metrics.onRoute}</Text>
              <Text style={[styles.kpiLbl, { color: colors.onPrimaryContainer }]}>On route</Text>
            </View>
            <View style={[styles.kpiBox, { backgroundColor: colors.primaryContainer }]}>
              <Text style={styles.kpiVal}>{metrics.delayed}</Text>
              <Text style={[styles.kpiLbl, { color: colors.onPrimaryContainer }]}>Delayed</Text>
            </View>
            <View style={[styles.kpiBox, { backgroundColor: colors.primaryContainer }]}>
              <Text style={styles.kpiVal}>{metrics.openAlerts}</Text>
              <Text style={[styles.kpiLbl, { color: colors.onPrimaryContainer }]}>Alerts</Text>
            </View>
          </View>
        </HeroCard>

        {transportLoading && buses.length === 0 ? (
          <Card colors={colors}>
            <ActivityIndicator size="small" color={colors.primary} />
            <Text style={[styles.metaText, { color: colors.textMuted, textAlign: 'center' }]}>
              Loading live fleet telemetry…
            </Text>
          </Card>
        ) : buses.length === 0 ? (
          <Card colors={colors}>
            <EmptyState
              icon="bus-outline"
              title={
                role === 'parent'
                  ? 'No bus route assigned yet'
                  : 'No buses configured'
              }
              subtitle={
                role === 'parent'
                  ? 'Your ward appears to use self commute or awaits route assignment.'
                  : 'Tap the + button above to add your first school bus route.'
              }
              colors={colors}
            />
            {canManageRoutes ? (
              <ActionButton
                label="Add bus route"
                icon="add-circle-outline"
                colors={colors}
                onPress={openAddBus}
              />
            ) : null}
          </Card>
        ) : (
          <>
            {/* Route selector chips */}
            {buses.length > 1 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 8 }}
              >
                {buses.map((bus) => {
                  const active = bus.id === selectedBus?.id;
                  return (
                    <Pressable
                      key={bus.id}
                      onPress={() => setSelectedBusId(bus.id)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? colors.primary : colors.card,
                          borderColor: active ? colors.primary : colors.border,
                        },
                      ]}
                    >
                      <Text style={[styles.chipText, { color: active ? '#FFFFFF' : colors.text }]}>
                        {bus.busCode} · {bus.routeName}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            ) : null}

            {/* Selected bus live tracker */}
            {selectedBus ? (
              <Card colors={colors}>
                <View style={styles.between}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={[styles.busTitle, { color: colors.text }]}>
                      {selectedBus.busCode} · {selectedBus.routeName}
                    </Text>
                    <Text style={[styles.metaText, { color: colors.textMuted }]}>
                      {selectedBus.regNo} · {selectedBus.driverName}
                      {selectedBus.driverPhone ? ` (${selectedBus.driverPhone})` : ''}
                    </Text>
                  </View>
                  <Badge
                    label={busStatusLabel(selectedBus.status, selectedBus.delayMinutes)}
                    tone={busStatusTone(selectedBus.status)}
                    colors={colors}
                  />
                </View>

                <RouteCorridorSvg
                  bus={selectedBus}
                  schoolCenter={schoolCenter}
                  colors={colors}
                />

                <View style={styles.infoRow}>
                  <View style={[styles.infoTile, { backgroundColor: colors.cardLow, borderColor: colors.border }]}>
                    <Text style={[styles.infoLbl, { color: colors.textMuted }]}>Next stop</Text>
                    <Text style={[styles.infoVal, { color: colors.text }]} numberOfLines={1}>
                      {selectedBus.nextStop || 'Campus'}
                    </Text>
                  </View>
                  <View style={[styles.infoTile, { backgroundColor: colors.cardLow, borderColor: colors.border }]}>
                    <Text style={[styles.infoLbl, { color: colors.textMuted }]}>ETA / Speed</Text>
                    <Text style={[styles.infoVal, { color: colors.text }]}>
                      {selectedBus.etaMinutes || 0}m · {selectedBus.speedKmh || 0} km/h
                    </Text>
                  </View>
                </View>

                <Text style={[styles.tinyText, { color: colors.textMuted }]}>
                  Last ping: {formatPingTime(selectedBus.lastUpdatedIso)} · Source: {selectedBus.source || 'live'}
                </Text>

                <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                  <ActionButton
                    label="Open in Maps"
                    icon="navigate-outline"
                    variant="outline"
                    colors={colors}
                    style={{ flex: 1, minHeight: 42 }}
                    onPress={handleOpenGoogleMaps}
                  />
                  {canOperate ? (
                    <ActionButton
                      label="Next stop"
                      icon="play-forward-outline"
                      disabled={busy}
                      colors={colors}
                      style={{ flex: 1, minHeight: 42 }}
                      onPress={() => advanceTransportBus(selectedBus.id)}
                    />
                  ) : null}
                </View>

                {canOperate ? (
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <ActionButton
                      label="Send ping"
                      icon="locate-outline"
                      variant="outline"
                      disabled={busy}
                      colors={colors}
                      style={{ flex: 1, minHeight: 40 }}
                      onPress={openPingModal}
                    />
                    {canManageRoutes ? (
                      <>
                        <ActionButton
                          label="Edit"
                          icon="create-outline"
                          variant="outline"
                          disabled={busy}
                          colors={colors}
                          style={{ minHeight: 40, paddingHorizontal: 14 }}
                          onPress={() => openEditBus(selectedBus)}
                        />
                        <Pressable
                          onPress={() => setDeleteTarget(selectedBus)}
                          accessibilityLabel={`Delete ${selectedBus.busCode}`}
                          style={[
                            styles.deleteBtn,
                            { backgroundColor: colors.errorBg, borderColor: colors.border },
                          ]}
                        >
                          <Ionicons name="trash-outline" size={18} color={colors.errorText} />
                        </Pressable>
                      </>
                    ) : null}
                  </View>
                ) : null}
              </Card>
            ) : null}

            {/* Sub-tabs */}
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {[
                { key: 'stops', label: 'Stops' },
                { key: 'boarding', label: `Boarding (${boardingLogs.length})` },
                { key: 'alerts', label: `Alerts (${metrics.openAlerts})` },
              ].map((t) => {
                const active = subTab === t.key;
                return (
                  <Pressable
                    key={t.key}
                    onPress={() => setSubTab(t.key)}
                    style={[
                      styles.chip,
                      {
                        flex: 1,
                        alignItems: 'center',
                        backgroundColor: active ? colors.primary : colors.card,
                        borderColor: active ? colors.primary : colors.border,
                      },
                    ]}
                  >
                    <Text style={[styles.chipText, { color: active ? '#FFFFFF' : colors.text }]}>
                      {t.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Stops timeline */}
            {subTab === 'stops' && selectedBus ? (
              <Card colors={colors}>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>
                  Stops &amp; schedule ({(selectedBus.stops || []).length})
                </Text>
                {(selectedBus.stops || []).map((stop, idx) => {
                  const activeIdx = Number(selectedBus.activeStopIndex || 0);
                  const reached = idx < activeIdx;
                  const current = idx === activeIdx;
                  return (
                    <View
                      key={stop.id}
                      style={[
                        styles.stopRow,
                        idx > 0 && { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10 },
                      ]}
                    >
                      <View
                        style={[
                          styles.stopCircle,
                          {
                            backgroundColor: current
                              ? colors.primary
                              : reached
                                ? colors.success
                                : colors.cardLow,
                            borderColor: current
                              ? colors.primary
                              : reached
                                ? colors.success
                                : colors.border,
                          },
                        ]}
                      >
                        <Text
                          style={{
                            fontSize: 11,
                            fontWeight: '700',
                            color: current || reached ? '#FFFFFF' : colors.textMuted,
                          }}
                        >
                          {idx + 1}
                        </Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.itemTitle, { color: colors.text }]}>{stop.name}</Text>
                        <Text style={[styles.tinyText, { color: colors.textMuted }]}>
                          {Number(stop.lat).toFixed(4)}, {Number(stop.lng).toFixed(4)}
                        </Text>
                      </View>
                      <View style={{ alignItems: 'flex-end', gap: 2 }}>
                        <Text style={[styles.metaText, { color: colors.text, fontWeight: '600' }]}>
                          {stop.scheduledTime}
                        </Text>
                        {current ? (
                          <Badge label="Now" tone="success" colors={colors} />
                        ) : reached ? (
                          <Text style={[styles.tinyText, { color: colors.success }]}>Passed</Text>
                        ) : null}
                      </View>
                    </View>
                  );
                })}
              </Card>
            ) : null}

            {/* Boarding log */}
            {subTab === 'boarding' ? (
              <>
                {canOperate && selectedBus ? (
                  <Card colors={colors}>
                    <Text style={[styles.sectionTitle, { color: colors.text }]}>
                      Record boarding ({selectedBus.busCode})
                    </Text>
                    {students.length > 0 ? (
                      <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={{ gap: 6 }}
                      >
                        {students.slice(0, 12).map((st) => {
                          const active = boardStudentId === st.id;
                          return (
                            <Pressable
                              key={st.id}
                              onPress={() => {
                                setBoardStudentId(active ? '' : st.id);
                                setBoardStudentName(active ? '' : st.name);
                              }}
                              style={[
                                styles.miniChip,
                                {
                                  backgroundColor: active ? colors.primary : colors.cardLow,
                                  borderColor: active ? colors.primary : colors.border,
                                },
                              ]}
                            >
                              <Text style={{ fontSize: 12, fontWeight: '600', color: active ? '#FFFFFF' : colors.text }}>
                                {st.name}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </ScrollView>
                    ) : null}
                    <TextInput
                      value={boardStudentName}
                      onChangeText={(txt) => {
                        setBoardStudentName(txt);
                        if (boardStudentId) setBoardStudentId('');
                      }}
                      placeholder="Student name"
                      placeholderTextColor={colors.textMuted}
                      style={[
                        styles.input,
                        { backgroundColor: colors.cardLow, borderColor: colors.border, color: colors.text },
                      ]}
                    />
                    <TextInput
                      value={boardStopName}
                      onChangeText={setBoardStopName}
                      placeholder={`Stop (default: ${selectedBus.nextStop || 'Route Stop'})`}
                      placeholderTextColor={colors.textMuted}
                      style={[
                        styles.input,
                        { backgroundColor: colors.cardLow, borderColor: colors.border, color: colors.text },
                      ]}
                    />
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      {['boarded', 'dropped', 'absent'].map((st) => {
                        const active = boardStatus === st;
                        return (
                          <Pressable
                            key={st}
                            onPress={() => setBoardStatus(st)}
                            style={[
                              styles.miniChip,
                              {
                                flex: 1,
                                alignItems: 'center',
                                backgroundColor: active ? colors.primary : colors.cardLow,
                                borderColor: active ? colors.primary : colors.border,
                              },
                            ]}
                          >
                            <Text style={{ fontSize: 12, fontWeight: '700', color: active ? '#FFFFFF' : colors.text, textTransform: 'capitalize' }}>
                              {st}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                    <ActionButton
                      label="Log entry"
                      icon="checkmark-circle-outline"
                      disabled={busy}
                      colors={colors}
                      onPress={handleLogBoarding}
                    />
                  </Card>
                ) : null}

                <Card colors={colors}>
                  <Text style={[styles.sectionTitle, { color: colors.text }]}>Recent boarding log</Text>
                  {boardingLogs.length === 0 ? (
                    <EmptyState
                      icon="clipboard-outline"
                      title="No boarding logs yet"
                      subtitle="Student pickup and drop-off entries appear here."
                      colors={colors}
                    />
                  ) : (
                    boardingLogs.map((log, idx) => (
                      <View
                        key={log.id}
                        style={[
                          styles.between,
                          idx > 0 && { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10 },
                        ]}
                      >
                        <View style={{ flex: 1 }}>
                          <Text style={[styles.itemTitle, { color: colors.text }]}>{log.studentName}</Text>
                          <Text style={[styles.metaText, { color: colors.textMuted }]}>
                            {log.stopName} · {log.busRoute}
                          </Text>
                        </View>
                        <View style={{ alignItems: 'flex-end', gap: 3 }}>
                          <Badge
                            label={log.status}
                            tone={log.status === 'absent' ? 'error' : 'success'}
                            colors={colors}
                          />
                          <Text style={[styles.tinyText, { color: colors.textMuted }]}>
                            {formatPingTime(log.timestampIso)}
                          </Text>
                        </View>
                      </View>
                    ))
                  )}
                </Card>
              </>
            ) : null}

            {/* Alerts */}
            {subTab === 'alerts' ? (
              <>
                {canOperate && selectedBus ? (
                  <Card colors={colors}>
                    <Text style={[styles.sectionTitle, { color: colors.text }]}>
                      Post alert ({selectedBus.busCode})
                    </Text>
                    <TextInput
                      value={alertMessage}
                      onChangeText={setAlertMessage}
                      placeholder="e.g. Slow traffic near Zero Bridge (+10 min)"
                      placeholderTextColor={colors.textMuted}
                      style={[
                        styles.input,
                        { backgroundColor: colors.cardLow, borderColor: colors.border, color: colors.text },
                      ]}
                    />
                    <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                      {SEVERITY_OPTIONS.map((sev) => {
                        const active = alertSeverity === sev;
                        return (
                          <Pressable
                            key={sev}
                            onPress={() => setAlertSeverity(sev)}
                            style={[
                              styles.miniChip,
                              {
                                flex: 1,
                                alignItems: 'center',
                                backgroundColor: active ? colors.primary : colors.cardLow,
                                borderColor: active ? colors.primary : colors.border,
                              },
                            ]}
                          >
                            <Text style={{ fontSize: 12, fontWeight: '700', color: active ? '#FFFFFF' : colors.text, textTransform: 'capitalize' }}>
                              {sev}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                    <TextInput
                      value={alertDelay}
                      onChangeText={setAlertDelay}
                      placeholder="Delay minutes (optional)"
                      keyboardType="numeric"
                      placeholderTextColor={colors.textMuted}
                      style={[
                        styles.input,
                        { backgroundColor: colors.cardLow, borderColor: colors.border, color: colors.text },
                      ]}
                    />
                    <ActionButton
                      label="Send alert"
                      icon="warning-outline"
                      disabled={busy}
                      colors={colors}
                      onPress={handlePostAlert}
                    />
                  </Card>
                ) : null}

                <Card colors={colors}>
                  <Text style={[styles.sectionTitle, { color: colors.text }]}>Route alerts</Text>
                  {alerts.length === 0 ? (
                    <EmptyState
                      icon="checkmark-done-outline"
                      title="No route alerts"
                      subtitle="All buses are running normally."
                      colors={colors}
                    />
                  ) : (
                    alerts.map((al, idx) => (
                      <View
                        key={al.id}
                        style={[
                          { gap: 6 },
                          idx > 0 && { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10 },
                        ]}
                      >
                        <View style={styles.between}>
                          <Badge
                            label={`${al.busCode} · ${al.severity}`}
                            tone={
                              al.resolved
                                ? 'neutral'
                                : al.severity === 'critical'
                                  ? 'error'
                                  : al.severity === 'warning'
                                    ? 'warning'
                                    : 'neutral'
                            }
                            colors={colors}
                          />
                          <Text style={[styles.tinyText, { color: colors.textMuted }]}>
                            {formatPingTime(al.createdAtIso)}
                          </Text>
                        </View>
                        <Text style={[styles.metaText, { color: colors.text }]}>{al.message}</Text>
                        {!al.resolved && canManageRoutes ? (
                          <ActionButton
                            label="Mark resolved"
                            icon="checkmark-outline"
                            variant="outline"
                            disabled={busy}
                            colors={colors}
                            style={{ alignSelf: 'flex-start', minHeight: 36, paddingHorizontal: 12 }}
                            onPress={() => resolveTransportAlert(al.id)}
                          />
                        ) : al.resolved ? (
                          <Text style={[styles.tinyText, { color: colors.success }]}>Resolved</Text>
                        ) : null}
                      </View>
                    ))
                  )}
                </Card>
              </>
            ) : null}
          </>
        )}
      </ScrollView>

      {/* Add / Edit Bus Modal */}
      <Modal
        visible={busModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setBusModalOpen(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalBackdrop}
        >
          <View style={[styles.modalCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.between}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>
                {editingBus ? 'Edit bus route' : 'Add bus route'}
              </Text>
              <Pressable onPress={() => setBusModalOpen(false)}>
                <Ionicons name="close" size={22} color={colors.textMuted} />
              </Pressable>
            </View>
            <ScrollView style={{ maxHeight: 390 }} contentContainerStyle={{ gap: 10 }}>
              <TextInput
                value={busCode}
                onChangeText={setBusCode}
                placeholder="Bus code (e.g. BUS-04)"
                placeholderTextColor={colors.textMuted}
                style={[styles.input, { backgroundColor: colors.cardLow, borderColor: colors.border, color: colors.text }]}
              />
              <TextInput
                value={routeName}
                onChangeText={setRouteName}
                placeholder="Route name (e.g. Route #4 · Hazratbal)"
                placeholderTextColor={colors.textMuted}
                style={[styles.input, { backgroundColor: colors.cardLow, borderColor: colors.border, color: colors.text }]}
              />
              <TextInput
                value={regNo}
                onChangeText={setRegNo}
                placeholder="Registration no (e.g. JK-01-4421)"
                placeholderTextColor={colors.textMuted}
                style={[styles.input, { backgroundColor: colors.cardLow, borderColor: colors.border, color: colors.text }]}
              />
              <TextInput
                value={driverName}
                onChangeText={setDriverName}
                placeholder="Driver name"
                placeholderTextColor={colors.textMuted}
                style={[styles.input, { backgroundColor: colors.cardLow, borderColor: colors.border, color: colors.text }]}
              />
              <TextInput
                value={driverPhone}
                onChangeText={setDriverPhone}
                placeholder="Driver phone"
                keyboardType="phone-pad"
                placeholderTextColor={colors.textMuted}
                style={[styles.input, { backgroundColor: colors.cardLow, borderColor: colors.border, color: colors.text }]}
              />
              <TextInput
                value={capacity}
                onChangeText={setCapacity}
                placeholder="Capacity"
                keyboardType="numeric"
                placeholderTextColor={colors.textMuted}
                style={[styles.input, { backgroundColor: colors.cardLow, borderColor: colors.border, color: colors.text }]}
              />
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {BUS_STATUS_OPTIONS.map((opt) => {
                  const active = busStatus === opt.key;
                  return (
                    <Pressable
                      key={opt.key}
                      onPress={() => setBusStatus(opt.key)}
                      style={[
                        styles.miniChip,
                        {
                          backgroundColor: active ? colors.primary : colors.cardLow,
                          borderColor: active ? colors.primary : colors.border,
                        },
                      ]}
                    >
                      <Text style={{ fontSize: 12, fontWeight: '700', color: active ? '#FFFFFF' : colors.text }}>
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </ScrollView>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <ActionButton
                label="Cancel"
                variant="outline"
                colors={colors}
                style={{ flex: 1 }}
                onPress={() => setBusModalOpen(false)}
              />
              <ActionButton
                label={editingBus ? 'Save' : 'Add bus'}
                disabled={busy}
                colors={colors}
                style={{ flex: 1 }}
                onPress={handleSaveBus}
              />
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Send GPS Ping Modal */}
      <Modal
        visible={pingModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setPingModalOpen(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalBackdrop}
        >
          <View style={[styles.modalCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>
              Send GPS ping · {selectedBus?.busCode}
            </Text>
            <TextInput
              value={pingLat}
              onChangeText={setPingLat}
              placeholder="Latitude"
              keyboardType="numeric"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, { backgroundColor: colors.cardLow, borderColor: colors.border, color: colors.text }]}
            />
            <TextInput
              value={pingLng}
              onChangeText={setPingLng}
              placeholder="Longitude"
              keyboardType="numeric"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, { backgroundColor: colors.cardLow, borderColor: colors.border, color: colors.text }]}
            />
            <TextInput
              value={pingSpeed}
              onChangeText={setPingSpeed}
              placeholder="Speed (km/h)"
              keyboardType="numeric"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, { backgroundColor: colors.cardLow, borderColor: colors.border, color: colors.text }]}
            />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <ActionButton
                label="Cancel"
                variant="outline"
                colors={colors}
                style={{ flex: 1 }}
                onPress={() => setPingModalOpen(false)}
              />
              <ActionButton
                label="Save ping"
                disabled={busy}
                colors={colors}
                style={{ flex: 1 }}
                onPress={handleSendPing}
              />
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <ConfirmModal
        visible={Boolean(deleteTarget)}
        title="Remove bus route?"
        message={`Delete ${deleteTarget?.busCode || ''} · ${deleteTarget?.routeName || ''}?`}
        confirmLabel="Remove"
        colors={colors}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          const target = deleteTarget;
          setDeleteTarget(null);
          if (target?.id) {
            await deleteTransportBus(target.id).catch(() => {});
          }
        }}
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
    fontSize: 20,
    fontWeight: '700',
  },
  headerSub: {
    fontSize: 12,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroEyebrow: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.7,
  },
  kpiRow: {
    flexDirection: 'row',
    gap: 8,
  },
  kpiBox: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 4,
    alignItems: 'center',
    gap: 2,
  },
  kpiVal: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  kpiLbl: {
    fontSize: 10.5,
    fontWeight: '600',
  },
  between: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 999,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  miniChip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  busTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  itemTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  metaText: {
    fontSize: 12.5,
    lineHeight: 18,
  },
  tinyText: {
    fontSize: 11,
  },
  mapBox: {
    borderWidth: 1,
    borderRadius: 14,
    overflow: 'hidden',
  },
  mapLegendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingVertical: 7,
    gap: 8,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 999,
  },
  legendText: {
    fontSize: 10.5,
    fontWeight: '600',
  },
  legendCoord: {
    fontSize: 10,
    fontVariant: ['tabular-nums'],
    marginLeft: 'auto',
  },
  infoRow: {
    flexDirection: 'row',
    gap: 8,
  },
  infoTile: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 2,
  },
  infoLbl: {
    fontSize: 10.5,
    fontWeight: '600',
  },
  infoVal: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  stopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  stopCircle: {
    width: 26,
    height: 26,
    borderRadius: 999,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteBtn: {
    width: 42,
    height: 40,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingVertical: 10,
    fontSize: 14,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    padding: 18,
  },
  modalCard: {
    borderWidth: 1,
    borderRadius: 20,
    padding: 18,
    gap: 12,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '700',
  },
});

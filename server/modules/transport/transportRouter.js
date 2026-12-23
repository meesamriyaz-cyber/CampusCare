import express from 'express';
import {
  requireAuth,
  requireRoles,
  requireSchoolTenant,
} from '../../auth.js';
import {
  findSchoolUserById,
  getSchoolRecord,
  getWorkspaceSnapshot,
} from '../../db.js';
import { emitToSchool } from '../../wsHub.js';
import {
  isSchoolModuleActive,
  isSchoolModuleLicensed,
} from '../moduleRegistry.js';
import { getDefaultSchoolCenter } from './defaults.js';
import { getSchoolTransport, saveSchoolTransport } from './transportStore.js';

const VALID_BUS_STATUSES = new Set(['on_route', 'delayed', 'parked', 'completed']);
const VALID_BOARDING_STATUSES = new Set(['boarded', 'dropped', 'absent']);
const VALID_ALERT_SEVERITIES = new Set(['info', 'warning', 'critical']);

function cleanStr(val, max = 120) {
  return String(val ?? '').trim().slice(0, max);
}

function clampNum(val, min, max, fallback = 0) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function extractRouteCode(label) {
  const m = String(label || '').match(/#\d+/);
  return m ? m[0].toLowerCase() : '';
}

function sanitizeStops(rawStops, fallbackCenter) {
  if (!Array.isArray(rawStops) || rawStops.length === 0) return [];
  return rawStops
    .slice(0, 20)
    .map((stop, idx) => {
      const name = cleanStr(stop?.name, 80);
      if (!name) return null;
      return {
        id: cleanStr(stop?.id, 40) || `st-${Date.now()}-${idx}`,
        name,
        scheduledTime: cleanStr(stop?.scheduledTime, 24) || '08:00 AM',
        lat: Number(clampNum(stop?.lat, -90, 90, fallbackCenter.lat).toFixed(6)),
        lng: Number(clampNum(stop?.lng, -180, 180, fallbackCenter.lng).toFixed(6)),
      };
    })
    .filter(Boolean);
}

async function ensureTransportAccess(req, res, next) {
  try {
    const school = await getSchoolRecord(req.auth.schoolId);
    if (!school) return res.status(404).json({ error: 'School not found.' });
    if ((school.billing?.status || school.status) === 'Suspended') {
      return res.status(403).json({
        error: 'School workspace is suspended. Contact Cutting Edge Enterprise.',
      });
    }
    const user = await findSchoolUserById(req.auth.schoolId, req.auth.userId);
    if (!user || user.status === 'Disabled') {
      return res.status(401).json({ error: 'User account is disabled or removed.' });
    }
    if (!isSchoolModuleLicensed(school, 'transport')) {
      return res.status(403).json({
        error: 'Fleet & Transport GPS add-on is not licensed for this school.',
      });
    }
    if (!isSchoolModuleActive(school, 'transport')) {
      return res.status(403).json({
        error: 'Fleet & Transport GPS module is disabled for this school.',
      });
    }
    req.schoolRecord = school;
    req.schoolUser = user;
    next();
  } catch (err) {
    res.status(500).json({ error: err?.message || 'Unable to verify transport access.' });
  }
}

async function buildScopedTransportPayload(schoolId, auth, state) {
  const role = auth.role;
  const center = state.schoolCenter || getDefaultSchoolCenter(schoolId);
  const allBuses = Array.isArray(state.buses) ? state.buses : [];
  const allLogs = Array.isArray(state.boardingLogs) ? state.boardingLogs : [];
  const allAlerts = Array.isArray(state.alerts) ? state.alerts : [];

  if (role === 'parent' || role === 'student') {
    const snap = await getWorkspaceSnapshot(schoolId, role, auth);
    const linkedStudents = Array.isArray(snap?.students) ? snap.students : [];
    const linkedIds = new Set(linkedStudents.map((s) => s.id));
    const ownedRouteCodes = new Set(
      linkedStudents
        .map((s) => extractRouteCode(s.busRoute))
        .filter(Boolean)
    );
    const ownedRouteTexts = linkedStudents
      .map((s) => String(s.busRoute || '').trim().toLowerCase())
      .filter((t) => t && t !== 'parent pickup' && t !== 'parent drop' && t !== 'day-care' && t !== '—');

    const buses = allBuses.filter((b) => {
      const code = extractRouteCode(b.routeName);
      if (code && ownedRouteCodes.has(code)) return true;
      const lower = String(b.routeName || '').toLowerCase();
      return ownedRouteTexts.some((txt) => lower.includes(txt) || txt.includes(lower));
    });
    const busIds = new Set(buses.map((b) => b.id));
    const boardingLogs = allLogs.filter(
      (log) => linkedIds.has(log.studentId) || busIds.has(log.busId)
    );
    const alerts = allAlerts.filter((a) => busIds.has(a.busId));
    return {
      schoolId,
      schoolCenter: center,
      buses,
      boardingLogs: boardingLogs.filter((l) => linkedIds.has(l.studentId)),
      alerts,
      linkedStudents: linkedStudents.map((s) => ({
        id: s.id,
        name: s.name,
        grade: s.grade,
        busRoute: s.busRoute,
      })),
      role,
      updatedAtIso: state.updatedAtIso || new Date().toISOString(),
    };
  }

  return {
    schoolId,
    schoolCenter: center,
    buses: allBuses,
    boardingLogs: allLogs,
    alerts: allAlerts,
    role,
    updatedAtIso: state.updatedAtIso || new Date().toISOString(),
  };
}

export function createTransportRouter() {
  const router = express.Router();

  // Lightweight status endpoint (safe without auth, mirrors /api/chat/status)
  router.get('/status', (_req, res) => {
    res.json({ enabled: true });
  });

  // Scoped overview
  router.get(
    '/overview',
    requireAuth,
    requireSchoolTenant,
    ensureTransportAccess,
    async (req, res) => {
      try {
        const state = await getSchoolTransport(req.auth.schoolId);
        const payload = await buildScopedTransportPayload(req.auth.schoolId, req.auth, state);
        res.json(payload);
      } catch (err) {
        res.status(500).json({ error: err?.message || 'Unable to load transport fleet.' });
      }
    }
  );

  // Add a new bus & route (school_admin / admin)
  router.post(
    '/buses',
    requireAuth,
    requireSchoolTenant,
    requireRoles('school_admin', 'admin'),
    ensureTransportAccess,
    async (req, res) => {
      try {
        const state = await getSchoolTransport(req.auth.schoolId);
        const center = state.schoolCenter || getDefaultSchoolCenter(req.auth.schoolId);
        const busCode = cleanStr(req.body?.busCode, 20).toUpperCase();
        const routeName = cleanStr(req.body?.routeName, 60);
        const regNo = cleanStr(req.body?.regNo, 30).toUpperCase();
        const driverName = cleanStr(req.body?.driverName, 60);
        const driverPhone = cleanStr(req.body?.driverPhone, 24);
        const attendantName = cleanStr(req.body?.attendantName, 60) || 'Route Attendant';
        const capacity = Math.round(clampNum(req.body?.capacity, 8, 80, 36));
        const status = VALID_BUS_STATUSES.has(req.body?.status) ? req.body.status : 'parked';

        if (!busCode || !routeName || !driverName) {
          return res.status(400).json({ error: 'Bus code, route name, and driver name are required.' });
        }

        const stops = sanitizeStops(req.body?.stops, center);
        const effectiveStops =
          stops.length >= 2
            ? stops
            : [
                {
                  id: `st-${Date.now()}-0`,
                  name: `${routeName} Start`,
                  scheduledTime: '07:40 AM',
                  lat: Number((center.lat - 0.015).toFixed(6)),
                  lng: Number((center.lng - 0.015).toFixed(6)),
                },
                {
                  id: `st-${Date.now()}-1`,
                  name: 'Campus Main Gate',
                  scheduledTime: '08:15 AM',
                  lat: center.lat,
                  lng: center.lng,
                },
              ];

        const firstStop = effectiveStops[0];
        const nextStop = effectiveStops[1] || firstStop;
        const newBus = {
          id: `bus-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          busCode,
          routeName,
          regNo: regNo || 'JK-01-NEW',
          driverName,
          driverPhone,
          attendantName,
          capacity,
          status,
          delayMinutes: 0,
          speedKmh: status === 'on_route' ? 25 : 0,
          heading: 90,
          activeStopIndex: 0,
          currentLat: firstStop.lat,
          currentLng: firstStop.lng,
          nextStop: nextStop.name,
          etaMinutes: status === 'on_route' ? 12 : 0,
          lastUpdatedIso: new Date().toISOString(),
          source: 'manual',
          stops: effectiveStops,
        };

        state.buses = [newBus, ...(state.buses || [])];
        await saveSchoolTransport(req.auth.schoolId, state);
        emitToSchool(req.auth.schoolId, { type: 'transport:updated', busId: newBus.id });
        const payload = await buildScopedTransportPayload(req.auth.schoolId, req.auth, state);
        res.status(201).json({ bus: newBus, overview: payload });
      } catch (err) {
        res.status(500).json({ error: err?.message || 'Unable to add bus route.' });
      }
    }
  );

  // Update bus details / route / status
  router.patch(
    '/buses/:busId',
    requireAuth,
    requireSchoolTenant,
    requireRoles('school_admin', 'admin'),
    ensureTransportAccess,
    async (req, res) => {
      try {
        const state = await getSchoolTransport(req.auth.schoolId);
        const center = state.schoolCenter || getDefaultSchoolCenter(req.auth.schoolId);
        const idx = (state.buses || []).findIndex((b) => b.id === req.params.busId);
        if (idx === -1) return res.status(404).json({ error: 'Bus not found.' });

        const current = state.buses[idx];
        const nextStatus = VALID_BUS_STATUSES.has(req.body?.status)
          ? req.body.status
          : current.status;
        const nextStops = Array.isArray(req.body?.stops)
          ? sanitizeStops(req.body.stops, center)
          : current.stops;
        const updated = {
          ...current,
          busCode: cleanStr(req.body?.busCode, 20).toUpperCase() || current.busCode,
          routeName: cleanStr(req.body?.routeName, 60) || current.routeName,
          regNo: cleanStr(req.body?.regNo, 30).toUpperCase() || current.regNo,
          driverName: cleanStr(req.body?.driverName, 60) || current.driverName,
          driverPhone:
            req.body?.driverPhone !== undefined
              ? cleanStr(req.body.driverPhone, 24)
              : current.driverPhone,
          attendantName: cleanStr(req.body?.attendantName, 60) || current.attendantName,
          capacity:
            req.body?.capacity !== undefined
              ? Math.round(clampNum(req.body.capacity, 8, 80, current.capacity))
              : current.capacity,
          status: nextStatus,
          delayMinutes:
            req.body?.delayMinutes !== undefined
              ? Math.round(clampNum(req.body.delayMinutes, 0, 300, current.delayMinutes))
              : nextStatus === 'on_route' || nextStatus === 'parked' || nextStatus === 'completed'
                ? 0
                : current.delayMinutes,
          stops: nextStops.length >= 2 ? nextStops : current.stops,
          lastUpdatedIso: new Date().toISOString(),
        };

        state.buses[idx] = updated;
        await saveSchoolTransport(req.auth.schoolId, state);
        emitToSchool(req.auth.schoolId, { type: 'transport:updated', busId: updated.id });
        const payload = await buildScopedTransportPayload(req.auth.schoolId, req.auth, state);
        res.json({ bus: updated, overview: payload });
      } catch (err) {
        res.status(500).json({ error: err?.message || 'Unable to update bus.' });
      }
    }
  );

  // Delete bus route
  router.delete(
    '/buses/:busId',
    requireAuth,
    requireSchoolTenant,
    requireRoles('school_admin', 'admin'),
    ensureTransportAccess,
    async (req, res) => {
      try {
        const state = await getSchoolTransport(req.auth.schoolId);
        const before = (state.buses || []).length;
        state.buses = (state.buses || []).filter((b) => b.id !== req.params.busId);
        if (state.buses.length === before) {
          return res.status(404).json({ error: 'Bus not found.' });
        }
        await saveSchoolTransport(req.auth.schoolId, state);
        emitToSchool(req.auth.schoolId, { type: 'transport:updated' });
        const payload = await buildScopedTransportPayload(req.auth.schoolId, req.auth, state);
        res.json({ overview: payload });
      } catch (err) {
        res.status(500).json({ error: err?.message || 'Unable to delete bus.' });
      }
    }
  );

  // Live GPS ping endpoint (device geolocation or hardware tracker webhook relay)
  router.post(
    '/buses/:busId/ping',
    requireAuth,
    requireSchoolTenant,
    requireRoles('school_admin', 'admin', 'faculty'),
    ensureTransportAccess,
    async (req, res) => {
      try {
        const state = await getSchoolTransport(req.auth.schoolId);
        const idx = (state.buses || []).findIndex((b) => b.id === req.params.busId);
        if (idx === -1) return res.status(404).json({ error: 'Bus not found.' });

        const lat = Number(req.body?.lat);
        const lng = Number(req.body?.lng);
        if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
          return res.status(400).json({ error: 'Valid latitude and longitude coordinates are required.' });
        }

        const current = state.buses[idx];
        const nextStatus = VALID_BUS_STATUSES.has(req.body?.status)
          ? req.body.status
          : current.status === 'parked'
            ? 'on_route'
            : current.status;
        const updated = {
          ...current,
          currentLat: Number(lat.toFixed(6)),
          currentLng: Number(lng.toFixed(6)),
          speedKmh: Math.round(clampNum(req.body?.speedKmh, 0, 160, current.speedKmh || 0)),
          heading: Math.round(clampNum(req.body?.heading, 0, 359, current.heading || 0)),
          status: nextStatus,
          delayMinutes:
            req.body?.delayMinutes !== undefined
              ? Math.round(clampNum(req.body.delayMinutes, 0, 300, current.delayMinutes))
              : current.delayMinutes,
          etaMinutes:
            req.body?.etaMinutes !== undefined
              ? Math.round(clampNum(req.body.etaMinutes, 0, 240, current.etaMinutes))
              : current.etaMinutes,
          nextStop: cleanStr(req.body?.nextStop, 80) || current.nextStop,
          source: cleanStr(req.body?.source, 24) || 'device_gps',
          lastUpdatedIso: new Date().toISOString(),
        };

        state.buses[idx] = updated;
        await saveSchoolTransport(req.auth.schoolId, state);
        emitToSchool(req.auth.schoolId, {
          type: 'transport:ping',
          busId: updated.id,
          lat: updated.currentLat,
          lng: updated.currentLng,
          speedKmh: updated.speedKmh,
          status: updated.status,
          lastUpdatedIso: updated.lastUpdatedIso,
        });
        const payload = await buildScopedTransportPayload(req.auth.schoolId, req.auth, state);
        res.json({ bus: updated, overview: payload });
      } catch (err) {
        res.status(500).json({ error: err?.message || 'Unable to save GPS ping.' });
      }
    }
  );

  // Advance bus along its stops (for testing/live dispatch demonstration without GPS hardware)
  router.post(
    '/buses/:busId/advance',
    requireAuth,
    requireSchoolTenant,
    requireRoles('school_admin', 'admin', 'faculty'),
    ensureTransportAccess,
    async (req, res) => {
      try {
        const state = await getSchoolTransport(req.auth.schoolId);
        const idx = (state.buses || []).findIndex((b) => b.id === req.params.busId);
        if (idx === -1) return res.status(404).json({ error: 'Bus not found.' });

        const current = state.buses[idx];
        const stops = Array.isArray(current.stops) ? current.stops : [];
        if (stops.length === 0) {
          return res.status(400).json({ error: 'Bus route has no stops configured.' });
        }

        const nextIdx = (Number(current.activeStopIndex || 0) + 1) % stops.length;
        const stop = stops[nextIdx];
        const following = stops[Math.min(nextIdx + 1, stops.length - 1)] || stop;
        const isFinal = nextIdx === stops.length - 1;
        const remainingStops = Math.max(0, stops.length - 1 - nextIdx);

        const updated = {
          ...current,
          activeStopIndex: nextIdx,
          currentLat: stop.lat,
          currentLng: stop.lng,
          speedKmh: isFinal ? 0 : 24 + Math.round(Math.random() * 14),
          status: isFinal ? 'completed' : current.delayMinutes > 0 ? 'delayed' : 'on_route',
          nextStop: isFinal ? 'Campus Arrived' : following.name,
          etaMinutes: isFinal ? 0 : Math.max(2, remainingStops * 6 + Number(current.delayMinutes || 0)),
          source: 'simulated',
          lastUpdatedIso: new Date().toISOString(),
        };

        state.buses[idx] = updated;
        await saveSchoolTransport(req.auth.schoolId, state);
        emitToSchool(req.auth.schoolId, {
          type: 'transport:ping',
          busId: updated.id,
          lat: updated.currentLat,
          lng: updated.currentLng,
          speedKmh: updated.speedKmh,
          status: updated.status,
          lastUpdatedIso: updated.lastUpdatedIso,
        });
        const payload = await buildScopedTransportPayload(req.auth.schoolId, req.auth, state);
        res.json({ bus: updated, overview: payload });
      } catch (err) {
        res.status(500).json({ error: err?.message || 'Unable to advance bus position.' });
      }
    }
  );

  // Student boarding / drop-off log
  router.post(
    '/boarding',
    requireAuth,
    requireSchoolTenant,
    requireRoles('school_admin', 'admin', 'faculty'),
    ensureTransportAccess,
    async (req, res) => {
      try {
        const state = await getSchoolTransport(req.auth.schoolId);
        const busId = cleanStr(req.body?.busId, 60);
        const bus = (state.buses || []).find((b) => b.id === busId);
        if (!bus) return res.status(404).json({ error: 'Selected bus was not found.' });

        const studentId = cleanStr(req.body?.studentId, 60);
        const studentName = cleanStr(req.body?.studentName, 80);
        const stopName = cleanStr(req.body?.stopName, 80) || bus.nextStop || 'Route Stop';
        const status = VALID_BOARDING_STATUSES.has(req.body?.status)
          ? req.body.status
          : 'boarded';

        if (!studentName) {
          return res.status(400).json({ error: 'Student name is required.' });
        }

        const nowIso = new Date().toISOString();
        const entry = {
          id: `brd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          date: nowIso.slice(0, 10),
          busId: bus.id,
          busRoute: bus.routeName,
          studentId: studentId || `ext-${Date.now()}`,
          studentName,
          stopName,
          status,
          timestampIso: nowIso,
          loggedBy: cleanStr(req.schoolUser?.name || req.auth.name, 60) || 'Staff',
        };

        state.boardingLogs = [entry, ...(state.boardingLogs || [])].slice(0, 200);
        await saveSchoolTransport(req.auth.schoolId, state);
        emitToSchool(req.auth.schoolId, { type: 'transport:updated', busId: bus.id });
        const payload = await buildScopedTransportPayload(req.auth.schoolId, req.auth, state);
        res.status(201).json({ entry, overview: payload });
      } catch (err) {
        res.status(500).json({ error: err?.message || 'Unable to log student boarding.' });
      }
    }
  );

  // Post delay / route alert
  router.post(
    '/alerts',
    requireAuth,
    requireSchoolTenant,
    requireRoles('school_admin', 'admin', 'faculty'),
    ensureTransportAccess,
    async (req, res) => {
      try {
        const state = await getSchoolTransport(req.auth.schoolId);
        const busId = cleanStr(req.body?.busId, 60);
        const bus = (state.buses || []).find((b) => b.id === busId);
        if (!bus) return res.status(404).json({ error: 'Selected bus was not found.' });

        const message = cleanStr(req.body?.message, 220);
        if (!message) {
          return res.status(400).json({ error: 'Enter an alert message.' });
        }
        const severity = VALID_ALERT_SEVERITIES.has(req.body?.severity)
          ? req.body.severity
          : 'warning';
        const delayMinutes = Math.round(clampNum(req.body?.delayMinutes, 0, 240, 0));

        const alert = {
          id: `alt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          busId: bus.id,
          busCode: bus.busCode,
          routeName: bus.routeName,
          severity,
          message,
          resolved: false,
          createdAtIso: new Date().toISOString(),
          createdBy: cleanStr(req.schoolUser?.name || req.auth.name, 60) || 'Transport Desk',
        };

        if (delayMinutes > 0) {
          state.buses = (state.buses || []).map((b) =>
            b.id === bus.id
              ? { ...b, status: 'delayed', delayMinutes, lastUpdatedIso: new Date().toISOString() }
              : b
          );
        }

        state.alerts = [alert, ...(state.alerts || [])].slice(0, 100);
        await saveSchoolTransport(req.auth.schoolId, state);
        emitToSchool(req.auth.schoolId, { type: 'transport:updated', busId: bus.id });
        const payload = await buildScopedTransportPayload(req.auth.schoolId, req.auth, state);
        res.status(201).json({ alert, overview: payload });
      } catch (err) {
        res.status(500).json({ error: err?.message || 'Unable to post transport alert.' });
      }
    }
  );

  // Resolve an alert
  router.patch(
    '/alerts/:alertId/resolve',
    requireAuth,
    requireSchoolTenant,
    requireRoles('school_admin', 'admin'),
    ensureTransportAccess,
    async (req, res) => {
      try {
        const state = await getSchoolTransport(req.auth.schoolId);
        const alertIdx = (state.alerts || []).findIndex((a) => a.id === req.params.alertId);
        if (alertIdx === -1) return res.status(404).json({ error: 'Alert not found.' });

        const targetAlert = state.alerts[alertIdx];
        state.alerts[alertIdx] = {
          ...targetAlert,
          resolved: true,
          resolvedAtIso: new Date().toISOString(),
        };

        const stillOpenForBus = state.alerts.some(
          (a) => a.busId === targetAlert.busId && !a.resolved && a.severity !== 'info'
        );
        if (!stillOpenForBus) {
          state.buses = (state.buses || []).map((b) =>
            b.id === targetAlert.busId && b.status === 'delayed'
              ? { ...b, status: 'on_route', delayMinutes: 0 }
              : b
          );
        }

        await saveSchoolTransport(req.auth.schoolId, state);
        emitToSchool(req.auth.schoolId, { type: 'transport:updated', busId: targetAlert.busId });
        const payload = await buildScopedTransportPayload(req.auth.schoolId, req.auth, state);
        res.json({ overview: payload });
      } catch (err) {
        res.status(500).json({ error: err?.message || 'Unable to resolve alert.' });
      }
    }
  );

  return router;
}

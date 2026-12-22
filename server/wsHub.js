import { WebSocketServer } from 'ws';
import { verifySessionToken } from './auth.js';
import {
  findSchoolUserById,
  getAllowedMessageContactsInDb,
  getSchoolRecord,
} from './db.js';

// Strict tenant-isolated socket registry: schoolId -> userId -> Set<WebSocket>
const socketsBySchool = new Map();

let wssInstance = null;

function addSocket(schoolId, userId, ws) {
  let schoolMap = socketsBySchool.get(schoolId);
  if (!schoolMap) {
    schoolMap = new Map();
    socketsBySchool.set(schoolId, schoolMap);
  }
  let userSet = schoolMap.get(userId);
  if (!userSet) {
    userSet = new Set();
    schoolMap.set(userId, userSet);
  }
  userSet.add(ws);
}

function removeSocket(schoolId, userId, ws) {
  if (!schoolId || !userId) return;
  const schoolMap = socketsBySchool.get(schoolId);
  if (!schoolMap) return;
  const userSet = schoolMap.get(userId);
  if (!userSet) return;
  userSet.delete(ws);
  if (userSet.size === 0) {
    schoolMap.delete(userId);
  }
  if (schoolMap.size === 0) {
    socketsBySchool.delete(schoolId);
  }
}

function safeSend(ws, payload) {
  if (ws && ws.readyState === 1) {
    try {
      ws.send(JSON.stringify(payload));
    } catch {
      // Ignore send errors on closing sockets
    }
  }
}

export function getOnlineUserIdsForSchool(schoolId) {
  const schoolMap = socketsBySchool.get(schoolId);
  if (!schoolMap) return [];
  return Array.from(schoolMap.keys());
}

export function emitToSchoolParticipants(schoolId, participantIds, eventPayload) {
  const schoolMap = socketsBySchool.get(schoolId);
  if (!schoolMap || !Array.isArray(participantIds)) return;
  const uniqueTargets = new Set(participantIds);
  for (const userId of uniqueTargets) {
    const userSet = schoolMap.get(userId);
    if (!userSet) continue;
    for (const ws of userSet) {
      safeSend(ws, eventPayload);
    }
  }
}

export function emitToSchool(schoolId, eventPayload) {
  const schoolMap = socketsBySchool.get(schoolId);
  if (!schoolMap) return;
  for (const userSet of schoolMap.values()) {
    for (const ws of userSet) {
      safeSend(ws, eventPayload);
    }
  }
}

export function disconnectUserSockets(schoolId, userId, reason = 'Session revoked') {
  const schoolMap = socketsBySchool.get(schoolId);
  if (!schoolMap) return;
  const userSet = schoolMap.get(userId);
  if (!userSet) return;
  for (const ws of Array.from(userSet)) {
    safeSend(ws, { type: 'auth:error', error: reason });
    try {
      ws.close(4003, reason);
    } catch {
      ws.terminate();
    }
    removeSocket(schoolId, userId, ws);
  }
  broadcastPresenceWithinSchool(schoolId);
}

export function disconnectSchoolSockets(schoolId, reason = 'School suspended') {
  const schoolMap = socketsBySchool.get(schoolId);
  if (!schoolMap) return;
  for (const [, userSet] of Array.from(schoolMap.entries())) {
    for (const ws of Array.from(userSet)) {
      safeSend(ws, { type: 'auth:error', error: reason });
      try {
        ws.close(4003, reason);
      } catch {
        ws.terminate();
      }
    }
  }
  socketsBySchool.delete(schoolId);
}

async function broadcastPresenceWithinSchool(schoolId) {
  const schoolMap = socketsBySchool.get(schoolId);
  if (!schoolMap) return;
  const onlineIds = new Set(schoolMap.keys());
  for (const [userId, userSet] of schoolMap.entries()) {
    const sampleWs = userSet.values().next().value;
    if (!sampleWs?.auth) continue;
    try {
      const contacts = await getAllowedMessageContactsInDb(schoolId, sampleWs.auth);
      const visibleOnline = contacts.filter((c) => onlineIds.has(c.id)).map((c) => c.id);
      for (const ws of userSet) {
        safeSend(ws, { type: 'presence:update', onlineUserIds: visibleOnline });
      }
    } catch {
      // Skip presence push if contact lookup fails momentarily
    }
  }
}

export function attachMessagingWebSocket(httpServer) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 16 * 1024 });
  wssInstance = wss;

  httpServer.on('upgrade', (req, socket, head) => {
    try {
      const url = new URL(req.url || '/', 'http://127.0.0.1');
      if (url.pathname !== '/ws/messages') {
        return;
      }
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws);
      });
    } catch {
      socket.destroy();
    }
  });

  wss.on('connection', (ws) => {
    ws.isAlive = true;
    ws.auth = null;
    ws.schoolId = '';
    ws.userId = '';

    // Must authenticate within 5 seconds via post-connect auth frame (never URL query token)
    const authTimer = setTimeout(() => {
      if (!ws.auth) {
        safeSend(ws, { type: 'auth:error', error: 'Authentication timeout.' });
        ws.close(4001, 'Auth timeout');
      }
    }, 5000);

    ws.on('pong', () => {
      ws.isAlive = true;
    });

    ws.on('message', async (raw) => {
      let msg = null;
      try {
        msg = JSON.parse(raw.toString('utf8'));
      } catch {
        if (!ws.auth) {
          safeSend(ws, { type: 'auth:error', error: 'Invalid auth payload.' });
          ws.close(4001, 'Invalid auth payload');
        }
        return;
      }
      if (!msg || typeof msg !== 'object') {
        if (!ws.auth) {
          safeSend(ws, { type: 'auth:error', error: 'Invalid auth payload.' });
          ws.close(4001, 'Invalid auth payload');
        }
        return;
      }

      if (msg.type === 'ping') {
        safeSend(ws, { type: 'pong' });
        return;
      }

      if (msg.type === 'auth') {
        if (ws.auth) return;
        const verified = typeof msg.token === 'string' ? verifySessionToken(msg.token) : null;
        if (!verified || verified.role === 'saas_admin' || !verified.schoolId || !verified.userId) {
          safeSend(ws, { type: 'auth:error', error: 'Invalid session token.' });
          ws.close(4001, 'Invalid token');
          return;
        }
        const school = await getSchoolRecord(verified.schoolId);
        if (!school || (school.billing?.status || school.status) === 'Suspended') {
          safeSend(ws, { type: 'auth:error', error: 'School workspace suspended.' });
          ws.close(4003, 'School suspended');
          return;
        }
        const liveUser = await findSchoolUserById(verified.schoolId, verified.userId);
        if (!liveUser || liveUser.status === 'Disabled') {
          safeSend(ws, { type: 'auth:error', error: 'Account inactive.' });
          ws.close(4003, 'Account inactive');
          return;
        }

        clearTimeout(authTimer);
        ws.auth = {
          userId: liveUser.id,
          schoolId: liveUser.schoolId,
          role: liveUser.role,
          name: liveUser.name,
          email: liveUser.email,
          linkedStudentIds: liveUser.linkedStudentIds || [],
          assignedSections: liveUser.assignedSections || [],
        };
        ws.schoolId = liveUser.schoolId;
        ws.userId = liveUser.id;
        addSocket(ws.schoolId, ws.userId, ws);

        safeSend(ws, {
          type: 'auth:ok',
          schoolId: ws.schoolId,
          userId: ws.userId,
        });
        broadcastPresenceWithinSchool(ws.schoolId);
      }
    });

    ws.on('close', () => {
      clearTimeout(authTimer);
      if (ws.schoolId && ws.userId) {
        removeSocket(ws.schoolId, ws.userId, ws);
        broadcastPresenceWithinSchool(ws.schoolId);
      }
    });

    ws.on('error', () => {
      clearTimeout(authTimer);
      if (ws.schoolId && ws.userId) {
        removeSocket(ws.schoolId, ws.userId, ws);
      }
    });
  });

  // Periodic heartbeat cleanup for stale connections
  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (ws.isAlive === false) {
        ws.terminate();
        continue;
      }
      ws.isAlive = false;
      ws.ping();
    }
  }, 30000);

  wss.on('close', () => {
    clearInterval(heartbeat);
  });

  return wss;
}

export function closeMessagingWebSocket() {
  if (wssInstance) {
    wssInstance.close();
    wssInstance = null;
  }
}

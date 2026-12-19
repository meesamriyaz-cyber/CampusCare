import crypto from 'crypto';

const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim()
    ? process.env.SESSION_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

const VALID_ROLES = new Set([
  'saas_admin',
  'school_admin',
  'admin',
  'faculty',
  'finance',
  'student',
  'parent',
]);

const SCHOOL_ROLES = new Set([
  'school_admin',
  'admin',
  'faculty',
  'finance',
  'student',
  'parent',
]);

const SCHOOL_ID_PATTERN = /^[a-z0-9][a-z0-9-]{1,58}[a-z0-9]$/;

export function isValidSchoolId(val) {
  return typeof val === 'string' && SCHOOL_ID_PATTERN.test(val);
}

export function isValidRole(val) {
  return VALID_ROLES.has(val);
}

export function isSchoolRole(val) {
  return SCHOOL_ROLES.has(val);
}

function base64UrlEncode(input) {
  return Buffer.from(input).toString('base64url');
}

function base64UrlDecode(input) {
  return Buffer.from(input, 'base64url').toString('utf8');
}

export function signSessionToken(payload) {
  const safeRole = VALID_ROLES.has(payload.role) ? payload.role : 'parent';
  const safeSchoolId =
    safeRole === 'saas_admin'
      ? 'platform'
      : isValidSchoolId(payload.schoolId)
        ? payload.schoolId
        : 'chinar-valley-rajbagh';

  const safeLinkedStudentIds = Array.isArray(payload.linkedStudentIds)
    ? payload.linkedStudentIds
        .filter((id) => typeof id === 'string' && id.trim().length > 0 && id.trim().length <= 40)
        .map((id) => id.trim())
        .slice(0, 10)
    : [];

  const safeAssignedSections = Array.isArray(payload.assignedSections)
    ? payload.assignedSections
        .filter((sec) => sec === '10b' || sec === '11a')
        .slice(0, 10)
    : [];

  const body = {
    role: safeRole,
    schoolId: safeSchoolId,
    userId:
      typeof payload.userId === 'string' && payload.userId.trim()
        ? payload.userId.trim().slice(0, 64)
        : safeRole === 'saas_admin'
          ? 'u-platform-founder'
          : '',
    email:
      typeof payload.email === 'string' && payload.email.trim()
        ? payload.email.trim().toLowerCase().slice(0, 120)
        : '',
    name:
      typeof payload.name === 'string' && payload.name.trim()
        ? payload.name.trim().slice(0, 100)
        : '',
    title:
      typeof payload.title === 'string' && payload.title.trim()
        ? payload.title.trim().slice(0, 100)
        : '',
    linkedStudentIds: safeLinkedStudentIds,
    assignedSections: safeAssignedSections,
    iat: Date.now(),
    exp: Date.now() + 1000 * 60 * 60 * 12,
  };
  const encoded = base64UrlEncode(JSON.stringify(body));
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token) {
  if (typeof token !== 'string' || !token.includes('.')) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(base64UrlDecode(encoded));
    if (!parsed || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) return null;
    if (!VALID_ROLES.has(parsed.role)) return null;
    if (parsed.role === 'saas_admin') {
      if (parsed.schoolId !== 'platform') return null;
    } else {
      if (!isValidSchoolId(parsed.schoolId)) return null;
      if (typeof parsed.userId !== 'string' || !parsed.userId.trim()) return null;
    }
    return {
      ...parsed,
      linkedStudentIds: Array.isArray(parsed.linkedStudentIds) ? parsed.linkedStudentIds : [],
      assignedSections: Array.isArray(parsed.assignedSections) ? parsed.assignedSections : [],
    };
  } catch {
    return null;
  }
}

export function requireAuth(req, res, next) {
  const authHeader = req.get('authorization') || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    return res.status(401).json({ error: 'Authentication token required.' });
  }
  const verified = verifySessionToken(match[1]);
  if (!verified) {
    return res.status(401).json({ error: 'Invalid or expired session token.' });
  }
  req.auth = verified;
  next();
}

export function requireRoles(...allowedRoles) {
  const allowed = new Set(allowedRoles);
  return (req, res, next) => {
    if (!req.auth || !allowed.has(req.auth.role)) {
      return res.status(403).json({ error: 'Insufficient role permissions for this action.' });
    }
    next();
  };
}

export function requireSchoolTenant(req, res, next) {
  if (!req.auth || req.auth.role === 'saas_admin' || !SCHOOL_ROLES.has(req.auth.role)) {
    return res
      .status(403)
      .json({ error: 'This endpoint is isolated to customer school accounts only.' });
  }
  next();
}

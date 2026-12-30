import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import express from 'express';
import {
  isSchoolRole,
  requireAuth,
  requireRoles,
  requireSchoolTenant,
  signSessionToken,
} from '../auth.js';
import {
  addCareItemInDb,
  addStudentNoteInDb,
  cleanString,
  createAssignmentInDb,
  createBulkInvoicesInDb,
  createCustomerSchoolInDb,
  createInvoiceInDb,
  createLeaveRequestInDb,
  createMessageInDb,
  createNoticeInDb,
  createOrFindConversationInDb,
  createSchoolUserInDb,
  createStudentInDb,
  decideLeaveRequestInDb,
  deleteAssignmentInDb,
  deleteCareItemInDb,
  deleteInvoiceInDb,
  deleteLeaveRequestInDb,
  deleteNoticeInDb,
  deleteSchoolUserInDb,
  deleteStudentInDb,
  findSchoolUserByEmail,
  findSchoolUserById,
  getAllowedMessageContactsInDb,
  getAssignmentByIdInDb,
  getAttendanceByDateInDb,
  getConversationMessagesInDb,
  getDbMode,
  getInvoiceByIdInDb,
  getLeaveRequestByIdInDb,
  getNoticeByIdInDb,
  getPlatformAuthInfo,
  getPlatformOverviewInDb,
  getSchoolRecord,
  getSchoolsDirectory,
  getSchoolUsersPublic,
  getStudentByIdInDb,
  getWorkspaceSnapshot,
  gradeAssignmentSubmissionInDb,
  listConversationsForUserInDb,
  markAllRollPresentInDb,
  markConversationReadInDb,
  markInvoicePaidInDb,
  normalizeSectionFromGrade,
  nudgeHomeroomById,
  payParentLabFeeInDb,
  publishGradebookSectionInDb,
  rejectInvoiceUtrInDb,
  remindAllInvoicesInDb,
  remindInvoiceInDb,
  resetTimetableInDb,
  resetWorkspaceInDb,
  setSchoolUserPasswordHash,
  signParentSlipInDb,
  submitAssignmentInDb,
  submitInvoicePaymentRefInDb,
  submitRollInDb,
  updateCareItemStatusInDb,
  updateCustomerSchoolInDb,
  updateGradebookRemarkInDb,
  updateGradebookScoreInDb,
  updateRollStatusInDb,
  updateSchoolUserInDb,
  updateSchoolUserStatusInDb,
  updateSettingsInDb,
  updateStudentInDb,
  updateTimetableInDb,
  verifyAllHomeroomsInDb,
} from '../db.js';
import {
  disconnectSchoolSockets,
  disconnectUserSockets,
  emitToSchool,
  emitToSchoolParticipants,
  getOnlineUserIdsForSchool,
} from '../wsHub.js';
import { emitPaymentVerified } from '../modules/payments/paymentBridge.js';
import {
  markTransactionPaidByInvoice,
  markTransactionRejectedByInvoice,
} from '../modules/payments/paymentStore.js';

const router = express.Router();

const asyncHandler = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

function constantTimeMatch(a, b) {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function formatSafeUserResponse(user) {
  return {
    id: user.id,
    schoolId: user.schoolId,
    email: user.email,
    name: user.name,
    role: user.role,
    title: user.title || '',
    linkedStudentIds: Array.isArray(user.linkedStudentIds) ? user.linkedStudentIds : [],
    assignedSections: Array.isArray(user.assignedSections) ? user.assignedSections : [],
    status: user.status || 'Active',
  };
}

function issueTokenForUser(user) {
  return signSessionToken({
    role: user.role,
    schoolId: user.schoolId,
    userId: user.id,
    email: user.email,
    name: user.name,
    title: user.title || '',
    linkedStudentIds: user.linkedStudentIds || [],
    assignedSections: user.assignedSections || [],
  });
}

router.get('/health', (_req, res) => {
  res.json({
    ok: true,
    db: getDbMode(),
    stack: 'MERN-JS',
    architecture: 'saas-multi-tenant',
  });
});

// Public directory for route resolution & white-label sign-in branding (zero billing or passcodes)
router.get(
  '/schools',
  asyncHandler(async (_req, res) => {
    const schools = await getSchoolsDirectory();
    res.json({ schools });
  })
);

router.get(
  '/auth/status',
  asyncHandler(async (req, res) => {
    const requestedSchoolId = cleanString(req.query?.schoolId, 60) || 'chinar-valley-rajbagh';
    const schools = await getSchoolsDirectory();
    const fallbackId = schools[0]?.id || 'chinar-valley-rajbagh';
    const targetSchoolId = schools.some((s) => s.id === requestedSchoolId)
      ? requestedSchoolId
      : fallbackId;
    const platformAuth = getPlatformAuthInfo();

    res.json({
      dbMode: getDbMode(),
      schoolId: targetSchoolId,
      platformProtected: platformAuth.protected,
      schools,
    });
  })
);

// Privacy-safe account state lookup: reveals ONLY whether an email needs initial password setup
router.post(
  '/auth/lookup',
  asyncHandler(async (req, res) => {
    const schoolId = cleanString(req.body?.schoolId, 60);
    const email = cleanString(req.body?.email, 120).toLowerCase();
    if (!schoolId || !email || !email.includes('@')) {
      return res.json({ needsActivation: false });
    }
    const school = await getSchoolRecord(schoolId);
    if (!school || (school.billing?.status || school.status) === 'Suspended') {
      return res.json({ needsActivation: false });
    }
    const user = await findSchoolUserByEmail(schoolId, email);
    const needsActivation = Boolean(user && user.status !== 'Disabled' && !user.passwordHash);
    return res.json({ needsActivation });
  })
);

// One-time first-login password claim (returns 409 Conflict once passwordHash is set)
router.post(
  '/auth/activate',
  asyncHandler(async (req, res) => {
    const schoolId = cleanString(req.body?.schoolId, 60);
    const email = cleanString(req.body?.email, 120).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password.trim() : '';

    if (!schoolId || !email || !email.includes('@')) {
      return res.status(400).json({ error: 'Valid school and email are required.' });
    }
    if (password.length < 6 || password.length > 128) {
      return res.status(400).json({ error: 'Password must be between 6 and 128 characters.' });
    }

    const school = await getSchoolRecord(schoolId);
    if (!school) {
      return res.status(404).json({ error: 'Selected school was not found.' });
    }
    if ((school.billing?.status || school.status) === 'Suspended') {
      return res.status(403).json({
        error: 'This school workspace is currently suspended by CampusCare SaaS.',
      });
    }

    const user = await findSchoolUserByEmail(schoolId, email);
    if (!user || user.status === 'Disabled') {
      return res.status(401).json({ error: 'Account not found or disabled for this school.' });
    }
    if (user.passwordHash) {
      return res.status(409).json({
        error: 'This account is already activated. Please sign in with your password.',
      });
    }

    const hash = await bcrypt.hash(password, 10);
    const updatedUser = await setSchoolUserPasswordHash(schoolId, user.id, hash);
    const token = issueTokenForUser(updatedUser);
    return res.json({
      token,
      role: updatedUser.role,
      schoolId: updatedUser.schoolId,
      user: formatSafeUserResponse(updatedUser),
    });
  })
);

router.post(
  '/auth/login',
  asyncHandler(async (req, res) => {
    const role = cleanString(req.body?.role, 24);
    const schoolId = cleanString(req.body?.schoolId, 60);
    const email = cleanString(req.body?.email, 120).toLowerCase();
    const password =
      typeof req.body?.password === 'string'
        ? req.body.password
        : typeof req.body?.passcode === 'string'
          ? req.body.passcode
          : '';

    // 1. Isolated SaaS Provider Platform Login (root /)
    if (role === 'saas_admin') {
      const platformAuth = getPlatformAuthInfo();
      if (platformAuth.protected && !constantTimeMatch(password, platformAuth.passcode)) {
        return res.status(401).json({ error: 'Invalid SaaS Provider passcode.' });
      }
      const token = signSessionToken({
        role: 'saas_admin',
        schoolId: 'platform',
        userId: 'u-platform-founder',
        email: 'r-ahmed@cuttingedge-enterprises.in',
        name: 'Cutting Edge Enterprise Admin',
        title: 'SaaS Platform Provider',
      });
      return res.json({
        token,
        role: 'saas_admin',
        schoolId: 'platform',
        user: {
          id: 'u-platform-founder',
          schoolId: 'platform',
          email: 'r-ahmed@cuttingedge-enterprises.in',
          name: 'Cutting Edge Enterprise Admin',
          role: 'saas_admin',
          title: 'SaaS Platform Provider',
        },
      });
    }

    // 2. Production Per-User Customer School Login (email + password)
    if (!schoolId || !email) {
      return res.status(400).json({ error: 'School email and password are required.' });
    }

    const school = await getSchoolRecord(schoolId);
    if (!school) {
      return res.status(404).json({ error: 'Selected school was not found.' });
    }
    if ((school.billing?.status || school.status) === 'Suspended') {
      return res.status(403).json({
        error: 'This school workspace is currently suspended by CampusCare SaaS.',
      });
    }

    const user = await findSchoolUserByEmail(schoolId, email);
    if (!user || user.status === 'Disabled') {
      return res.status(401).json({ error: 'Invalid email or password for this school.' });
    }

    if (!user.passwordHash) {
      return res.status(409).json({
        error: 'First-time sign-in required. Create your personal password to activate this account.',
        needsActivation: true,
      });
    }

    const verified = await bcrypt.compare(password, user.passwordHash);
    if (!verified) {
      return res.status(401).json({ error: 'Invalid email or password for this school.' });
    }

    const token = issueTokenForUser(user);
    return res.json({
      token,
      role: user.role,
      schoolId: user.schoolId,
      user: formatSafeUserResponse(user),
    });
  })
);

// Disabled unauthenticated role-switching endpoint (prevents role impersonation)
router.post('/auth/session', (_req, res) => {
  return res.status(401).json({
    error: 'Direct role switching is disabled. Please sign in with your individual account.',
  });
});

router.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    if (req.auth.role === 'saas_admin') {
      return res.json({
        user: {
          id: req.auth.userId,
          email: req.auth.email,
          name: req.auth.name,
          role: 'saas_admin',
          schoolId: 'platform',
          title: req.auth.title || 'SaaS Platform Provider',
        },
      });
    }
    const user = await findSchoolUserById(req.auth.schoolId, req.auth.userId);
    if (!user || user.status === 'Disabled') {
      return res.status(401).json({ error: 'Account session is no longer active.' });
    }
    return res.json({ user: formatSafeUserResponse(user) });
  })
);

// ============================================================================
// SAAS PROVIDER CONTROL PLANE (STRICTLY ISOLATED FROM CUSTOMER SCHOOL DATA)
// ============================================================================

router.get(
  '/platform/overview',
  requireAuth,
  requireRoles('saas_admin'),
  asyncHandler(async (_req, res) => {
    const overview = await getPlatformOverviewInDb();
    res.json(overview);
  })
);

router.post(
  '/platform/schools',
  requireAuth,
  requireRoles('saas_admin'),
  asyncHandler(async (req, res) => {
    const name = cleanString(req.body?.name, 90);
    const district = cleanString(req.body?.district, 60);
    const principalName = cleanString(req.body?.principalName, 80);
    if (!name || !district || !principalName) {
      return res.status(400).json({
        error: 'School name, city/district, and Principal name are required.',
      });
    }

    const adminPasscode = cleanString(req.body?.schoolAdminPasscode, 128);
    if (adminPasscode && adminPasscode.length < 6) {
      return res.status(400).json({
        error: 'Initial School Admin password must be at least 6 characters (or leave blank).',
      });
    }
    const principalPasscode = cleanString(req.body?.principalPasscode, 128);
    if (principalPasscode && principalPasscode.length < 6) {
      return res.status(400).json({
        error: 'Initial Principal password must be at least 6 characters (or leave blank).',
      });
    }

    const rolePasscodes = {};
    if (adminPasscode) {
      rolePasscodes.school_admin = await bcrypt.hash(adminPasscode, 10);
    }
    if (principalPasscode) {
      rolePasscodes.admin = await bcrypt.hash(principalPasscode, 10);
    }

    const result = await createCustomerSchoolInDb(req.body || {}, rolePasscodes);
    return res.status(201).json(result);
  })
);

router.patch(
  '/platform/schools/:id',
  requireAuth,
  requireRoles('saas_admin'),
  asyncHandler(async (req, res) => {
    const updated = await updateCustomerSchoolInDb(req.params.id, req.body || {});
    if (!updated) {
      return res.status(404).json({ error: 'Customer school not found.' });
    }
    const updatedSchool = Array.isArray(updated.schools)
      ? updated.schools.find((s) => s.id === req.params.id)
      : null;
    const nextStatus =
      updatedSchool?.billing?.status ||
      updatedSchool?.status ||
      updated.school?.billing?.status ||
      updated.school?.status;
    if (nextStatus === 'Suspended') {
      disconnectSchoolSockets(req.params.id, 'School workspace suspended.');
    }
    res.json(updated);
  })
);

// ============================================================================
// CUSTOMER SCHOOL WORKSPACE ROUTES (STRICTLY SCOPED BY req.auth.schoolId + USER)
// ============================================================================

async function rejectSuspendedSchool(req, res, next) {
  const school = await getSchoolRecord(req.auth.schoolId);
  if (!school) {
    return res.status(404).json({ error: 'School workspace not found.' });
  }
  if ((school.billing?.status || school.status) === 'Suspended') {
    return res.status(403).json({
      error: 'School workspace is suspended. Contact CampusCare SaaS support.',
    });
  }
  const user = await findSchoolUserById(req.auth.schoolId, req.auth.userId);
  if (!user || user.status === 'Disabled') {
    return res.status(401).json({ error: 'User account is disabled or removed.' });
  }
  req.schoolUser = user;
  next();
}

function getEffectiveAuth(req) {
  const u = req.schoolUser;
  if (!u) return req.auth;
  return {
    ...req.auth,
    role: u.role,
    email: u.email,
    name: u.name,
    title: u.title || '',
    linkedStudentIds: Array.isArray(u.linkedStudentIds) ? u.linkedStudentIds : [],
    assignedSections: Array.isArray(u.assignedSections) ? u.assignedSections : [],
  };
}

router.get(
  '/workspace',
  requireAuth,
  requireSchoolTenant,
  asyncHandler(rejectSuspendedSchool),
  asyncHandler(async (req, res) => {
    const snapshot = await getWorkspaceSnapshot(req.auth.schoolId, getEffectiveAuth(req));
    if (!snapshot) {
      return res.status(404).json({ error: 'School workspace not found.' });
    }
    res.json(snapshot);
  })
);

// ============================================================================
// SCHOOL ADMIN: USER ACCOUNTS & ACCESS MANAGEMENT (THIS SCHOOL ONLY)
// ============================================================================

router.get(
  '/school-admin/users',
  requireAuth,
  requireSchoolTenant,
  requireRoles('school_admin'),
  asyncHandler(rejectSuspendedSchool),
  asyncHandler(async (req, res) => {
    const users = await getSchoolUsersPublic(req.auth.schoolId);
    res.json({ users });
  })
);

router.post(
  '/school-admin/users',
  requireAuth,
  requireSchoolTenant,
  requireRoles('school_admin'),
  asyncHandler(rejectSuspendedSchool),
  asyncHandler(async (req, res) => {
    const name = cleanString(req.body?.name, 90);
    const email = cleanString(req.body?.email, 120).toLowerCase();
    const role = cleanString(req.body?.role, 24);
    const password = typeof req.body?.password === 'string' ? req.body.password.trim() : '';

    if (!name || !email || !email.includes('@') || !isSchoolRole(role)) {
      return res.status(400).json({ error: 'Valid name, school email, and role are required.' });
    }
    if (password && password.length < 6) {
      return res.status(400).json({
        error: 'Initial password must be at least 6 characters (or leave blank for first-time user setup).',
      });
    }

    const linkedStudentIds = Array.isArray(req.body?.linkedStudentIds)
      ? req.body.linkedStudentIds
      : typeof req.body?.linkedStudentIds === 'string'
        ? req.body.linkedStudentIds
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : [];
    const assignedSections = Array.isArray(req.body?.assignedSections)
      ? req.body.assignedSections
      : [];

    const passwordHash = password ? await bcrypt.hash(password, 10) : '';
    const created = await createSchoolUserInDb(
      req.auth.schoolId,
      {
        name,
        email,
        role,
        title: req.body?.title,
        linkedStudentIds,
        assignedSections,
      },
      passwordHash
    );

    if (created.error) {
      return res.status(409).json({ error: created.error });
    }

    emitToSchool(req.auth.schoolId, { type: 'workspace:updated', resource: 'schoolUsers' });
    const snapshot = await getWorkspaceSnapshot(req.auth.schoolId, getEffectiveAuth(req));
    return res.status(201).json({ user: created.user, snapshot });
  })
);

router.patch(
  '/school-admin/users/:userId',
  requireAuth,
  requireSchoolTenant,
  requireRoles('school_admin'),
  asyncHandler(rejectSuspendedSchool),
  asyncHandler(async (req, res) => {
    const target = await findSchoolUserById(req.auth.schoolId, req.params.userId);
    if (!target) {
      return res.status(404).json({ error: 'User account not found in this school.' });
    }
    if (req.body?.role !== undefined && !isSchoolRole(cleanString(req.body.role, 24))) {
      return res.status(400).json({ error: 'Invalid school role.' });
    }
    if (target.id === req.auth.userId && req.body?.role && req.body.role !== 'school_admin') {
      return res.status(400).json({ error: 'You cannot change your own active School Admin role.' });
    }
    const updated = await updateSchoolUserInDb(req.auth.schoolId, target.id, {
      name: req.body?.name,
      role: req.body?.role,
      title: req.body?.title,
      linkedStudentIds: req.body?.linkedStudentIds,
      assignedSections: req.body?.assignedSections,
    });
    if (updated.error) {
      return res.status(400).json({ error: updated.error });
    }
    const permissionsChanged =
      updated.user.role !== target.role ||
      JSON.stringify(updated.user.assignedSections || []) !==
        JSON.stringify(target.assignedSections || []) ||
      JSON.stringify(updated.user.linkedStudentIds || []) !==
        JSON.stringify(target.linkedStudentIds || []);
    if (permissionsChanged) {
      disconnectUserSockets(req.auth.schoolId, target.id, 'Permissions updated. Please reconnect.');
    }
    emitToSchool(req.auth.schoolId, { type: 'workspace:updated', resource: 'schoolUsers' });
    const snapshot = await getWorkspaceSnapshot(req.auth.schoolId, getEffectiveAuth(req));
    return res.json({ user: updated.user, snapshot });
  })
);

router.patch(
  '/school-admin/users/:userId/password',
  requireAuth,
  requireSchoolTenant,
  requireRoles('school_admin'),
  asyncHandler(rejectSuspendedSchool),
  asyncHandler(async (req, res) => {
    const target = await findSchoolUserById(req.auth.schoolId, req.params.userId);
    if (!target) {
      return res.status(404).json({ error: 'User account not found in this school.' });
    }
    const password = typeof req.body?.password === 'string' ? req.body.password.trim() : '';
    if (password.length < 6 || password.length > 128) {
      return res.status(400).json({ error: 'Password must be between 6 and 128 characters.' });
    }
    const hash = await bcrypt.hash(password, 10);
    await setSchoolUserPasswordHash(req.auth.schoolId, target.id, hash);
    const snapshot = await getWorkspaceSnapshot(req.auth.schoolId, getEffectiveAuth(req));
    res.json(snapshot);
  })
);

router.patch(
  '/school-admin/users/:userId/status',
  requireAuth,
  requireSchoolTenant,
  requireRoles('school_admin'),
  asyncHandler(rejectSuspendedSchool),
  asyncHandler(async (req, res) => {
    const target = await findSchoolUserById(req.auth.schoolId, req.params.userId);
    if (!target) {
      return res.status(404).json({ error: 'User account not found in this school.' });
    }
    if (target.id === req.auth.userId && req.body?.status === 'Disabled') {
      return res.status(400).json({ error: 'You cannot disable your own active admin account.' });
    }
    const nextStatus = req.body?.status === 'Disabled' ? 'Disabled' : 'Active';
    await updateSchoolUserStatusInDb(req.auth.schoolId, target.id, nextStatus);
    if (nextStatus === 'Disabled') {
      disconnectUserSockets(req.auth.schoolId, target.id, 'Account disabled.');
    }
    emitToSchool(req.auth.schoolId, { type: 'workspace:updated', resource: 'schoolUsers' });
    const snapshot = await getWorkspaceSnapshot(req.auth.schoolId, getEffectiveAuth(req));
    res.json(snapshot);
  })
);

router.delete(
  '/school-admin/users/:userId',
  requireAuth,
  requireSchoolTenant,
  requireRoles('school_admin'),
  asyncHandler(rejectSuspendedSchool),
  asyncHandler(async (req, res) => {
    if (req.params.userId === req.auth.userId) {
      return res.status(400).json({ error: 'You cannot delete your own active admin account.' });
    }
    const removed = await deleteSchoolUserInDb(req.auth.schoolId, req.params.userId);
    if (!removed) {
      return res.status(404).json({ error: 'User account not found in this school.' });
    }
    disconnectUserSockets(req.auth.schoolId, req.params.userId, 'Account removed.');
    emitToSchool(req.auth.schoolId, { type: 'workspace:updated', resource: 'schoolUsers' });
    const snapshot = await getWorkspaceSnapshot(req.auth.schoolId, getEffectiveAuth(req));
    res.json(snapshot);
  })
);

// ============================================================================
// SCOPED SCHOOL OPERATIONAL MUTATIONS
// ============================================================================

router.post(
  '/triage/:id/nudge',
  requireAuth,
  requireSchoolTenant,
  requireRoles('admin', 'faculty'),
  asyncHandler(rejectSuspendedSchool),
  asyncHandler(async (req, res) => {
    await nudgeHomeroomById(req.auth.schoolId, req.params.id);
    emitToSchool(req.auth.schoolId, { type: 'workspace:updated', resource: 'triage' });
    res.json(await getWorkspaceSnapshot(req.auth.schoolId, getEffectiveAuth(req)));
  })
);

router.post(
  '/triage/verify-all',
  requireAuth,
  requireSchoolTenant,
  requireRoles('admin', 'faculty'),
  asyncHandler(rejectSuspendedSchool),
  asyncHandler(async (req, res) => {
    await verifyAllHomeroomsInDb(req.auth.schoolId);
    emitToSchool(req.auth.schoolId, { type: 'workspace:updated', resource: 'triage' });
    res.json(await getWorkspaceSnapshot(req.auth.schoolId, getEffectiveAuth(req)));
  })
);

router.post(
  '/students',
  requireAuth,
  requireSchoolTenant,
  requireRoles('school_admin', 'admin', 'faculty'),
  asyncHandler(rejectSuspendedSchool),
  asyncHandler(async (req, res) => {
    const name = cleanString(req.body?.name, 80);
    const guardianName = cleanString(req.body?.guardianName, 80);
    if (!name || !guardianName) {
      return res.status(400).json({ error: 'Student name and guardian name are required.' });
    }
    const auth = getEffectiveAuth(req);
    if (auth.role === 'faculty') {
      const targetSection = normalizeSectionFromGrade(req.body?.grade || 'X-B');
      if (
        !Array.isArray(auth.assignedSections) ||
        auth.assignedSections.length === 0 ||
        !auth.assignedSections.includes(targetSection)
      ) {
        return res.status(403).json({
          error: 'You can only enroll students into your assigned class sections.',
        });
      }
    }
    const result = await createStudentInDb(req.auth.schoolId, {
      name,
      grade: req.body?.grade,
      guardianName,
      guardianPhone: req.body?.guardianPhone,
      careNote: req.body?.careNote,
      studentEmail: req.body?.studentEmail,
      parentEmail: req.body?.parentEmail,
      busRoute: req.body?.busRoute,
      allergies: req.body?.allergies,
      openingFeeAmount: req.body?.openingFeeAmount,
      openingFeeHead: req.body?.openingFeeHead,
      _auth: auth,
    });
    if (result?.error) {
      return res.status(403).json({ error: result.error, code: result.code });
    }
    emitToSchool(req.auth.schoolId, { type: 'workspace:updated', resource: 'students' });
    res.status(201).json(result);
  })
);

router.post(
  '/students/:id/notes',
  requireAuth,
  requireSchoolTenant,
  requireRoles('admin', 'faculty'),
  asyncHandler(rejectSuspendedSchool),
  asyncHandler(async (req, res) => {
    const note = cleanString(req.body?.note, 280);
    if (!note) {
      return res.status(400).json({ error: 'Advisor note cannot be empty.' });
    }
    const auth = getEffectiveAuth(req);
    if (auth.role === 'faculty') {
      const allowedSnap = await getWorkspaceSnapshot(req.auth.schoolId, auth);
      if (!allowedSnap?.students?.some((s) => s.id === req.params.id)) {
        return res.status(403).json({
          error: 'You can only add advisor notes for students in your assigned classes.',
        });
      }
    }
    await addStudentNoteInDb(req.auth.schoolId, req.params.id, note);
    emitToSchool(req.auth.schoolId, { type: 'workspace:updated', resource: 'students' });
    res.json(await getWorkspaceSnapshot(req.auth.schoolId, auth));
  })
);

router.patch(
  '/students/:id',
  requireAuth,
  requireSchoolTenant,
  requireRoles('school_admin', 'admin', 'faculty'),
  asyncHandler(rejectSuspendedSchool),
  asyncHandler(async (req, res) => {
    const auth = getEffectiveAuth(req);
    const existing = await getStudentByIdInDb(req.auth.schoolId, req.params.id);
    if (!existing) {
      return res.status(404).json({ error: 'Student not found.' });
    }
    if (auth.role === 'faculty') {
      const assigned = Array.isArray(auth.assignedSections) ? auth.assignedSections : [];
      const currentSection = normalizeSectionFromGrade(existing.grade);
      if (!assigned.includes(currentSection)) {
        return res.status(403).json({
          error: 'You can only edit students in your assigned class sections.',
        });
      }
      if (req.body?.grade !== undefined) {
        const nextSection = normalizeSectionFromGrade(req.body.grade);
        if (!assigned.includes(nextSection)) {
          return res.status(403).json({
            error: 'Teachers can only transfer students within their assigned sections.',
          });
        }
      }
    }
    const updated = await updateStudentInDb(req.auth.schoolId, existing.id, {
      name: req.body?.name,
      grade: req.body?.grade,
      advisor: req.body?.advisor,
      guardianName: req.body?.guardianName,
      guardianPhone: req.body?.guardianPhone,
      busRoute: req.body?.busRoute,
      allergies: req.body?.allergies,
      clinicStatus: req.body?.clinicStatus,
      careNote: req.body?.careNote,
    });
    emitToSchool(req.auth.schoolId, { type: 'workspace:updated', resource: 'students' });
    res.json({
      student: updated,
      snapshot: await getWorkspaceSnapshot(req.auth.schoolId, auth),
    });
  })
);

router.delete(
  '/students/:id',
  requireAuth,
  requireSchoolTenant,
  requireRoles('school_admin', 'admin'),
  asyncHandler(rejectSuspendedSchool),
  asyncHandler(async (req, res) => {
    const deleted = await deleteStudentInDb(req.auth.schoolId, req.params.id);
    if (!deleted) {
      return res.status(404).json({ error: 'Student not found.' });
    }
    emitToSchool(req.auth.schoolId, { type: 'workspace:updated', resource: 'students' });
    res.json(await getWorkspaceSnapshot(req.auth.schoolId, getEffectiveAuth(req)));
  })
);

router.get(
  '/attendance',
  requireAuth,
  requireSchoolTenant,
  requireRoles('school_admin', 'admin', 'faculty'),
  asyncHandler(rejectSuspendedSchool),
  asyncHandler(async (req, res) => {
    const auth = getEffectiveAuth(req);
    const dateStr = cleanString(req.query?.date, 20);
    const allowedSections =
      auth.role === 'faculty'
        ? Array.isArray(auth.assignedSections)
          ? auth.assignedSections.filter((s) => s === '10b' || s === '11a')
          : []
        : ['10b', '11a'];
    const data = await getAttendanceByDateInDb(req.auth.schoolId, dateStr, allowedSections);
    res.json(data);
  })
);

router.patch(
  '/roll/:id',
  requireAuth,
  requireSchoolTenant,
  requireRoles('admin', 'faculty'),
  asyncHandler(rejectSuspendedSchool),
  asyncHandler(async (req, res) => {
    const status = cleanString(req.body?.status, 20);
    const dateStr = cleanString(req.body?.date, 20);
    if (!['present', 'late', 'absent'].includes(status)) {
      return res.status(400).json({ error: 'Invalid attendance status.' });
    }
    const auth = getEffectiveAuth(req);
    let sectionHint = cleanString(req.body?.section, 10);
    if (auth.role === 'faculty') {
      const allowedSnap = await getWorkspaceSnapshot(req.auth.schoolId, auth);
      const match = allowedSnap?.rollStudents?.find((r) => r.id === req.params.id);
      if (!match) {
        return res.status(403).json({
          error: 'You can only update attendance for students in your assigned classes.',
        });
      }
      sectionHint = match.section || sectionHint;
    }
    await updateRollStatusInDb(req.auth.schoolId, req.params.id, status, dateStr, sectionHint);
    emitToSchool(req.auth.schoolId, { type: 'workspace:updated', resource: 'roll' });
    const snap = await getWorkspaceSnapshot(req.auth.schoolId, auth);
    if (dateStr) {
      const allowedSections =
        auth.role === 'faculty'
          ? Array.isArray(auth.assignedSections)
            ? auth.assignedSections.filter((s) => s === '10b' || s === '11a')
            : []
          : ['10b', '11a'];
      const attendanceForDate = await getAttendanceByDateInDb(req.auth.schoolId, dateStr, allowedSections);
      return res.json({ ...snap, attendanceForDate });
    }
    res.json(snap);
  })
);

router.post(
  '/roll/mark-all-present',
  requireAuth,
  requireSchoolTenant,
  requireRoles('admin', 'faculty'),
  asyncHandler(rejectSuspendedSchool),
  asyncHandler(async (req, res) => {
    const auth = getEffectiveAuth(req);
    const requestedSection = cleanString(req.body?.section, 10);
    const dateStr = cleanString(req.body?.date, 20);
    if (requestedSection && !['10b', '11a'].includes(requestedSection)) {
      return res.status(400).json({ error: 'Invalid class section.' });
    }
    if (auth.role === 'faculty') {
      if (!Array.isArray(auth.assignedSections) || auth.assignedSections.length === 0) {
        return res.status(403).json({
          error: 'No class sections are assigned to your account yet.',
        });
      }
      if (requestedSection && !auth.assignedSections.includes(requestedSection)) {
        return res.status(403).json({
          error: 'You can only mark attendance for your assigned class sections.',
        });
      }
    }
    let allowedRollIds = null;
    if (auth.role === 'faculty' || requestedSection) {
      const allowedSnap = await getWorkspaceSnapshot(req.auth.schoolId, auth);
      allowedRollIds = (allowedSnap?.rollStudents || [])
        .filter((r) => !requestedSection || r.section === requestedSection)
        .map((r) => r.id);
    }
    const targetSections = requestedSection
      ? [requestedSection]
      : auth.role === 'faculty'
        ? auth.assignedSections.filter((s) => s === '10b' || s === '11a')
        : ['10b', '11a'];
    await markAllRollPresentInDb(req.auth.schoolId, allowedRollIds, dateStr, targetSections);
    emitToSchool(req.auth.schoolId, { type: 'workspace:updated', resource: 'roll' });
    res.json(await getWorkspaceSnapshot(req.auth.schoolId, auth));
  })
);

router.post(
  '/roll/submit',
  requireAuth,
  requireSchoolTenant,
  requireRoles('admin', 'faculty'),
  asyncHandler(rejectSuspendedSchool),
  asyncHandler(async (req, res) => {
    const auth = getEffectiveAuth(req);
    const requestedSection = cleanString(req.body?.section, 10);
    const dateStr = cleanString(req.body?.date, 20);
    if (requestedSection && !['10b', '11a'].includes(requestedSection)) {
      return res.status(400).json({ error: 'Invalid class section.' });
    }
    if (auth.role === 'faculty') {
      if (!Array.isArray(auth.assignedSections) || auth.assignedSections.length === 0) {
        return res.status(403).json({
          error: 'No class sections are assigned to your account yet.',
        });
      }
      if (requestedSection && !auth.assignedSections.includes(requestedSection)) {
        return res.status(403).json({
          error: 'You can only submit attendance for your assigned class sections.',
        });
      }
    }
    const targetSections = requestedSection
      ? [requestedSection]
      : auth.role === 'faculty'
        ? auth.assignedSections.filter((s) => s === '10b' || s === '11a')
        : ['10b', '11a'];
    await submitRollInDb(req.auth.schoolId, {
      date: dateStr,
      sections: targetSections,
      submittedById: auth.userId || '',
      submittedByName: auth.name || '',
    });
    emitToSchool(req.auth.schoolId, { type: 'workspace:updated', resource: 'roll' });
    res.json(await getWorkspaceSnapshot(req.auth.schoolId, auth));
  })
);

router.patch(
  '/gradebook/:section/:studentId',
  requireAuth,
  requireSchoolTenant,
  requireRoles('admin', 'faculty'),
  asyncHandler(rejectSuspendedSchool),
  asyncHandler(async (req, res) => {
    const section = cleanString(req.params.section, 10);
    const field = cleanString(req.body?.field, 20);
    if (!['10b', '11a'].includes(section)) {
      return res.status(400).json({ error: 'Invalid class section.' });
    }
    const auth = getEffectiveAuth(req);
    if (
      auth.role === 'faculty' &&
      (!Array.isArray(auth.assignedSections) || !auth.assignedSections.includes(section))
    ) {
      return res.status(403).json({ error: 'You are not assigned to edit this class section.' });
    }
    if (field === 'remark') {
      const remark = cleanString(req.body?.value, 240);
      if (!remark) {
        return res.status(400).json({ error: 'Report remark cannot be empty.' });
      }
      const updated = await updateGradebookRemarkInDb(
        req.auth.schoolId,
        section,
        req.params.studentId,
        remark
      );
      if (!updated) {
        return res.status(404).json({ error: 'Gradebook entry not found.' });
      }
      emitToSchool(req.auth.schoolId, { type: 'workspace:updated', resource: 'gradebook' });
      return res.json(await getWorkspaceSnapshot(req.auth.schoolId, auth));
    }
    const value = Number(req.body?.value);
    if (!['unit4Lab', 'midterm'].includes(field) || !Number.isFinite(value)) {
      return res.status(400).json({ error: 'Invalid score update payload.' });
    }
    await updateGradebookScoreInDb(req.auth.schoolId, section, req.params.studentId, field, value);
    emitToSchool(req.auth.schoolId, { type: 'workspace:updated', resource: 'gradebook' });
    res.json(await getWorkspaceSnapshot(req.auth.schoolId, auth));
  })
);

router.post(
  '/gradebook/:section/publish',
  requireAuth,
  requireSchoolTenant,
  requireRoles('admin', 'faculty'),
  asyncHandler(rejectSuspendedSchool),
  asyncHandler(async (req, res) => {
    const section = cleanString(req.params.section, 10);
    if (!['10b', '11a'].includes(section)) {
      return res.status(400).json({ error: 'Invalid class section.' });
    }
    const auth = getEffectiveAuth(req);
    if (
      auth.role === 'faculty' &&
      (!Array.isArray(auth.assignedSections) || !auth.assignedSections.includes(section))
    ) {
      return res.status(403).json({ error: 'You are not assigned to publish this class section.' });
    }
    await publishGradebookSectionInDb(req.auth.schoolId, section);
    emitToSchool(req.auth.schoolId, { type: 'workspace:updated', resource: 'gradebook' });
    res.json(await getWorkspaceSnapshot(req.auth.schoolId, auth));
  })
);

router.post(
  '/invoices',
  requireAuth,
  requireSchoolTenant,
  requireRoles('admin', 'finance'),
  asyncHandler(rejectSuspendedSchool),
  asyncHandler(async (req, res) => {
    const studentName = cleanString(req.body?.studentName, 80);
    const amount = Number(req.body?.amount);
    if (!studentName || !Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({ error: 'Valid student name and positive fee amount required.' });
    }
    await createInvoiceInDb(req.auth.schoolId, {
      studentId: req.body?.studentId,
      studentName,
      feeHead: req.body?.feeHead,
      dueDate: req.body?.dueDate,
      amount,
      status: req.body?.status,
      paymentMode: req.body?.paymentMode,
      paymentRef: req.body?.paymentRef,
      hsnSac: req.body?.hsnSac,
      gstRate: req.body?.gstRate,
      taxExempt: req.body?.taxExempt,
    });
    emitToSchool(req.auth.schoolId, { type: 'workspace:updated', resource: 'invoices' });
    res.status(201).json(await getWorkspaceSnapshot(req.auth.schoolId, getEffectiveAuth(req)));
  })
);

router.post(
  '/invoices/bulk',
  requireAuth,
  requireSchoolTenant,
  requireRoles('admin', 'finance'),
  asyncHandler(rejectSuspendedSchool),
  asyncHandler(async (req, res) => {
    const amount = Number(req.body?.amount);
    const feeHead = cleanString(req.body?.feeHead, 80);
    if (!feeHead || !Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({ error: 'Valid fee head and positive amount are required.' });
    }
    const section = ['10b', '11a'].includes(req.body?.section) ? req.body.section : 'all';
    const result = await createBulkInvoicesInDb(req.auth.schoolId, {
      section,
      feeHead,
      dueDate: req.body?.dueDate,
      amount,
      status: req.body?.status,
      skipExisting: req.body?.skipExisting !== false,
    });
    emitToSchool(req.auth.schoolId, { type: 'workspace:updated', resource: 'invoices' });
    res.status(201).json({
      createdCount: result.createdCount,
      skippedCount: result.skippedCount,
      snapshot: await getWorkspaceSnapshot(req.auth.schoolId, getEffectiveAuth(req)),
    });
  })
);

router.put(
  '/timetable',
  requireAuth,
  requireSchoolTenant,
  requireRoles('school_admin', 'admin'),
  asyncHandler(rejectSuspendedSchool),
  asyncHandler(async (req, res) => {
    const nextTimetable = req.body?.timetable;
    if (!nextTimetable || typeof nextTimetable !== 'object') {
      return res.status(400).json({ error: 'Timetable schedule payload is required.' });
    }
    await updateTimetableInDb(req.auth.schoolId, nextTimetable);
    emitToSchool(req.auth.schoolId, { type: 'workspace:updated', resource: 'timetable' });
    res.json(await getWorkspaceSnapshot(req.auth.schoolId, getEffectiveAuth(req)));
  })
);

router.post(
  '/timetable/reset',
  requireAuth,
  requireSchoolTenant,
  requireRoles('school_admin', 'admin'),
  asyncHandler(rejectSuspendedSchool),
  asyncHandler(async (req, res) => {
    await resetTimetableInDb(req.auth.schoolId);
    emitToSchool(req.auth.schoolId, { type: 'workspace:updated', resource: 'timetable' });
    res.json(await getWorkspaceSnapshot(req.auth.schoolId, getEffectiveAuth(req)));
  })
);

router.post(
  '/invoices/:id/submit-utr',
  requireAuth,
  requireSchoolTenant,
  requireRoles('parent'),
  asyncHandler(rejectSuspendedSchool),
  asyncHandler(async (req, res) => {
    const auth = getEffectiveAuth(req);
    const paymentRef = cleanString(req.body?.paymentRef, 60);
    if (paymentRef.length < 6) {
      return res.status(400).json({
        error: 'Enter a valid UPI / bank UTR reference (at least 6 characters).',
      });
    }
    const inv = await getInvoiceByIdInDb(req.auth.schoolId, req.params.id);
    if (!inv) {
      return res.status(404).json({ error: 'Fee challan not found.' });
    }
    const ownedSnap = await getWorkspaceSnapshot(req.auth.schoolId, auth);
    const ownsInvoice = (ownedSnap?.invoices || []).some((i) => i.id === inv.id);
    if (!ownsInvoice) {
      return res.status(403).json({ error: 'You can only submit payment references for your linked child.' });
    }
    if (inv.status === 'Paid') {
      return res.status(400).json({ error: 'This fee challan is already verified and Paid.' });
    }
    if (inv.status === 'Pending Verification') {
      return res.status(400).json({
        error: 'A UTR reference is already awaiting Accounts verification for this challan.',
      });
    }
    const submitted = await submitInvoicePaymentRefInDb(req.auth.schoolId, inv.id, paymentRef, {
      id: auth.userId || '',
      name: auth.name || 'Parent',
      role: auth.role,
    });
    if (!submitted) {
      return res.status(400).json({ error: 'Unable to submit UTR reference for this challan.' });
    }
    emitToSchool(req.auth.schoolId, { type: 'workspace:updated', resource: 'invoices' });
    res.json(await getWorkspaceSnapshot(req.auth.schoolId, auth));
  })
);

router.post(
  '/invoices/:id/remind',
  requireAuth,
  requireSchoolTenant,
  requireRoles('admin', 'finance'),
  asyncHandler(rejectSuspendedSchool),
  asyncHandler(async (req, res) => {
    await remindInvoiceInDb(req.auth.schoolId, req.params.id);
    emitToSchool(req.auth.schoolId, { type: 'workspace:updated', resource: 'invoices' });
    res.json(await getWorkspaceSnapshot(req.auth.schoolId, getEffectiveAuth(req)));
  })
);

router.post(
  '/invoices/remind-all',
  requireAuth,
  requireSchoolTenant,
  requireRoles('admin', 'finance'),
  asyncHandler(rejectSuspendedSchool),
  asyncHandler(async (req, res) => {
    await remindAllInvoicesInDb(req.auth.schoolId);
    emitToSchool(req.auth.schoolId, { type: 'workspace:updated', resource: 'invoices' });
    res.json(await getWorkspaceSnapshot(req.auth.schoolId, getEffectiveAuth(req)));
  })
);

async function approveInvoicePayment({ schoolId, invoiceId, requestedMode, requestedRef, auth }) {
  const existing = await getInvoiceByIdInDb(schoolId, invoiceId);
  if (!existing) return { error: 'Fee challan not found.', code: 404 };
  if (existing.status === 'Paid') {
    return { snapshot: await getWorkspaceSnapshot(schoolId, auth), alreadyPaid: true };
  }

  const allowedModes = ['UPI', 'Cash', 'Bank Transfer', 'Cheque'];
  const isRazorpayPending =
    existing.status === 'Pending Verification' && existing.paymentMode === 'Razorpay';
  const effectiveMode = isRazorpayPending
    ? 'Razorpay'
    : allowedModes.includes(requestedMode)
      ? requestedMode
      : 'UPI';
  const effectiveRef = requestedRef || existing.paymentRef || '';
  const approvedBy = auth.name || auth.role || 'Accounts Desk';

  await markInvoicePaidInDb(schoolId, existing.id, effectiveMode, effectiveRef, {
    id: auth.userId || '',
    name: approvedBy,
    role: auth.role,
  });

  const approvedTx = await markTransactionPaidByInvoice(schoolId, existing.id, {
    approvedBy,
    verifiedSource: isRazorpayPending ? 'accounts_approved_razorpay' : 'accounts_manual',
  });

  await emitPaymentVerified({
    schoolId,
    invoiceId: existing.id,
    invoiceCode: existing.invoiceCode || '',
    studentId: existing.studentId || '',
    studentName: existing.studentName || '',
    feeHead: existing.feeHead || 'Tuition Fee',
    hsnSac: existing.hsnSac || '9992',
    gstRate: Number(existing.gstRate ?? 0),
    taxExempt: existing.taxExempt !== false,
    amountINR: Number(existing.amount || 0),
    paymentId: approvedTx?.paymentId || effectiveRef || existing.invoiceCode || existing.id,
    orderId: approvedTx?.orderId || '',
    paymentLinkId: approvedTx?.paymentLinkId || '',
    paymentMode: effectiveMode,
    approvedBy,
    source: isRazorpayPending ? 'accounts_approved_razorpay' : 'accounts_approval',
  });

  emitToSchool(schoolId, { type: 'workspace:updated', resource: 'invoices' });
  return { snapshot: await getWorkspaceSnapshot(schoolId, auth) };
}

router.post(
  '/invoices/:id/approve',
  requireAuth,
  requireSchoolTenant,
  requireRoles('admin', 'finance'),
  asyncHandler(rejectSuspendedSchool),
  asyncHandler(async (req, res) => {
    const auth = getEffectiveAuth(req);
    const result = await approveInvoicePayment({
      schoolId: req.auth.schoolId,
      invoiceId: req.params.id,
      requestedMode: cleanString(req.body?.paymentMode, 24),
      requestedRef: cleanString(req.body?.paymentRef, 80),
      auth,
    });
    if (result.error) {
      return res.status(result.code || 400).json({ error: result.error });
    }
    res.json(result.snapshot);
  })
);

router.post(
  '/invoices/:id/pay',
  requireAuth,
  requireSchoolTenant,
  requireRoles('admin', 'finance'),
  asyncHandler(rejectSuspendedSchool),
  asyncHandler(async (req, res) => {
    const auth = getEffectiveAuth(req);
    const result = await approveInvoicePayment({
      schoolId: req.auth.schoolId,
      invoiceId: req.params.id,
      requestedMode: cleanString(req.body?.paymentMode, 24),
      requestedRef: cleanString(req.body?.paymentRef, 80),
      auth,
    });
    if (result.error) {
      return res.status(result.code || 400).json({ error: result.error });
    }
    res.json(result.snapshot);
  })
);

router.post(
  '/invoices/:id/reject-utr',
  requireAuth,
  requireSchoolTenant,
  requireRoles('admin', 'finance'),
  asyncHandler(rejectSuspendedSchool),
  asyncHandler(async (req, res) => {
    const auth = getEffectiveAuth(req);
    const reason = cleanString(req.body?.reason, 200);
    const updated = await rejectInvoiceUtrInDb(req.auth.schoolId, req.params.id, reason, {
      id: auth.userId || '',
      name: auth.name || auth.role,
      role: auth.role,
    });
    if (!updated) {
      return res.status(400).json({ error: 'Only invoices awaiting Accounts approval can be rejected.' });
    }
    await markTransactionRejectedByInvoice(req.auth.schoolId, req.params.id, {
      reason:
        reason ||
        'Payment submission could not be verified by Accounts Desk. Please verify and resubmit.',
      rejectedBy: auth.name || auth.role || 'Accounts Desk',
    });
    emitToSchool(req.auth.schoolId, { type: 'workspace:updated', resource: 'invoices' });
    res.json(await getWorkspaceSnapshot(req.auth.schoolId, auth));
  })
);

router.delete(
  '/invoices/:id',
  requireAuth,
  requireSchoolTenant,
  requireRoles('admin', 'finance'),
  asyncHandler(rejectSuspendedSchool),
  asyncHandler(async (req, res) => {
    const result = await deleteInvoiceInDb(req.auth.schoolId, req.params.id);
    if (result.error) {
      return res.status(result.code || 400).json({ error: result.error });
    }
    emitToSchool(req.auth.schoolId, { type: 'workspace:updated', resource: 'invoices' });
    res.json(await getWorkspaceSnapshot(req.auth.schoolId, getEffectiveAuth(req)));
  })
);

// ============================================================================
// ASSIGNMENTS & HOMEWORK WORKFLOWS
// ============================================================================

router.post(
  '/assignments',
  requireAuth,
  requireSchoolTenant,
  requireRoles('admin', 'faculty'),
  asyncHandler(rejectSuspendedSchool),
  asyncHandler(async (req, res) => {
    const auth = getEffectiveAuth(req);
    const section = cleanString(req.body?.section, 10);
    const subject = cleanString(req.body?.subject, 60);
    const title = cleanString(req.body?.title, 110);
    if (!['10b', '11a'].includes(section)) {
      return res.status(400).json({ error: 'Select a valid class section (X-B or XI-A).' });
    }
    if (!title || !subject) {
      return res.status(400).json({ error: 'Subject and homework title are required.' });
    }
    if (
      auth.role === 'faculty' &&
      (!Array.isArray(auth.assignedSections) || !auth.assignedSections.includes(section))
    ) {
      return res.status(403).json({
        error: 'You can only post assignments for your assigned class sections.',
      });
    }
    await createAssignmentInDb(req.auth.schoolId, {
      section,
      subject,
      title,
      instructions: req.body?.instructions,
      dueDate: req.body?.dueDate,
      maxMarks: req.body?.maxMarks,
      createdById: auth.userId,
      createdByName: auth.name,
    });
    emitToSchool(req.auth.schoolId, { type: 'workspace:updated', resource: 'assignments' });
    res.status(201).json(await getWorkspaceSnapshot(req.auth.schoolId, auth));
  })
);

router.post(
  '/assignments/:id/submit',
  requireAuth,
  requireSchoolTenant,
  requireRoles('student'),
  asyncHandler(rejectSuspendedSchool),
  asyncHandler(async (req, res) => {
    const auth = getEffectiveAuth(req);
    const text = cleanString(req.body?.text, 1000);
    if (text.length < 4) {
      return res.status(400).json({ error: 'Please write your answer or paste a submission link.' });
    }
    const assignment = await getAssignmentByIdInDb(req.auth.schoolId, req.params.id);
    if (!assignment) {
      return res.status(404).json({ error: 'Assignment not found.' });
    }
    const snap = await getWorkspaceSnapshot(req.auth.schoolId, auth);
    const student = snap?.students?.[0];
    if (!student) {
      return res.status(403).json({ error: 'No linked student profile found for this account.' });
    }
    const studentSection = normalizeSectionFromGrade(student.grade);
    if (assignment.section !== studentSection) {
      return res.status(403).json({ error: 'This assignment is not assigned to your class section.' });
    }
    const submitted = await submitAssignmentInDb(req.auth.schoolId, assignment.id, {
      studentId: student.id,
      studentName: student.name,
      text,
    });
    if (submitted?.error) {
      return res.status(submitted.code || 400).json({ error: submitted.error });
    }
    emitToSchool(req.auth.schoolId, { type: 'workspace:updated', resource: 'assignments' });
    res.json(await getWorkspaceSnapshot(req.auth.schoolId, auth));
  })
);

router.patch(
  '/assignments/:id/submissions/:studentId/grade',
  requireAuth,
  requireSchoolTenant,
  requireRoles('admin', 'faculty'),
  asyncHandler(rejectSuspendedSchool),
  asyncHandler(async (req, res) => {
    const auth = getEffectiveAuth(req);
    const assignment = await getAssignmentByIdInDb(req.auth.schoolId, req.params.id);
    if (!assignment) {
      return res.status(404).json({ error: 'Assignment not found.' });
    }
    if (
      auth.role === 'faculty' &&
      (!Array.isArray(auth.assignedSections) || !auth.assignedSections.includes(assignment.section))
    ) {
      return res.status(403).json({ error: 'You are not assigned to grade this class section.' });
    }
    const marks = Number(req.body?.marks);
    if (!Number.isFinite(marks) || marks < 0 || marks > (assignment.maxMarks || 100)) {
      return res.status(400).json({
        error: `Marks must be between 0 and ${assignment.maxMarks || 100}.`,
      });
    }
    const updated = await gradeAssignmentSubmissionInDb(
      req.auth.schoolId,
      assignment.id,
      req.params.studentId,
      { marks, feedback: req.body?.feedback }
    );
    if (!updated) {
      return res.status(404).json({ error: 'Student submission not found.' });
    }
    emitToSchool(req.auth.schoolId, { type: 'workspace:updated', resource: 'assignments' });
    res.json(await getWorkspaceSnapshot(req.auth.schoolId, auth));
  })
);

router.delete(
  '/assignments/:id',
  requireAuth,
  requireSchoolTenant,
  requireRoles('admin', 'faculty'),
  asyncHandler(rejectSuspendedSchool),
  asyncHandler(async (req, res) => {
    const auth = getEffectiveAuth(req);
    const target = await getAssignmentByIdInDb(req.auth.schoolId, req.params.id);
    if (!target) {
      return res.status(404).json({ error: 'Assignment not found.' });
    }
    if (auth.role === 'faculty' && target.createdById !== auth.userId) {
      if (
        !Array.isArray(auth.assignedSections) ||
        !auth.assignedSections.includes(target.section)
      ) {
        return res.status(403).json({ error: 'You can only remove assignments for your sections.' });
      }
    }
    await deleteAssignmentInDb(req.auth.schoolId, target.id);
    emitToSchool(req.auth.schoolId, { type: 'workspace:updated', resource: 'assignments' });
    res.json(await getWorkspaceSnapshot(req.auth.schoolId, auth));
  })
);

// ============================================================================
// LEAVE & EARLY-PICKUP GATE-PASS REQUESTS
// ============================================================================

router.post(
  '/leave-requests',
  requireAuth,
  requireSchoolTenant,
  requireRoles('school_admin', 'admin', 'faculty', 'finance', 'student', 'parent'),
  asyncHandler(rejectSuspendedSchool),
  asyncHandler(async (req, res) => {
    const auth = getEffectiveAuth(req);
    const dateRange = cleanString(req.body?.dateRange, 50);
    const reason = cleanString(req.body?.reason, 400);
    if (!dateRange || reason.length < 4) {
      return res.status(400).json({ error: 'Date/time window and a short reason are required.' });
    }

    if (auth.role === 'student' || auth.role === 'parent') {
      const snap = await getWorkspaceSnapshot(req.auth.schoolId, auth);
      const requestedStudentId = cleanString(req.body?.studentId, 40);
      const student =
        (requestedStudentId && snap?.students?.find((s) => s.id === requestedStudentId)) ||
        (auth.role === 'student' ? snap?.students?.[0] : null);
      if (!student) {
        return res.status(403).json({
          error: 'You can only submit leave requests for your own linked student record.',
        });
      }
      await createLeaveRequestInDb(req.auth.schoolId, {
        type: 'student',
        applicantId: auth.userId,
        applicantName: student.name,
        studentId: student.id,
        section: normalizeSectionFromGrade(student.grade),
        category: req.body?.category,
        dateRange,
        reason,
      });
      emitToSchool(req.auth.schoolId, { type: 'workspace:updated', resource: 'leaveRequests' });
      return res.status(201).json(await getWorkspaceSnapshot(req.auth.schoolId, auth));
    }

    // Staff roles (faculty, finance, admin, school_admin) submit staff leave under their own identity
    await createLeaveRequestInDb(req.auth.schoolId, {
      type: 'staff',
      applicantId: auth.userId,
      applicantName: auth.name,
      studentId: '',
      section: auth.assignedSections?.[0] || '',
      category: req.body?.category || 'Duty Leave',
      dateRange,
      reason,
    });
    emitToSchool(req.auth.schoolId, { type: 'workspace:updated', resource: 'leaveRequests' });
    return res.status(201).json(await getWorkspaceSnapshot(req.auth.schoolId, auth));
  })
);

router.patch(
  '/leave-requests/:id/decision',
  requireAuth,
  requireSchoolTenant,
  requireRoles('school_admin', 'admin', 'faculty'),
  asyncHandler(rejectSuspendedSchool),
  asyncHandler(async (req, res) => {
    const auth = getEffectiveAuth(req);
    const decision = cleanString(req.body?.status, 20);
    if (!['Approved', 'Declined'].includes(decision)) {
      return res.status(400).json({ error: 'Decision must be Approved or Declined.' });
    }
    const target = await getLeaveRequestByIdInDb(req.auth.schoolId, req.params.id);
    if (!target) {
      return res.status(404).json({ error: 'Leave request not found.' });
    }
    if (auth.role === 'faculty') {
      if (target.type !== 'student') {
        return res.status(403).json({
          error: 'Only Principal or School Admin can approve or decline staff leave requests.',
        });
      }
      if (
        !Array.isArray(auth.assignedSections) ||
        !target.section ||
        !auth.assignedSections.includes(target.section)
      ) {
        return res.status(403).json({
          error: 'You can only decide leave requests for students in your assigned sections.',
        });
      }
    }
    await decideLeaveRequestInDb(req.auth.schoolId, target.id, {
      status: decision,
      reviewedBy: auth.name,
      decisionNote: req.body?.decisionNote,
    });
    emitToSchool(req.auth.schoolId, { type: 'workspace:updated', resource: 'leaveRequests' });
    res.json(await getWorkspaceSnapshot(req.auth.schoolId, auth));
  })
);

router.delete(
  '/leave-requests/:id',
  requireAuth,
  requireSchoolTenant,
  requireRoles('school_admin', 'admin', 'faculty', 'finance', 'student', 'parent'),
  asyncHandler(rejectSuspendedSchool),
  asyncHandler(async (req, res) => {
    const auth = getEffectiveAuth(req);
    const target = await getLeaveRequestByIdInDb(req.auth.schoolId, req.params.id);
    if (!target) {
      return res.status(404).json({ error: 'Leave request not found.' });
    }
    const isAdminRole = auth.role === 'school_admin' || auth.role === 'admin';
    const isOwner = Boolean(auth.userId && target.applicantId === auth.userId);
    if (!isAdminRole && !(isOwner && target.status === 'Pending')) {
      return res.status(403).json({
        error: 'You can only withdraw your own pending leave requests.',
      });
    }
    await deleteLeaveRequestInDb(req.auth.schoolId, target.id);
    emitToSchool(req.auth.schoolId, { type: 'workspace:updated', resource: 'leaveRequests' });
    res.json(await getWorkspaceSnapshot(req.auth.schoolId, auth));
  })
);

// ============================================================================
// SCHOOL CIRCULARS & ANNOUNCEMENTS
// ============================================================================

router.post(
  '/notices',
  requireAuth,
  requireSchoolTenant,
  requireRoles('school_admin', 'admin', 'faculty', 'finance'),
  asyncHandler(rejectSuspendedSchool),
  asyncHandler(async (req, res) => {
    const auth = getEffectiveAuth(req);
    const title = cleanString(req.body?.title, 120);
    const body = cleanString(req.body?.body, 800);
    if (!title || body.length < 4) {
      return res.status(400).json({ error: 'Circular title and message are required.' });
    }

    let audience = cleanString(req.body?.audience, 20) || 'all';
    let section = cleanString(req.body?.section, 10) || 'all';
    if (!['all', 'staff', 'students', 'parents'].includes(audience)) audience = 'all';
    if (!['all', '10b', '11a'].includes(section)) section = 'all';

    if (auth.role === 'finance') {
      // Finance desk posts fee-due circulars to parents school-wide only
      audience = 'parents';
      section = 'all';
    } else if (auth.role === 'faculty') {
      if (audience === 'staff') {
        return res.status(403).json({ error: 'Teachers cannot publish staff-wide administrative memos.' });
      }
      if (!Array.isArray(auth.assignedSections) || auth.assignedSections.length === 0) {
        return res.status(403).json({ error: 'No class sections are assigned to your account yet.' });
      }
      if (section !== 'all' && !auth.assignedSections.includes(section)) {
        return res.status(403).json({ error: 'You can only post circulars to your assigned sections.' });
      }
      if (section === 'all') {
        section = auth.assignedSections[0];
      }
    }

    await createNoticeInDb(req.auth.schoolId, {
      title,
      body,
      audience,
      section,
      priority: req.body?.priority,
      authorId: auth.userId,
      authorName: auth.name,
      authorRole: auth.role,
    });
    emitToSchool(req.auth.schoolId, { type: 'workspace:updated', resource: 'notices' });
    res.status(201).json(await getWorkspaceSnapshot(req.auth.schoolId, auth));
  })
);

router.delete(
  '/notices/:id',
  requireAuth,
  requireSchoolTenant,
  requireRoles('school_admin', 'admin', 'faculty', 'finance'),
  asyncHandler(rejectSuspendedSchool),
  asyncHandler(async (req, res) => {
    const auth = getEffectiveAuth(req);
    const target = await getNoticeByIdInDb(req.auth.schoolId, req.params.id);
    if (!target) {
      return res.status(404).json({ error: 'Circular not found.' });
    }
    const canDelete =
      auth.role === 'school_admin' ||
      auth.role === 'admin' ||
      target.authorId === auth.userId;
    if (!canDelete) {
      return res.status(403).json({ error: 'You can only remove circulars that you published.' });
    }
    await deleteNoticeInDb(req.auth.schoolId, target.id);
    emitToSchool(req.auth.schoolId, { type: 'workspace:updated', resource: 'notices' });
    res.json(await getWorkspaceSnapshot(req.auth.schoolId, auth));
  })
);

router.post(
  '/care',
  requireAuth,
  requireSchoolTenant,
  requireRoles('school_admin', 'admin', 'faculty', 'finance'),
  asyncHandler(rejectSuspendedSchool),
  asyncHandler(async (req, res) => {
    const title = cleanString(req.body?.title, 120);
    if (!title) {
      return res.status(400).json({ error: 'Care entry title is required.' });
    }
    const school = await getSchoolRecord(req.auth.schoolId);
    await addCareItemInDb(req.auth.schoolId, {
      category: req.body?.category,
      title,
      subtitle: req.body?.subtitle,
      campusName: school?.name,
      status: req.body?.status,
    });
    emitToSchool(req.auth.schoolId, { type: 'workspace:updated', resource: 'care' });
    res.status(201).json(await getWorkspaceSnapshot(req.auth.schoolId, getEffectiveAuth(req)));
  })
);

router.patch(
  '/care/:id/status',
  requireAuth,
  requireSchoolTenant,
  requireRoles('school_admin', 'admin', 'faculty', 'finance'),
  asyncHandler(rejectSuspendedSchool),
  asyncHandler(async (req, res) => {
    const status = cleanString(req.body?.status, 24);
    if (!['On Schedule', 'Cleared', 'Open', 'Verified'].includes(status)) {
      return res.status(400).json({ error: 'Select a valid status.' });
    }
    const updated = await updateCareItemStatusInDb(req.auth.schoolId, req.params.id, status);
    if (!updated) {
      return res.status(404).json({ error: 'Care entry not found.' });
    }
    emitToSchool(req.auth.schoolId, { type: 'workspace:updated', resource: 'care' });
    res.json(await getWorkspaceSnapshot(req.auth.schoolId, getEffectiveAuth(req)));
  })
);

router.delete(
  '/care/:id',
  requireAuth,
  requireSchoolTenant,
  requireRoles('school_admin', 'admin', 'faculty', 'finance'),
  asyncHandler(rejectSuspendedSchool),
  asyncHandler(async (req, res) => {
    const deleted = await deleteCareItemInDb(req.auth.schoolId, req.params.id);
    if (!deleted) {
      return res.status(404).json({ error: 'Care entry not found.' });
    }
    emitToSchool(req.auth.schoolId, { type: 'workspace:updated', resource: 'care' });
    res.json(await getWorkspaceSnapshot(req.auth.schoolId, getEffectiveAuth(req)));
  })
);

// ============================================================================
// TENANT-ISOLATED INTERNAL SCHOOL MESSAGING (REST + WEBSOCKET BROADCAST)
// ============================================================================

router.get(
  '/messages/contacts',
  requireAuth,
  requireSchoolTenant,
  asyncHandler(rejectSuspendedSchool),
  asyncHandler(async (req, res) => {
    const auth = getEffectiveAuth(req);
    const contacts = await getAllowedMessageContactsInDb(req.auth.schoolId, auth);
    const onlineSet = new Set(getOnlineUserIdsForSchool(req.auth.schoolId));
    res.json({
      contacts: contacts.map((c) => ({ ...c, online: onlineSet.has(c.id) })),
    });
  })
);

router.get(
  '/messages/conversations',
  requireAuth,
  requireSchoolTenant,
  asyncHandler(rejectSuspendedSchool),
  asyncHandler(async (req, res) => {
    const auth = getEffectiveAuth(req);
    const conversations = await listConversationsForUserInDb(req.auth.schoolId, auth.userId);
    const onlineUserIds = getOnlineUserIdsForSchool(req.auth.schoolId);
    res.json({ conversations, onlineUserIds });
  })
);

router.get(
  '/messages/conversations/:conversationId',
  requireAuth,
  requireSchoolTenant,
  asyncHandler(rejectSuspendedSchool),
  asyncHandler(async (req, res) => {
    const auth = getEffectiveAuth(req);
    const result = await getConversationMessagesInDb(
      req.auth.schoolId,
      req.params.conversationId,
      auth.userId
    );
    if (result.error) {
      return res.status(result.code || 400).json({ error: result.error });
    }
    res.json(result);
  })
);

router.post(
  '/messages/conversations',
  requireAuth,
  requireSchoolTenant,
  asyncHandler(rejectSuspendedSchool),
  asyncHandler(async (req, res) => {
    const auth = getEffectiveAuth(req);
    const result = await createOrFindConversationInDb(req.auth.schoolId, auth, req.body || {});
    if (result.error) {
      return res.status(result.code || 400).json({ error: result.error });
    }
    const conversations = await listConversationsForUserInDb(req.auth.schoolId, auth.userId);
    res.status(result.existed ? 200 : 201).json({
      conversation: result.conversation,
      existed: result.existed,
      conversations,
    });
  })
);

router.post(
  '/messages/conversations/:conversationId/messages',
  requireAuth,
  requireSchoolTenant,
  asyncHandler(rejectSuspendedSchool),
  asyncHandler(async (req, res) => {
    const auth = getEffectiveAuth(req);
    const result = await createMessageInDb(
      req.auth.schoolId,
      req.params.conversationId,
      auth,
      {
        body: req.body?.body,
        clientMsgId: req.body?.clientMsgId,
      }
    );
    if (result.error) {
      return res.status(result.code || 400).json({ error: result.error });
    }
    if (!result.duplicate) {
      emitToSchoolParticipants(req.auth.schoolId, result.conversation.participantIds, {
        type: 'message:created',
        conversationId: result.conversation.id,
        message: result.message,
      });
    }
    res.status(result.duplicate ? 200 : 201).json({
      message: result.message,
      duplicate: result.duplicate,
    });
  })
);

router.post(
  '/messages/conversations/:conversationId/read',
  requireAuth,
  requireSchoolTenant,
  asyncHandler(rejectSuspendedSchool),
  asyncHandler(async (req, res) => {
    const auth = getEffectiveAuth(req);
    const result = await markConversationReadInDb(
      req.auth.schoolId,
      req.params.conversationId,
      auth.userId
    );
    if (result.error) {
      return res.status(result.code || 400).json({ error: result.error });
    }
    emitToSchoolParticipants(req.auth.schoolId, result.conversation.participantIds, {
      type: 'conversation:read',
      conversationId: result.conversation.id,
      userId: auth.userId,
    });
    res.json({ ok: true });
  })
);

router.put(
  '/settings',
  requireAuth,
  requireSchoolTenant,
  requireRoles('school_admin', 'admin'),
  asyncHandler(rejectSuspendedSchool),
  asyncHandler(async (req, res) => {
    await updateSettingsInDb(req.auth.schoolId, req.body || {});
    emitToSchool(req.auth.schoolId, { type: 'workspace:updated', resource: 'settings' });
    res.json(await getWorkspaceSnapshot(req.auth.schoolId, getEffectiveAuth(req)));
  })
);

router.post(
  '/parent/pay-lab-fee',
  requireAuth,
  requireSchoolTenant,
  requireRoles('parent'),
  asyncHandler(rejectSuspendedSchool),
  asyncHandler(async (req, res) => {
    const auth = getEffectiveAuth(req);
    const linked = Array.isArray(auth.linkedStudentIds) ? auth.linkedStudentIds : [];
    const targetId = cleanString(req.body?.studentId, 40) || linked[0] || '';
    if (!targetId || !linked.includes(targetId)) {
      return res.status(403).json({ error: 'You can only pay fees for your linked child.' });
    }
    await payParentLabFeeInDb(req.auth.schoolId, targetId, auth);
    emitToSchool(req.auth.schoolId, { type: 'workspace:updated', resource: 'invoices' });
    res.json(await getWorkspaceSnapshot(req.auth.schoolId, auth));
  })
);

router.post(
  '/parent/sign-slip',
  requireAuth,
  requireSchoolTenant,
  requireRoles('parent'),
  asyncHandler(rejectSuspendedSchool),
  asyncHandler(async (req, res) => {
    const auth = getEffectiveAuth(req);
    const linked = Array.isArray(auth.linkedStudentIds) ? auth.linkedStudentIds : [];
    const targetId = cleanString(req.body?.studentId, 40) || linked[0] || '';
    if (!targetId || !linked.includes(targetId)) {
      return res.status(403).json({ error: 'You can only sign slips for your linked child.' });
    }
    await signParentSlipInDb(req.auth.schoolId, targetId, auth);
    emitToSchool(req.auth.schoolId, { type: 'workspace:updated', resource: 'students' });
    res.json(await getWorkspaceSnapshot(req.auth.schoolId, auth));
  })
);

router.post(
  '/workspace/reset',
  requireAuth,
  requireSchoolTenant,
  requireRoles('school_admin', 'admin'),
  asyncHandler(rejectSuspendedSchool),
  asyncHandler(async (req, res) => {
    if (process.env.NODE_ENV === 'production' && process.env.ALLOW_WORKSPACE_RESET !== 'true') {
      return res.status(403).json({
        error: 'Workspace reset is disabled in production to protect live school records.',
      });
    }
    await resetWorkspaceInDb(req.auth.schoolId);
    emitToSchool(req.auth.schoolId, { type: 'workspace:updated', resource: 'all' });
    res.json(await getWorkspaceSnapshot(req.auth.schoolId, getEffectiveAuth(req)));
  })
);

export default router;

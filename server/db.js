import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';
import {
  AssignmentModel,
  CareItemModel,
  ConversationModel,
  FeeInvoiceModel,
  GradebookEntryModel,
  LeaveRequestModel,
  MessageModel,
  NoticeModel,
  RollStudentModel,
  SchoolModel,
  SchoolUserModel,
  StudentModel,
  TriageItemModel,
} from './models/CampusModels.js';
import {
  DEFAULT_SETTINGS,
  SEED_ASSIGNMENTS,
  SEED_CARE_ITEMS,
  SEED_CONVERSATIONS,
  SEED_GRADEBOOK_ENTRIES,
  SEED_INVOICES,
  SEED_LEAVE_REQUESTS,
  SEED_MESSAGES,
  SEED_NOTICES,
  SEED_ROLL_STUDENTS,
  SEED_SCHOOLS,
  SEED_STUDENTS,
  SEED_TRIAGE_ITEMS,
  SEED_USERS,
} from './seedData.js';

const DATA_DIR = path.resolve(process.cwd(), '.data');
const LOCAL_STORE_FILE = path.join(DATA_DIR, 'campuscare-store.json');

let dbMode = 'local-store';
let localState = null;

function createDefaultLocalState() {
  return {
    version: 6,
    schools: structuredClone(SEED_SCHOOLS),
    users: structuredClone(SEED_USERS),
    triageItems: structuredClone(SEED_TRIAGE_ITEMS),
    students: structuredClone(SEED_STUDENTS),
    rollStudents: structuredClone(SEED_ROLL_STUDENTS),
    gradebookEntries: structuredClone(SEED_GRADEBOOK_ENTRIES),
    invoices: structuredClone(SEED_INVOICES),
    assignments: structuredClone(SEED_ASSIGNMENTS),
    leaveRequests: structuredClone(SEED_LEAVE_REQUESTS),
    notices: structuredClone(SEED_NOTICES),
    careItems: structuredClone(SEED_CARE_ITEMS),
    conversations: structuredClone(SEED_CONVERSATIONS),
    messages: structuredClone(SEED_MESSAGES),
  };
}

function loadLocalStore() {
  try {
    if (fs.existsSync(LOCAL_STORE_FILE)) {
      const raw = fs.readFileSync(LOCAL_STORE_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      if (
        parsed &&
        parsed.version === 6 &&
        Array.isArray(parsed.schools) &&
        parsed.schools.length > 0 &&
        Array.isArray(parsed.users)
      ) {
        return { ...createDefaultLocalState(), ...parsed };
      }
    }
  } catch {
    // Recreate clean multi-school v6 defaults if file is missing or legacy
  }
  return createDefaultLocalState();
}

function persistLocalStore() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(LOCAL_STORE_FILE, JSON.stringify(localState, null, 2), 'utf8');
  } catch {
    // Ignore write failures on read-only fs
  }
}

export function computeCbseGrade(avg) {
  if (avg >= 91) return 'A1';
  if (avg >= 81) return 'A2';
  if (avg >= 71) return 'B1';
  if (avg >= 61) return 'B2';
  if (avg >= 51) return 'C1';
  if (avg >= 41) return 'C2';
  return 'D';
}

export function cleanString(val, maxLen = 200) {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function slugifySchoolId(name) {
  const base = cleanString(name, 80)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 42);
  return base.length >= 3 ? base : `school-${Date.now()}`;
}

async function seedMongoIfEmpty() {
  if ((await SchoolModel.countDocuments()) === 0) {
    await SchoolModel.insertMany(SEED_SCHOOLS);
  }
  if ((await SchoolUserModel.countDocuments()) === 0) {
    await SchoolUserModel.insertMany(SEED_USERS);
  }
  if ((await TriageItemModel.countDocuments()) === 0) {
    await TriageItemModel.insertMany(SEED_TRIAGE_ITEMS);
  }
  if ((await StudentModel.countDocuments()) === 0) {
    await StudentModel.insertMany(SEED_STUDENTS);
  }
  if ((await RollStudentModel.countDocuments()) === 0) {
    await RollStudentModel.insertMany(SEED_ROLL_STUDENTS);
  }
  if ((await GradebookEntryModel.countDocuments()) === 0) {
    await GradebookEntryModel.insertMany(SEED_GRADEBOOK_ENTRIES);
  }
  if ((await FeeInvoiceModel.countDocuments()) === 0) {
    await FeeInvoiceModel.insertMany(SEED_INVOICES);
  }
  if ((await AssignmentModel.countDocuments()) === 0) {
    await AssignmentModel.insertMany(SEED_ASSIGNMENTS);
  }
  if ((await LeaveRequestModel.countDocuments()) === 0) {
    await LeaveRequestModel.insertMany(SEED_LEAVE_REQUESTS);
  }
  if ((await NoticeModel.countDocuments()) === 0) {
    await NoticeModel.insertMany(SEED_NOTICES);
  }
  if ((await CareItemModel.countDocuments()) === 0) {
    await CareItemModel.insertMany(SEED_CARE_ITEMS);
  }
  if ((await ConversationModel.countDocuments()) === 0) {
    await ConversationModel.insertMany(SEED_CONVERSATIONS);
  }
  if ((await MessageModel.countDocuments()) === 0) {
    await MessageModel.insertMany(SEED_MESSAGES);
  }
}

export async function initDatabase() {
  mongoose.set('sanitizeFilter', true);
  const mongoUri = process.env.MONGODB_URI ? process.env.MONGODB_URI.trim() : '';

  if (mongoUri) {
    try {
      await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 5000 });
      await seedMongoIfEmpty();
      dbMode = 'mongodb';
      console.log('[CampusCare] Connected to MongoDB via Mongoose (Multi-School Tenant Mode).');
      return dbMode;
    } catch (err) {
      console.warn(
        '[CampusCare] MongoDB connection unavailable, using server-side local store:',
        err.message
      );
    }
  }

  localState = loadLocalStore();
  persistLocalStore();
  dbMode = 'local-store';
  console.log('[CampusCare] Running multi-school store locally (set MONGODB_URI for MongoDB).');
  return dbMode;
}

export function getDbMode() {
  return dbMode;
}

const DEFAULT_BRANDING = {
  primaryColor: '#143C33',
  accentColor: '#B44318',
  surfaceTone: 'parchment',
  logoUrl: 'preset:chinar',
  tagline: 'Academic Excellence & Student Care',
};

const DEFAULT_BILLING = {
  planType: 'subscription',
  billingCycle: 'annual',
  planTier: 'Growth',
  amountINR: 96000,
  status: 'Active',
  renewalDate: 'Oct 2027',
  seatLimit: 1500,
};

function sanitizeHexColor(val, fallback) {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  return /^#[0-9A-Fa-f]{6}$/.test(trimmed) ? trimmed.toUpperCase() : fallback;
}

function sanitizeLogoUrl(val, fallback = 'preset:chinar') {
  if (typeof val !== 'string' || !val.trim()) return fallback;
  const trimmed = val.trim();
  if (/^preset:(chinar|crest|lotus|book|compass)$/.test(trimmed)) {
    return trimmed;
  }
  if (/^https:\/\/[^\s<>"']{4,280}$/i.test(trimmed)) {
    return trimmed;
  }
  // Safe raster Data URLs only (reject SVG to prevent embedded scripts)
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]{16,320000}$/.test(trimmed)) {
    return trimmed;
  }
  return fallback;
}

function sanitizeBranding(input = {}, current = {}) {
  const base = { ...DEFAULT_BRANDING, ...current };
  return {
    primaryColor: sanitizeHexColor(input.primaryColor, base.primaryColor),
    accentColor: sanitizeHexColor(input.accentColor, base.accentColor),
    surfaceTone: ['parchment', 'crisp', 'ivory'].includes(input.surfaceTone)
      ? input.surfaceTone
      : base.surfaceTone,
    logoUrl: sanitizeLogoUrl(input.logoUrl, base.logoUrl),
    tagline: cleanString(input.tagline, 100) || base.tagline,
  };
}

function sanitizeBilling(input = {}, current = {}) {
  const base = { ...DEFAULT_BILLING, ...current };
  const planType = ['subscription', 'one_time'].includes(input.planType)
    ? input.planType
    : base.planType;
  const billingCycle =
    planType === 'one_time'
      ? 'one_time'
      : ['monthly', 'annual'].includes(input.billingCycle)
        ? input.billingCycle
        : base.billingCycle === 'one_time'
          ? 'annual'
          : base.billingCycle;
  const planTier = ['Starter', 'Growth', 'Enterprise'].includes(input.planTier)
    ? input.planTier
    : base.planTier;
  const amountRaw = Number(input.amountINR);
  const amountINR = Number.isFinite(amountRaw) && amountRaw >= 0 ? Math.round(amountRaw) : base.amountINR;
  const seatRaw = Number(input.seatLimit);
  const seatLimit = Number.isFinite(seatRaw) && seatRaw >= 50 ? Math.round(seatRaw) : base.seatLimit;
  const status = ['Active', 'Trial', 'Pending', 'Suspended'].includes(input.status)
    ? input.status
    : base.status;
  const renewalDate =
    planType === 'one_time'
      ? cleanString(input.renewalDate, 40) || 'Perpetual License'
      : cleanString(input.renewalDate, 40) || base.renewalDate;

  return {
    planType,
    billingCycle,
    planTier,
    amountINR,
    status,
    renewalDate,
    seatLimit,
  };
}

function getProtectedRolesMap(schoolDoc, envPasscode) {
  const rp = schoolDoc?.rolePasscodes || {};
  return {
    school_admin: Boolean(rp.school_admin),
    admin: Boolean(rp.admin || schoolDoc?.adminPasscodeHash || envPasscode),
    faculty: Boolean(rp.faculty),
    finance: Boolean(rp.finance),
    student: Boolean(rp.student),
    parent: Boolean(rp.parent),
  };
}

function stripMongoFields(doc) {
  if (!doc) return doc;
  const { _id, __v, createdAt, updatedAt, adminPasscodeHash, rolePasscodes, ...rest } = doc;
  return rest;
}

function formatSchoolPublicSummary(schoolDoc, envPasscode) {
  const protectedRoles = getProtectedRolesMap(schoolDoc, envPasscode);
  return {
    id: schoolDoc.id,
    code: schoolDoc.code,
    name: schoolDoc.name,
    shortName: schoolDoc.shortName,
    district: schoolDoc.district,
    board: schoolDoc.board,
    grades: schoolDoc.grades,
    status: schoolDoc.billing?.status || schoolDoc.status || 'Active',
    branding: sanitizeBranding(schoolDoc.branding, {}),
    protectedRoles,
    adminProtected: protectedRoles.admin,
    needsAdminClaim: !protectedRoles.admin,
  };
}

export async function getSchoolsDirectory() {
  const envPasscode = process.env.ADMIN_PASSCODE ? process.env.ADMIN_PASSCODE.trim() : '';
  if (dbMode === 'mongodb') {
    const docs = await SchoolModel.find().sort({ createdAt: 1 }).lean();
    return docs.map((d) => formatSchoolPublicSummary(d, envPasscode));
  }
  return localState.schools.map((d) => formatSchoolPublicSummary(d, envPasscode));
}

export async function getSchoolRecord(schoolId) {
  const safeId = cleanString(schoolId, 60);
  if (!safeId) return null;
  if (dbMode === 'mongodb') {
    return SchoolModel.findOne({ id: safeId }).lean();
  }
  return localState.schools.find((s) => s.id === safeId) || null;
}

export function getPlatformAuthInfo() {
  const platformPasscode =
    process.env.PLATFORM_PASSCODE && process.env.PLATFORM_PASSCODE.trim()
      ? process.env.PLATFORM_PASSCODE.trim()
      : '';
  return {
    protected: Boolean(platformPasscode),
    passcode: platformPasscode,
  };
}

export async function getRoleAuthInfo(schoolId, role) {
  const envPasscode = process.env.ADMIN_PASSCODE ? process.env.ADMIN_PASSCODE.trim() : '';
  const school = await getSchoolRecord(schoolId);
  if (!school) return null;

  const rp = school.rolePasscodes || {};
  const roleHash =
    role === 'admin' ? rp.admin || school.adminPasscodeHash || '' : rp[role] || '';
  const envApplies = role === 'admin' && Boolean(envPasscode) && !roleHash;

  return {
    schoolId: school.id,
    role,
    suspended: (school.billing?.status || school.status) === 'Suspended',
    roleHash,
    envConfigured: envApplies,
    envPasscode: envApplies ? envPasscode : '',
    hasLock: Boolean(roleHash || envApplies),
    protectedRoles: getProtectedRolesMap(school, envPasscode),
  };
}

export async function getAdminAuthInfo(schoolId) {
  const info = await getRoleAuthInfo(schoolId, 'admin');
  if (!info) return null;
  return {
    schoolId: info.schoolId,
    envConfigured: info.envConfigured,
    envPasscode: info.envPasscode,
    adminPasscodeHash: info.roleHash,
    hasCustomAdminLock: info.hasLock,
    protectedRoles: info.protectedRoles,
  };
}

export async function updateSchoolRolePasscodeInDb(schoolId, targetRole, hash) {
  const safeId = cleanString(schoolId, 60);
  const allowedRoles = ['school_admin', 'admin', 'faculty', 'finance', 'student', 'parent'];
  if (!allowedRoles.includes(targetRole)) return null;

  if (dbMode === 'mongodb') {
    const updateFields = { [`rolePasscodes.${targetRole}`]: hash || '' };
    if (targetRole === 'admin') {
      updateFields.adminPasscodeHash = hash || '';
    }
    await SchoolModel.updateOne({ id: safeId }, { $set: updateFields });
    return getWorkspaceSnapshot(safeId);
  }

  localState.schools = localState.schools.map((s) => {
    if (s.id !== safeId) return s;
    return {
      ...s,
      adminPasscodeHash: targetRole === 'admin' ? hash || '' : s.adminPasscodeHash || '',
      rolePasscodes: {
        ...(s.rolePasscodes || {}),
        [targetRole]: hash || '',
      },
    };
  });
  persistLocalStore();
  return getWorkspaceSnapshot(safeId);
}

export async function setClaimedAdminHash(schoolId, hash) {
  return updateSchoolRolePasscodeInDb(schoolId, 'admin', hash);
}

function formatUserPublic(userDoc) {
  if (!userDoc) return null;
  return {
    id: userDoc.id,
    schoolId: userDoc.schoolId,
    email: userDoc.email,
    name: userDoc.name,
    role: userDoc.role,
    title: userDoc.title || '',
    linkedStudentIds: Array.isArray(userDoc.linkedStudentIds) ? userDoc.linkedStudentIds : [],
    assignedSections: Array.isArray(userDoc.assignedSections) ? userDoc.assignedSections : [],
    status: userDoc.status || 'Active',
    hasPassword: Boolean(userDoc.passwordHash),
  };
}

export async function findSchoolUserByEmail(schoolId, email) {
  const safeSchoolId = cleanString(schoolId, 60);
  const safeEmail = cleanString(email, 120).toLowerCase();
  if (!safeSchoolId || !safeEmail) return null;
  if (dbMode === 'mongodb') {
    return SchoolUserModel.findOne({ schoolId: safeSchoolId, email: safeEmail }).lean();
  }
  return (
    localState.users.find(
      (u) => u.schoolId === safeSchoolId && u.email.toLowerCase() === safeEmail
    ) || null
  );
}

export async function findSchoolUserById(schoolId, userId) {
  const safeSchoolId = cleanString(schoolId, 60);
  const safeUserId = cleanString(userId, 64);
  if (!safeSchoolId || !safeUserId) return null;
  if (dbMode === 'mongodb') {
    return SchoolUserModel.findOne({ schoolId: safeSchoolId, id: safeUserId }).lean();
  }
  return (
    localState.users.find((u) => u.schoolId === safeSchoolId && u.id === safeUserId) || null
  );
}

export async function getSchoolUsersPublic(schoolId) {
  const safeSchoolId = cleanString(schoolId, 60);
  if (dbMode === 'mongodb') {
    const docs = await SchoolUserModel.find({ schoolId: safeSchoolId })
      .sort({ role: 1, name: 1 })
      .lean();
    return docs.map(formatUserPublic);
  }
  return localState.users
    .filter((u) => u.schoolId === safeSchoolId)
    .map(formatUserPublic);
}

export async function setSchoolUserPasswordHash(schoolId, userId, passwordHash) {
  const safeSchoolId = cleanString(schoolId, 60);
  const safeUserId = cleanString(userId, 64);
  if (dbMode === 'mongodb') {
    await SchoolUserModel.updateOne(
      { schoolId: safeSchoolId, id: safeUserId },
      { $set: { passwordHash: passwordHash || '' } }
    );
    return findSchoolUserById(safeSchoolId, safeUserId);
  }
  localState.users = localState.users.map((u) =>
    u.schoolId === safeSchoolId && u.id === safeUserId
      ? { ...u, passwordHash: passwordHash || '' }
      : u
  );
  persistLocalStore();
  return findSchoolUserById(safeSchoolId, safeUserId);
}

export async function createSchoolUserInDb(schoolId, input, passwordHash = '') {
  const safeSchoolId = cleanString(schoolId, 60);
  const email = cleanString(input.email, 120).toLowerCase();
  const name = cleanString(input.name, 90);
  const role = cleanString(input.role, 24);
  const allowedRoles = ['school_admin', 'admin', 'faculty', 'finance', 'student', 'parent'];
  if (!safeSchoolId || !email || !name || !allowedRoles.includes(role)) {
    return { error: 'Valid name, email, and role are required.' };
  }

  const existing = await findSchoolUserByEmail(safeSchoolId, email);
  if (existing) {
    return { error: 'An account with this email already exists in this school.' };
  }

  const linkedStudentIds = Array.isArray(input.linkedStudentIds)
    ? input.linkedStudentIds
        .map((id) => cleanString(String(id), 40))
        .filter(Boolean)
        .slice(0, 10)
    : [];
  const assignedSections = Array.isArray(input.assignedSections)
    ? input.assignedSections.filter((sec) => sec === '10b' || sec === '11a').slice(0, 10)
    : [];

  const title = cleanString(input.title, 100) || (
    role === 'student'
      ? `Student${linkedStudentIds[0] ? ` · ${linkedStudentIds[0]}` : ''}`
      : role === 'parent'
        ? `Parent${linkedStudentIds[0] ? ` · ${linkedStudentIds[0]}` : ''}`
        : role.replace('_', ' ')
  );

  const newUser = {
    schoolId: safeSchoolId,
    id: `u-${safeSchoolId.slice(0, 6)}-${Date.now()}-${Math.floor(Math.random() * 900 + 100)}`,
    email,
    name,
    role,
    title,
    passwordHash: passwordHash || '',
    linkedStudentIds,
    assignedSections,
    status: input.status === 'Disabled' ? 'Disabled' : 'Active',
  };

  if (dbMode === 'mongodb') {
    await SchoolUserModel.create(newUser);
    return { user: formatUserPublic(newUser) };
  }
  localState.users = [...localState.users, newUser];
  persistLocalStore();
  return { user: formatUserPublic(newUser) };
}

export async function updateSchoolUserInDb(schoolId, userId, input = {}) {
  const safeSchoolId = cleanString(schoolId, 60);
  const safeUserId = cleanString(userId, 64);
  const existing = await findSchoolUserById(safeSchoolId, safeUserId);
  if (!existing) return { error: 'User account not found in this school.' };

  const allowedRoles = ['school_admin', 'admin', 'faculty', 'finance', 'student', 'parent'];
  const nextRole = allowedRoles.includes(input.role) ? input.role : existing.role;
  const nextName = cleanString(input.name, 90) || existing.name;
  const nextTitle =
    typeof input.title === 'string' ? cleanString(input.title, 100) : existing.title || '';
  const nextLinkedIds = Array.isArray(input.linkedStudentIds)
    ? input.linkedStudentIds
        .map((id) => cleanString(String(id), 40))
        .filter(Boolean)
        .slice(0, 10)
    : existing.linkedStudentIds || [];
  const nextSections = Array.isArray(input.assignedSections)
    ? input.assignedSections.filter((sec) => sec === '10b' || sec === '11a').slice(0, 10)
    : existing.assignedSections || [];

  const updateSet = {
    name: nextName,
    role: nextRole,
    title: nextTitle,
    linkedStudentIds: nextRole === 'student' || nextRole === 'parent' ? nextLinkedIds : [],
    assignedSections: nextRole === 'faculty' ? nextSections : [],
  };

  if (dbMode === 'mongodb') {
    await SchoolUserModel.updateOne({ schoolId: safeSchoolId, id: safeUserId }, { $set: updateSet });
    return { user: formatUserPublic(await findSchoolUserById(safeSchoolId, safeUserId)) };
  }
  localState.users = localState.users.map((u) =>
    u.schoolId === safeSchoolId && u.id === safeUserId ? { ...u, ...updateSet } : u
  );
  persistLocalStore();
  return { user: formatUserPublic(await findSchoolUserById(safeSchoolId, safeUserId)) };
}

export async function updateSchoolUserStatusInDb(schoolId, userId, status) {
  const safeSchoolId = cleanString(schoolId, 60);
  const safeUserId = cleanString(userId, 64);
  const safeStatus = status === 'Disabled' ? 'Disabled' : 'Active';
  if (dbMode === 'mongodb') {
    await SchoolUserModel.updateOne(
      { schoolId: safeSchoolId, id: safeUserId },
      { $set: { status: safeStatus } }
    );
    return formatUserPublic(await findSchoolUserById(safeSchoolId, safeUserId));
  }
  localState.users = localState.users.map((u) =>
    u.schoolId === safeSchoolId && u.id === safeUserId ? { ...u, status: safeStatus } : u
  );
  persistLocalStore();
  return formatUserPublic(await findSchoolUserById(safeSchoolId, safeUserId));
}

export async function deleteSchoolUserInDb(schoolId, userId) {
  const safeSchoolId = cleanString(schoolId, 60);
  const safeUserId = cleanString(userId, 64);
  if (dbMode === 'mongodb') {
    const result = await SchoolUserModel.deleteOne({ schoolId: safeSchoolId, id: safeUserId });
    return result.deletedCount > 0;
  }
  const before = localState.users.length;
  localState.users = localState.users.filter(
    (u) => !(u.schoolId === safeSchoolId && u.id === safeUserId)
  );
  persistLocalStore();
  return localState.users.length < before;
}

export async function getPlatformOverviewInDb() {
  const envPasscode = process.env.ADMIN_PASSCODE ? process.env.ADMIN_PASSCODE.trim() : '';
  const allSchools =
    dbMode === 'mongodb'
      ? await SchoolModel.find().sort({ createdAt: 1 }).lean()
      : localState.schools;

  const schools = allSchools.map((s) => {
    const billing = sanitizeBilling(s.billing, {});
    const branding = sanitizeBranding(s.branding, {});
    return {
      id: s.id,
      code: s.code,
      name: s.name,
      shortName: s.shortName,
      district: s.district,
      board: s.board,
      grades: s.grades,
      status: billing.status,
      principalName: s.principalName,
      principalEmail: s.principalEmail,
      schoolAdminName: s.schoolAdminName || 'School Admin Desk',
      schoolAdminEmail: s.schoolAdminEmail || `admin@${s.id.slice(0, 12)}.edu.in`,
      facultyName: s.facultyName,
      financeName: s.financeName,
      branding,
      billing,
      protectedRoles: getProtectedRolesMap(s, envPasscode),
      baselineStudentCount: s.baselineStudentCount || 0,
    };
  });

  const activeSchools = schools.filter((s) => s.billing.status === 'Active' || s.billing.status === 'Trial').length;
  const suspendedSchools = schools.filter((s) => s.billing.status === 'Suspended').length;
  const subscriptionSchools = schools.filter((s) => s.billing.planType === 'subscription');
  const oneTimeSchools = schools.filter((s) => s.billing.planType === 'one_time');

  const mrrINR = subscriptionSchools.reduce((sum, s) => {
    if (s.billing.status === 'Suspended') return sum;
    return sum + (s.billing.billingCycle === 'monthly' ? s.billing.amountINR : Math.round(s.billing.amountINR / 12));
  }, 0);
  const oneTimeRevenueINR = oneTimeSchools.reduce((sum, s) => sum + (s.billing.amountINR || 0), 0);
  const totalSeats = schools.reduce((sum, s) => sum + (s.billing.seatLimit || 0), 0);

  return {
    dbMode,
    syncedAt: new Date().toISOString(),
    summary: {
      totalSchools: schools.length,
      activeSchools,
      suspendedSchools,
      subscriptionCount: subscriptionSchools.length,
      oneTimeCount: oneTimeSchools.length,
      mrrINR,
      oneTimeRevenueINR,
      totalSeats,
    },
    schools,
  };
}

export async function createCustomerSchoolInDb(input, rolePasscodes = {}) {
  const name = cleanString(input.name, 90);
  const district = cleanString(input.district, 60) || 'Srinagar';
  const board = cleanString(input.board, 30) || 'CBSE';
  const grades = cleanString(input.grades, 40) || 'Nursery–Class XII';
  const principalName = cleanString(input.principalName, 80) || 'Principal Desk';
  const rawShort = cleanString(input.shortName, 40) || name.split(' ').slice(0, 2).join(' ');
  const rawCode = cleanString(input.code, 4).toUpperCase().replace(/[^A-Z0-9]/g, '');
  const code =
    rawCode.length >= 2
      ? rawCode
      : name
          .split(/\s+/)
          .filter(Boolean)
          .slice(0, 2)
          .map((w) => w[0])
          .join('')
          .toUpperCase() || 'SC';

  let id = slugifySchoolId(name);
  const existing = await getSchoolRecord(id);
  if (existing) {
    id = `${id.slice(0, 48)}-${Math.floor(100 + Math.random() * 900)}`;
  }

  const domainSlug = id.replace(/[^a-z0-9]/g, '').slice(0, 18) || 'campus';
  const principalEmail =
    cleanString(input.principalEmail, 90) || `principal@${domainSlug}.edu.in`;
  const schoolAdminName = cleanString(input.schoolAdminName, 80) || 'School Admin Desk';
  const schoolAdminEmail =
    cleanString(input.schoolAdminEmail, 90) || `admin@${domainSlug}.edu.in`;

  const branding = sanitizeBranding(input.branding || {}, {});
  const billing = sanitizeBilling(input.billing || {}, {});

  const normalizedPasscodes = {
    school_admin: rolePasscodes.school_admin || '',
    admin: rolePasscodes.admin || '',
    faculty: rolePasscodes.faculty || '',
    finance: rolePasscodes.finance || '',
    student: rolePasscodes.student || '',
    parent: rolePasscodes.parent || '',
  };

  const newSchool = {
    id,
    code,
    name,
    shortName: rawShort || name,
    district,
    board,
    grades,
    status: billing.status,
    baselineStudentCount: 0,
    baselineCheckedInCount: 0,
    attendanceDelta: 'New school',
    baselineFeesCollected: 0,
    feesTargetAmount: Number(input.feesTargetAmount) > 0 ? Number(input.feesTargetAmount) : 250000,
    busFleetCount: 4,
    scholarshipsAmount: 0,
    scholarshipsFamilies: 0,
    principalName,
    principalEmail,
    schoolAdminName,
    schoolAdminEmail,
    facultyName: cleanString(input.facultyName, 80) || 'Academic Coordinator',
    facultyEmail: `faculty@${domainSlug}.edu.in`,
    financeName: cleanString(input.financeName, 80) || 'Accounts Office',
    financeEmail: `accounts@${domainSlug}.edu.in`,
    parentName: 'Parent Desk',
    parentEmail: `parents@${domainSlug}.edu.in`,
    rollSectionLabel: 'Class X-A',
    rollTeacherRoom: `${cleanString(input.facultyName, 60) || 'Homeroom Lead'} · Period 1 · Room 101`,
    rollClassSize: 25,
    rollSubmitted: false,
    rollSubmittedAt: '',
    publishedSections: { '10b': false, '11a': false },
    settings: {
      ...DEFAULT_SETTINGS,
      gradingScale: board.toUpperCase().includes('JKBOSE') ? 'jkbose100' : 'cbse10',
    },
    branding,
    billing,
    rolePasscodes: normalizedPasscodes,
    parentLabFeePaid: false,
    parentSlipSigned: false,
    adminPasscodeHash: normalizedPasscodes.admin,
  };

  const starterTriage = {
    schoolId: id,
    id: `tr-${code.toLowerCase()}-10a`,
    section: `Class X-A · ${newSchool.facultyName}`,
    teacher: newSchool.facultyName,
    campusLabel: `${district} · Ready`,
    checkedIn: '0/0',
    nudged: false,
  };

  const starterCare = {
    schoolId: id,
    id: `care-${id}-init`,
    category: 'Note',
    title: `${name} onboarded by CampusCare SaaS`,
    subtitle: `${billing.planType === 'one_time' ? 'One-Time License' : `${billing.planTier} Subscription`} · ${board}`,
    campusName: name,
    timestamp: 'Just now',
    status: 'Verified',
  };

  const starterUsers = [
    {
      schoolId: id,
      id: `u-${code.toLowerCase()}-school-admin`,
      email: schoolAdminEmail.toLowerCase(),
      name: schoolAdminName,
      role: 'school_admin',
      title: 'School System Admin',
      passwordHash: normalizedPasscodes.school_admin || '',
      linkedStudentIds: [],
      assignedSections: [],
      status: 'Active',
    },
    {
      schoolId: id,
      id: `u-${code.toLowerCase()}-principal`,
      email: principalEmail.toLowerCase(),
      name: principalName,
      role: 'admin',
      title: 'Principal',
      passwordHash: normalizedPasscodes.admin || '',
      linkedStudentIds: [],
      assignedSections: ['10b', '11a'],
      status: 'Active',
    },
    {
      schoolId: id,
      id: `u-${code.toLowerCase()}-faculty`,
      email: newSchool.facultyEmail.toLowerCase(),
      name: newSchool.facultyName,
      role: 'faculty',
      title: 'Academic Coordinator',
      passwordHash: normalizedPasscodes.faculty || '',
      linkedStudentIds: [],
      assignedSections: ['10b', '11a'],
      status: 'Active',
    },
    {
      schoolId: id,
      id: `u-${code.toLowerCase()}-finance`,
      email: newSchool.financeEmail.toLowerCase(),
      name: newSchool.financeName,
      role: 'finance',
      title: 'Accounts Officer',
      passwordHash: normalizedPasscodes.finance || '',
      linkedStudentIds: [],
      assignedSections: [],
      status: 'Active',
    },
  ];

  if (dbMode === 'mongodb') {
    await Promise.all([
      SchoolModel.create(newSchool),
      SchoolUserModel.insertMany(starterUsers),
      TriageItemModel.create(starterTriage),
      CareItemModel.create(starterCare),
    ]);
  } else {
    localState.schools = [...localState.schools, newSchool];
    localState.users = [...localState.users, ...starterUsers];
    localState.triageItems = [...localState.triageItems, starterTriage];
    localState.careItems = [starterCare, ...localState.careItems];
    persistLocalStore();
  }

  return {
    school: stripMongoFields(newSchool),
    schools: await getSchoolsDirectory(),
    platform: await getPlatformOverviewInDb(),
  };
}

export async function createSchoolInDb(input, passcodeHash = '') {
  return createCustomerSchoolInDb(input, { admin: passcodeHash || '' });
}

export async function updateCustomerSchoolInDb(schoolId, input = {}) {
  const safeId = cleanString(schoolId, 60);
  const existing = await getSchoolRecord(safeId);
  if (!existing) return null;

  const nextName = cleanString(input.name, 90) || existing.name;
  const nextShortName = cleanString(input.shortName, 40) || existing.shortName;
  const nextDistrict = cleanString(input.district, 60) || existing.district;
  const nextBoard = cleanString(input.board, 30) || existing.board;
  const nextGrades = cleanString(input.grades, 40) || existing.grades;
  const nextPrincipal = cleanString(input.principalName, 80) || existing.principalName;
  const nextSchoolAdmin = cleanString(input.schoolAdminName, 80) || existing.schoolAdminName || 'School Admin Desk';
  const nextSchoolAdminEmail = cleanString(input.schoolAdminEmail, 90) || existing.schoolAdminEmail || 'admin@school.edu.in';

  const nextBranding = sanitizeBranding(input.branding || {}, existing.branding || {});
  const nextBilling = sanitizeBilling(input.billing || {}, existing.billing || {});

  if (dbMode === 'mongodb') {
    await SchoolModel.updateOne(
      { id: safeId },
      {
        $set: {
          name: nextName,
          shortName: nextShortName,
          district: nextDistrict,
          board: nextBoard,
          grades: nextGrades,
          status: nextBilling.status,
          principalName: nextPrincipal,
          schoolAdminName: nextSchoolAdmin,
          schoolAdminEmail: nextSchoolAdminEmail,
          branding: nextBranding,
          billing: nextBilling,
        },
      }
    );
    return getPlatformOverviewInDb();
  }

  localState.schools = localState.schools.map((s) =>
    s.id === safeId
      ? {
          ...s,
          name: nextName,
          shortName: nextShortName,
          district: nextDistrict,
          board: nextBoard,
          grades: nextGrades,
          status: nextBilling.status,
          principalName: nextPrincipal,
          schoolAdminName: nextSchoolAdmin,
          schoolAdminEmail: nextSchoolAdminEmail,
          branding: nextBranding,
          billing: nextBilling,
        }
      : s
  );
  persistLocalStore();
  return getPlatformOverviewInDb();
}

function computeSchoolMetrics(school, students, invoices) {
  const activePresentOrLate = students.filter((s) => s.statusToday !== 'Excused').length;
  const studentCount = (school.baselineStudentCount || 0) + students.length;
  const checkedInCount = (school.baselineCheckedInCount || 0) + activePresentOrLate;
  const attendancePct =
    studentCount > 0 ? `${((checkedInCount / studentCount) * 100).toFixed(1)}%` : '0.0%';

  const paidInvoicesTotal = invoices
    .filter((i) => i.status === 'Paid')
    .reduce((sum, i) => sum + (Number(i.amount) || 0), 0);
  const outstandingTotal = invoices
    .filter((i) => i.status !== 'Paid')
    .reduce((sum, i) => sum + (Number(i.amount) || 0), 0);
  const overdueCount = invoices.filter((i) => i.status !== 'Paid').length;

  const collectedAmount = (school.baselineFeesCollected || 0) + paidInvoicesTotal;
  const targetAmount = Math.max(school.feesTargetAmount || 0, collectedAmount + outstandingTotal, 1);
  const feesPct = Number(((collectedAmount / targetAmount) * 100).toFixed(1));

  return {
    studentCount,
    checkedInCount,
    attendancePct,
    attendanceDelta: school.attendanceDelta || '+0.0% vs Tue',
    collectedAmount,
    targetAmount,
    outstandingAmount: outstandingTotal,
    feesPct,
    overdueCount,
    busFleetCount: school.busFleetCount || 4,
    scholarshipsAmount: school.scholarshipsAmount || 0,
    scholarshipsFamilies: school.scholarshipsFamilies || 0,
  };
}

export function normalizeSectionFromGrade(grade) {
  const g = String(grade || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  if (g.includes('xi') || g.includes('11') || g.includes('viii') || g.includes('vb')) return '11a';
  if (g.includes('xb') || g.includes('10b') || g.includes('vii') || g.includes('iv') || g.includes('10a')) return '10b';
  return '10b';
}

function resolveRollEntrySection(rollEntry, students, grade10b, grade11a) {
  if (rollEntry?.section === '10b' || rollEntry?.section === '11a') return rollEntry.section;
  const code = String(rollEntry?.code || '').toLowerCase();
  const nameLower = String(rollEntry?.name || '').toLowerCase();

  const matchedStudent =
    students.find((s) => s.id && code.includes(String(s.id).toLowerCase())) ||
    students.find((s) => nameLower && String(s.name || '').toLowerCase() === nameLower);
  if (matchedStudent) {
    return normalizeSectionFromGrade(matchedStudent.grade);
  }

  const in10b = grade10b.some(
    (g) =>
      (g.studentId && code.includes(String(g.studentId).toLowerCase())) ||
      (nameLower && String(g.name || '').toLowerCase() === nameLower)
  );
  const in11a = grade11a.some(
    (g) =>
      (g.studentId && code.includes(String(g.studentId).toLowerCase())) ||
      (nameLower && String(g.name || '').toLowerCase() === nameLower)
  );
  if (in10b && !in11a) return '10b';
  if (in11a && !in10b) return '11a';
  if (in10b) return '10b';
  return '';
}

function enrichRollStudentsWithSection(rollStudents, students, grade10b, grade11a) {
  return rollStudents.map((r) => ({
    ...r,
    section: resolveRollEntrySection(r, students, grade10b, grade11a),
  }));
}

function projectStudentForFinance(s) {
  return {
    id: s.id,
    schoolId: s.schoolId,
    initials: s.initials,
    name: s.name,
    grade: s.grade,
    campusName: s.campusName,
    statusToday: s.statusToday,
    statusBadgeText: s.statusBadgeText,
    feeStatus: s.feeStatus,
    guardianSummary: s.guardianSummary,
    termAttendance: '—',
    gpa: '—',
    busRoute: '—',
    careNote: 'Billing record only',
    clinicStatus: 'Restricted',
    allergies: 'Restricted',
    afternoonBus: '—',
    guardians: [],
    courses: [],
    attendanceHistory: [],
    advisorNotes: [],
  };
}

function scopeSnapshotForAuth({
  cleanSchool,
  schoolDoc,
  envPasscode,
  schools,
  triageItems,
  students,
  rollStudents,
  grade10b,
  grade11a,
  invoices,
  assignments,
  leaveRequests,
  notices,
  careItems,
  schoolUsers,
  auth,
}) {
  const role = auth?.role || 'student';
  const linkedIds = new Set(Array.isArray(auth?.linkedStudentIds) ? auth.linkedStudentIds : []);
  const assignedSections = new Set(
    Array.isArray(auth?.assignedSections) ? auth.assignedSections : []
  );

  const publicBranding = sanitizeBranding(cleanSchool.branding, {});
  const fullMetrics = computeSchoolMetrics(cleanSchool, students, invoices);
  const enrichedRollStudents = enrichRollStudentsWithSection(
    rollStudents,
    students,
    grade10b,
    grade11a
  );

  const currentUser = auth?.userId
    ? {
        id: auth.userId,
        email: auth.email || '',
        name: auth.name || '',
        role,
        title: auth.title || '',
        linkedStudentIds: Array.from(linkedIds),
        assignedSections: Array.from(assignedSections),
      }
    : null;

  // Base school shape without leaking billing contracts or internal staff emails to non-admin roles
  const baseSchoolPublic = {
    id: cleanSchool.id,
    code: cleanSchool.code,
    name: cleanSchool.name,
    shortName: cleanSchool.shortName,
    district: cleanSchool.district,
    board: cleanSchool.board,
    grades: cleanSchool.grades,
    status: cleanSchool.billing?.status || cleanSchool.status || 'Active',
    rollSectionLabel: cleanSchool.rollSectionLabel,
    rollTeacherRoom: cleanSchool.rollTeacherRoom,
    rollClassSize: cleanSchool.rollClassSize,
    branding: publicBranding,
    settings: cleanSchool.settings || DEFAULT_SETTINGS,
  };

  // STRICT ISOLATION: Individual Student & Parent see ONLY their linked student record(s)
  if (role === 'student' || role === 'parent') {
    const ownedStudents = students.filter((s) => linkedIds.has(s.id));
    const ownedNamesLower = new Set(ownedStudents.map((s) => s.name.toLowerCase()));
    const ownedSections = new Set(
      ownedStudents.map((s) => normalizeSectionFromGrade(s.grade)).filter(Boolean)
    );
    const ownedBusNums = new Set(
      ownedStudents
        .map((s) => {
          const m = String(s.busRoute || '').match(/#\d+/);
          return m ? m[0] : '';
        })
        .filter(Boolean)
    );

    const scopedInvoices = invoices.filter(
      (inv) =>
        ownedNamesLower.has(String(inv.studentName || '').toLowerCase()) ||
        linkedIds.has(String(inv.studentId || ''))
    );

    const scopedAssignments = assignments
      .filter((a) => ownedSections.has(a.section))
      .map((a) => ({
        ...a,
        submissions: (a.submissions || []).filter((sub) => linkedIds.has(sub.studentId)),
      }));

    const scopedLeaves = leaveRequests.filter((lv) => linkedIds.has(lv.studentId));

    const allowedAudience = role === 'student' ? new Set(['all', 'students']) : new Set(['all', 'parents']);
    const scopedNotices = notices.filter(
      (nt) =>
        allowedAudience.has(nt.audience) &&
        (nt.section === 'all' || ownedSections.has(nt.section))
    );

    const scopedCare = careItems.filter((item) => {
      const text = `${item.title || ''} ${item.subtitle || ''}`.toLowerCase();
      for (const nm of ownedNamesLower) {
        if (nm && text.includes(nm)) return true;
      }
      for (const id of linkedIds) {
        if (id && text.includes(id.toLowerCase())) return true;
      }
      if (item.category === 'Bus') {
        for (const busNum of ownedBusNums) {
          if (text.includes(busNum.toLowerCase())) return true;
        }
      }
      return false;
    });

    const scopedRoll = enrichedRollStudents.filter((r) => {
      const code = String(r.code || '').toLowerCase();
      const name = String(r.name || '').toLowerCase();
      for (const id of linkedIds) {
        if (id && code.includes(id.toLowerCase())) return true;
      }
      return ownedNamesLower.has(name);
    });

    return {
      dbMode,
      syncedAt: new Date().toISOString(),
      currentUser,
      school: baseSchoolPublic,
      schools: [formatSchoolPublicSummary(schoolDoc, envPasscode)],
      triageItems: [],
      students: ownedStudents,
      rollStudents: scopedRoll,
      rollSubmitted: Boolean(cleanSchool.rollSubmitted),
      rollSubmittedAt: cleanSchool.rollSubmittedAt || '',
      gradebook: {
        '10b': grade10b.filter((g) => linkedIds.has(g.studentId)),
        '11a': grade11a.filter((g) => linkedIds.has(g.studentId)),
      },
      publishedSections: cleanSchool.publishedSections || { '10b': false, '11a': false },
      invoices: scopedInvoices,
      assignments: scopedAssignments,
      leaveRequests: scopedLeaves,
      notices: scopedNotices,
      careItems: scopedCare,
      settings: cleanSchool.settings || DEFAULT_SETTINGS,
      parentLabFeePaid: role === 'parent' ? Boolean(cleanSchool.parentLabFeePaid) : false,
      parentSlipSigned: role === 'parent' ? Boolean(cleanSchool.parentSlipSigned) : false,
    };
  }

  // TEACHER (faculty): fail-closed strictly to assigned sections/advisees, zero school fee invoices or user admin
  if (role === 'faculty') {
    const teacherName = String(auth?.name || '').toLowerCase();
    const scopedStudents = students.filter((s) => {
      if (teacherName && String(s.advisor || '').toLowerCase() === teacherName) return true;
      const mappedSection = normalizeSectionFromGrade(s.grade);
      return Boolean(mappedSection && assignedSections.has(mappedSection));
    });
    const scopedStudentIds = new Set(scopedStudents.map((s) => s.id));
    const scopedNamesLower = new Set(scopedStudents.map((s) => s.name.toLowerCase()));

    const scopedRoll = enrichedRollStudents.filter((r) => {
      if (r.section && assignedSections.has(r.section)) return true;
      const code = String(r.code || '').toLowerCase();
      for (const id of scopedStudentIds) {
        if (id && code.includes(id.toLowerCase())) return true;
      }
      return scopedNamesLower.has(String(r.name || '').toLowerCase());
    });

    const allow10b = assignedSections.has('10b');
    const allow11a = assignedSections.has('11a');

    const scopedAssignments = assignments.filter((a) => assignedSections.has(a.section));

    const scopedLeaves = leaveRequests.filter((lv) => {
      if (auth?.userId && lv.applicantId === auth.userId) return true;
      if (lv.type === 'student') {
        return (
          Boolean(lv.section && assignedSections.has(lv.section)) ||
          scopedStudentIds.has(lv.studentId)
        );
      }
      return false;
    });

    const scopedNotices = notices.filter(
      (nt) =>
        ['all', 'staff', 'students', 'parents'].includes(nt.audience) &&
        (nt.section === 'all' || Boolean(nt.section && assignedSections.has(nt.section)))
    );

    return {
      dbMode,
      syncedAt: new Date().toISOString(),
      currentUser,
      school: {
        ...baseSchoolPublic,
        facultyName: cleanSchool.facultyName,
        facultyEmail: cleanSchool.facultyEmail,
        metrics: {
          studentCount: scopedStudents.length,
          checkedInCount: scopedStudents.filter((s) => s.statusToday !== 'Excused').length,
          attendancePct:
            scopedStudents.length > 0
              ? `${(
                  (scopedStudents.filter((s) => s.statusToday !== 'Excused').length /
                    scopedStudents.length) *
                  100
                ).toFixed(1)}%`
              : '0.0%',
          attendanceDelta: fullMetrics.attendanceDelta,
          busFleetCount: fullMetrics.busFleetCount,
        },
      },
      schools: [formatSchoolPublicSummary(schoolDoc, envPasscode)],
      triageItems: triageItems.filter(
        (t) => Boolean(teacherName && String(t.teacher || '').toLowerCase() === teacherName)
      ),
      students: scopedStudents,
      rollStudents: scopedRoll,
      rollSubmitted: Boolean(cleanSchool.rollSubmitted),
      rollSubmittedAt: cleanSchool.rollSubmittedAt || '',
      gradebook: {
        '10b': allow10b ? grade10b : [],
        '11a': allow11a ? grade11a : [],
      },
      publishedSections: cleanSchool.publishedSections || { '10b': false, '11a': false },
      invoices: [],
      assignments: scopedAssignments,
      leaveRequests: scopedLeaves,
      notices: scopedNotices,
      careItems,
      settings: cleanSchool.settings || DEFAULT_SETTINGS,
      parentLabFeePaid: false,
      parentSlipSigned: false,
    };
  }

  // ACCOUNTANT (finance): invoices + fee metrics + billing-safe student summaries only
  if (role === 'finance') {
    return {
      dbMode,
      syncedAt: new Date().toISOString(),
      currentUser,
      school: {
        ...baseSchoolPublic,
        financeName: cleanSchool.financeName,
        financeEmail: cleanSchool.financeEmail,
        metrics: fullMetrics,
      },
      schools: [formatSchoolPublicSummary(schoolDoc, envPasscode)],
      triageItems: [],
      students: students.map(projectStudentForFinance),
      rollStudents: [],
      rollSubmitted: Boolean(cleanSchool.rollSubmitted),
      rollSubmittedAt: cleanSchool.rollSubmittedAt || '',
      gradebook: { '10b': [], '11a': [] },
      publishedSections: cleanSchool.publishedSections || { '10b': false, '11a': false },
      invoices,
      assignments: [],
      leaveRequests: leaveRequests.filter((lv) => auth?.userId && lv.applicantId === auth.userId),
      notices: notices.filter((nt) => ['all', 'staff', 'parents'].includes(nt.audience)),
      careItems: careItems.filter((c) => c.category === 'Note' || c.category === 'Bus'),
      settings: cleanSchool.settings || DEFAULT_SETTINGS,
      parentLabFeePaid: false,
      parentSlipSigned: false,
    };
  }

  // PRINCIPAL (admin): full school operations inside this single school (read-only staffDirectory, no password admin)
  if (role === 'admin') {
    const staffDirectory = (schoolUsers || [])
      .filter((u) => ['school_admin', 'admin', 'faculty', 'finance'].includes(u.role) && u.status !== 'Disabled')
      .map((u) => ({
        id: u.id,
        name: u.name,
        role: u.role,
        title: u.title || '',
        email: u.email,
        assignedSections: u.assignedSections || [],
      }));

    return {
      dbMode,
      syncedAt: new Date().toISOString(),
      currentUser,
      school: {
        ...cleanSchool,
        schoolAdminName: cleanSchool.schoolAdminName || 'School Admin Desk',
        schoolAdminEmail: cleanSchool.schoolAdminEmail || 'admin@school.edu.in',
        branding: publicBranding,
        protectedRoles: getProtectedRolesMap(schoolDoc, envPasscode),
        metrics: fullMetrics,
      },
      schools: [formatSchoolPublicSummary(schoolDoc, envPasscode)],
      staffDirectory,
      triageItems,
      students,
      rollStudents: enrichedRollStudents,
      rollSubmitted: Boolean(cleanSchool.rollSubmitted),
      rollSubmittedAt: cleanSchool.rollSubmittedAt || '',
      gradebook: { '10b': grade10b, '11a': grade11a },
      publishedSections: cleanSchool.publishedSections || { '10b': false, '11a': false },
      invoices,
      assignments,
      leaveRequests,
      notices,
      careItems,
      settings: cleanSchool.settings || DEFAULT_SETTINGS,
      parentLabFeePaid: Boolean(cleanSchool.parentLabFeePaid),
      parentSlipSigned: Boolean(cleanSchool.parentSlipSigned),
    };
  }

  // SCHOOL ADMIN (school_admin): school setup, SaaS license summary, user account management
  return {
    dbMode,
    syncedAt: new Date().toISOString(),
    currentUser,
    school: {
      ...cleanSchool,
      schoolAdminName: cleanSchool.schoolAdminName || 'School Admin Desk',
      schoolAdminEmail: cleanSchool.schoolAdminEmail || 'admin@school.edu.in',
      branding: publicBranding,
      billing: sanitizeBilling(cleanSchool.billing, {}),
      protectedRoles: getProtectedRolesMap(schoolDoc, envPasscode),
      metrics: fullMetrics,
    },
    schools,
    schoolUsers: schoolUsers || [],
    triageItems,
    students,
    rollStudents: enrichedRollStudents,
    rollSubmitted: Boolean(cleanSchool.rollSubmitted),
    rollSubmittedAt: cleanSchool.rollSubmittedAt || '',
    gradebook: { '10b': grade10b, '11a': grade11a },
    publishedSections: cleanSchool.publishedSections || { '10b': false, '11a': false },
    invoices,
    assignments,
    leaveRequests,
    notices,
    careItems,
    settings: cleanSchool.settings || DEFAULT_SETTINGS,
    parentLabFeePaid: Boolean(cleanSchool.parentLabFeePaid),
    parentSlipSigned: Boolean(cleanSchool.parentSlipSigned),
  };
}

export async function getWorkspaceSnapshot(schoolId, auth = null) {
  const safeId = cleanString(schoolId, 60);
  const schools = await getSchoolsDirectory();
  const effectiveAuth = auth || { role: 'school_admin', schoolId: safeId, linkedStudentIds: [], assignedSections: [] };

  if (dbMode === 'mongodb') {
    const [
      schoolDoc,
      triage,
      students,
      rollStudents,
      gradeRows,
      invoices,
      assignments,
      leaveRequests,
      notices,
      careItems,
      userDocs,
    ] = await Promise.all([
      SchoolModel.findOne({ id: safeId }).lean(),
      TriageItemModel.find({ schoolId: safeId }).lean(),
      StudentModel.find({ schoolId: safeId }).sort({ createdAt: -1 }).lean(),
      RollStudentModel.find({ schoolId: safeId }).sort({ id: 1 }).lean(),
      GradebookEntryModel.find({ schoolId: safeId }).lean(),
      FeeInvoiceModel.find({ schoolId: safeId }).sort({ createdAt: -1 }).lean(),
      AssignmentModel.find({ schoolId: safeId }).sort({ createdAt: -1 }).lean(),
      LeaveRequestModel.find({ schoolId: safeId }).sort({ createdAt: -1 }).lean(),
      NoticeModel.find({ schoolId: safeId }).sort({ createdAt: -1 }).lean(),
      CareItemModel.find({ schoolId: safeId }).sort({ createdAt: -1 }).lean(),
      effectiveAuth.role === 'school_admin' || effectiveAuth.role === 'admin'
        ? SchoolUserModel.find({ schoolId: safeId }).sort({ role: 1, name: 1 }).lean()
        : Promise.resolve([]),
    ]);

    if (!schoolDoc) return null;
    const envPasscode = process.env.ADMIN_PASSCODE ? process.env.ADMIN_PASSCODE.trim() : '';
    return scopeSnapshotForAuth({
      cleanSchool: stripMongoFields(schoolDoc),
      schoolDoc,
      envPasscode,
      schools,
      triageItems: triage.map(stripMongoFields),
      students: students.map(stripMongoFields),
      rollStudents: rollStudents.map(stripMongoFields),
      grade10b: gradeRows.filter((r) => r.section === '10b').map(stripMongoFields),
      grade11a: gradeRows.filter((r) => r.section === '11a').map(stripMongoFields),
      invoices: invoices.map(stripMongoFields),
      assignments: assignments.map(stripMongoFields),
      leaveRequests: leaveRequests.map(stripMongoFields),
      notices: notices.map(stripMongoFields),
      careItems: careItems.map(stripMongoFields),
      schoolUsers: userDocs.map(formatUserPublic),
      auth: effectiveAuth,
    });
  }

  const schoolDoc = localState.schools.find((s) => s.id === safeId);
  if (!schoolDoc) return null;

  const triageItems = localState.triageItems.filter((t) => t.schoolId === safeId);
  const students = localState.students.filter((s) => s.schoolId === safeId);
  const rollStudents = localState.rollStudents.filter((r) => r.schoolId === safeId);
  const gradeRows = localState.gradebookEntries.filter((g) => g.schoolId === safeId);
  const invoices = localState.invoices.filter((i) => i.schoolId === safeId);
  const assignments = (localState.assignments || []).filter((a) => a.schoolId === safeId);
  const leaveRequests = (localState.leaveRequests || []).filter((l) => l.schoolId === safeId);
  const notices = (localState.notices || []).filter((n) => n.schoolId === safeId);
  const careItems = localState.careItems.filter((c) => c.schoolId === safeId);
  const schoolUsers =
    effectiveAuth.role === 'school_admin' || effectiveAuth.role === 'admin'
      ? localState.users.filter((u) => u.schoolId === safeId).map(formatUserPublic)
      : [];

  const envPasscode = process.env.ADMIN_PASSCODE ? process.env.ADMIN_PASSCODE.trim() : '';
  return scopeSnapshotForAuth({
    cleanSchool: stripMongoFields(schoolDoc),
    schoolDoc,
    envPasscode,
    schools,
    triageItems,
    students,
    rollStudents,
    grade10b: gradeRows.filter((r) => r.section === '10b'),
    grade11a: gradeRows.filter((r) => r.section === '11a'),
    invoices,
    assignments,
    leaveRequests,
    notices,
    careItems,
    schoolUsers,
    auth: effectiveAuth,
  });
}

export async function nudgeHomeroomById(schoolId, id) {
  const safeSchoolId = cleanString(schoolId, 60);
  const safeId = cleanString(id, 40);
  if (dbMode === 'mongodb') {
    await TriageItemModel.updateOne(
      { schoolId: safeSchoolId, id: safeId },
      { $set: { nudged: true } }
    );
    return getWorkspaceSnapshot(safeSchoolId);
  }
  localState.triageItems = localState.triageItems.map((item) =>
    item.schoolId === safeSchoolId && item.id === safeId ? { ...item, nudged: true } : item
  );
  persistLocalStore();
  return getWorkspaceSnapshot(safeSchoolId);
}

export async function verifyAllHomeroomsInDb(schoolId) {
  const safeSchoolId = cleanString(schoolId, 60);
  if (dbMode === 'mongodb') {
    await TriageItemModel.updateMany({ schoolId: safeSchoolId }, { $set: { nudged: true } });
    return getWorkspaceSnapshot(safeSchoolId);
  }
  localState.triageItems = localState.triageItems.map((item) =>
    item.schoolId === safeSchoolId ? { ...item, nudged: true } : item
  );
  persistLocalStore();
  return getWorkspaceSnapshot(safeSchoolId);
}

export async function createStudentInDb(schoolId, input) {
  const safeSchoolId = cleanString(schoolId, 60);
  const school = await getSchoolRecord(safeSchoolId);
  if (!school) return null;

  const name = cleanString(input.name, 80);
  const grade = cleanString(input.grade, 20) || 'X-B';
  const guardianName = cleanString(input.guardianName, 80);
  const guardianPhone = cleanString(input.guardianPhone, 30) || '+91 94190 55120';
  const careNote = cleanString(input.careNote, 160) || 'New admission · Cleared';

  const parts = name.split(/\s+/).filter(Boolean);
  const initials =
    parts.length >= 2
      ? `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
      : name.slice(0, 2).toUpperCase();
  const idNum = Math.floor(1200 + Math.random() * 800);
  const id = `${school.code || 'SC'}-${idNum}`;

  const newStudent = {
    schoolId: safeSchoolId,
    id,
    initials,
    name,
    grade,
    campusName: school.name,
    advisor: school.facultyName || 'Class Teacher',
    statusToday: 'Present',
    statusBadgeText: 'Present',
    termAttendance: '100%',
    gpa: '9.5 CGPA',
    busRoute: '#04 Main Route',
    feeStatus: 'Paid',
    guardianSummary: `${guardianName} · ${guardianPhone}`,
    careNote,
    clinicStatus: 'Cleared',
    allergies: 'None reported',
    afternoonBus: 'Route #04 · 3:35 PM',
    guardians: [{ name: guardianName, relation: 'Primary Guardian', phone: guardianPhone }],
    courses: [
      {
        course: 'Advisory Homeroom · ADV-100',
        code: 'ADV-100',
        teacher: school.facultyName || 'Class Teacher',
        room: 'Room 101',
        period: 'Period 1',
        score: 95,
        letter: 'A1',
        remark: 'Admission orientation completed',
      },
    ],
    attendanceHistory: [
      {
        date: 'Wed, Dec 17 · Main Gate',
        gate: 'Main',
        detail: 'Enrolled and checked in at 8:15 AM',
        status: 'Present',
      },
    ],
    advisorNotes: [],
  };

  if (dbMode === 'mongodb') {
    await StudentModel.create(newStudent);
  } else {
    localState.students = [newStudent, ...localState.students];
    persistLocalStore();
  }

  // Provision an isolated student login account automatically if email provided
  const studentEmail = cleanString(input.studentEmail, 120).toLowerCase();
  if (studentEmail && studentEmail.includes('@')) {
    await createSchoolUserInDb(safeSchoolId, {
      email: studentEmail,
      name,
      role: 'student',
      title: `Student · Class ${grade} · ${id}`,
      linkedStudentIds: [id],
    });
  }

  return {
    student: stripMongoFields(newStudent),
    snapshot: await getWorkspaceSnapshot(safeSchoolId, input._auth || null),
  };
}

export async function addStudentNoteInDb(schoolId, studentId, note) {
  const safeSchoolId = cleanString(schoolId, 60);
  const safeId = cleanString(studentId, 40);
  const safeNote = cleanString(note, 280);
  if (!safeNote) return getWorkspaceSnapshot(safeSchoolId);

  if (dbMode === 'mongodb') {
    await StudentModel.updateOne(
      { schoolId: safeSchoolId, id: safeId },
      { $push: { advisorNotes: { $each: [safeNote], $position: 0 } } }
    );
    return getWorkspaceSnapshot(safeSchoolId);
  }

  localState.students = localState.students.map((s) =>
    s.schoolId === safeSchoolId && s.id === safeId
      ? { ...s, advisorNotes: [safeNote, ...s.advisorNotes] }
      : s
  );
  persistLocalStore();
  return getWorkspaceSnapshot(safeSchoolId);
}

export async function updateRollStatusInDb(schoolId, id, status) {
  const safeSchoolId = cleanString(schoolId, 60);
  const safeId = cleanString(id, 40);
  const safeStatus = ['present', 'late', 'absent'].includes(status) ? status : 'present';

  if (dbMode === 'mongodb') {
    await RollStudentModel.updateOne(
      { schoolId: safeSchoolId, id: safeId },
      { $set: { status: safeStatus } }
    );
    return getWorkspaceSnapshot(safeSchoolId);
  }

  localState.rollStudents = localState.rollStudents.map((s) =>
    s.schoolId === safeSchoolId && s.id === safeId ? { ...s, status: safeStatus } : s
  );
  persistLocalStore();
  return getWorkspaceSnapshot(safeSchoolId);
}

export async function markAllRollPresentInDb(schoolId, allowedRollIds = null) {
  const safeSchoolId = cleanString(schoolId, 60);
  const hasFilter = Array.isArray(allowedRollIds);
  const safeIds = hasFilter
    ? allowedRollIds.map((id) => cleanString(id, 40)).filter(Boolean)
    : [];
  if (hasFilter && safeIds.length === 0) {
    return getWorkspaceSnapshot(safeSchoolId);
  }
  const idSet = hasFilter ? new Set(safeIds) : null;

  if (dbMode === 'mongodb') {
    const filter = hasFilter
      ? { schoolId: safeSchoolId, id: mongoose.trusted({ $in: safeIds }) }
      : { schoolId: safeSchoolId };
    await RollStudentModel.updateMany(filter, { $set: { status: 'present' } });
    return getWorkspaceSnapshot(safeSchoolId);
  }
  localState.rollStudents = localState.rollStudents.map((s) =>
    s.schoolId === safeSchoolId && (!idSet || idSet.has(s.id)) ? { ...s, status: 'present' } : s
  );
  persistLocalStore();
  return getWorkspaceSnapshot(safeSchoolId);
}

export async function submitRollInDb(schoolId) {
  const safeSchoolId = cleanString(schoolId, 60);
  if (dbMode === 'mongodb') {
    await Promise.all([
      SchoolModel.updateOne(
        { id: safeSchoolId },
        { $set: { rollSubmitted: true, rollSubmittedAt: '8:32 AM' } }
      ),
      TriageItemModel.updateMany({ schoolId: safeSchoolId }, { $set: { nudged: true } }),
    ]);
    return getWorkspaceSnapshot(safeSchoolId);
  }

  localState.schools = localState.schools.map((s) =>
    s.id === safeSchoolId ? { ...s, rollSubmitted: true, rollSubmittedAt: '8:32 AM' } : s
  );
  localState.triageItems = localState.triageItems.map((t) =>
    t.schoolId === safeSchoolId ? { ...t, nudged: true } : t
  );
  persistLocalStore();
  return getWorkspaceSnapshot(safeSchoolId);
}

export async function updateGradebookScoreInDb(schoolId, section, studentId, field, value) {
  const safeSchoolId = cleanString(schoolId, 60);
  const safeSection = section === '11a' ? '11a' : '10b';
  const safeStudentId = cleanString(studentId, 40);
  const safeField = field === 'midterm' ? 'midterm' : 'unit4Lab';
  const num = Number(value);
  const clamped = Number.isFinite(num) ? Math.max(0, Math.min(100, Math.round(num))) : 0;

  if (dbMode === 'mongodb') {
    const entry = await GradebookEntryModel.findOne({
      schoolId: safeSchoolId,
      section: safeSection,
      studentId: safeStudentId,
    });
    if (entry) {
      entry[safeField] = clamped;
      const avg = Math.round((entry.unit4Lab + entry.midterm) / 2);
      entry.termAvg = avg;
      entry.letter = computeCbseGrade(avg);
      await entry.save();
    }
    return getWorkspaceSnapshot(safeSchoolId);
  }

  localState.gradebookEntries = localState.gradebookEntries.map((entry) => {
    if (
      entry.schoolId !== safeSchoolId ||
      entry.section !== safeSection ||
      entry.studentId !== safeStudentId
    ) {
      return entry;
    }
    const nextUnit4 = safeField === 'unit4Lab' ? clamped : entry.unit4Lab;
    const nextMidterm = safeField === 'midterm' ? clamped : entry.midterm;
    const avg = Math.round((nextUnit4 + nextMidterm) / 2);
    return {
      ...entry,
      unit4Lab: nextUnit4,
      midterm: nextMidterm,
      termAvg: avg,
      letter: computeCbseGrade(avg),
    };
  });
  persistLocalStore();
  return getWorkspaceSnapshot(safeSchoolId);
}

export async function publishGradebookSectionInDb(schoolId, section) {
  const safeSchoolId = cleanString(schoolId, 60);
  const safeSection = section === '11a' ? '11a' : '10b';
  if (dbMode === 'mongodb') {
    await SchoolModel.updateOne(
      { id: safeSchoolId },
      { $set: { [`publishedSections.${safeSection}`]: true } }
    );
    return getWorkspaceSnapshot(safeSchoolId);
  }
  localState.schools = localState.schools.map((s) =>
    s.id === safeSchoolId
      ? { ...s, publishedSections: { ...(s.publishedSections || {}), [safeSection]: true } }
      : s
  );
  persistLocalStore();
  return getWorkspaceSnapshot(safeSchoolId);
}

export async function createInvoiceInDb(schoolId, input) {
  const safeSchoolId = cleanString(schoolId, 60);
  const school = await getSchoolRecord(safeSchoolId);
  if (!school) return getWorkspaceSnapshot(safeSchoolId);

  const studentId = cleanString(input.studentId, 40);
  const studentName = cleanString(input.studentName, 80);
  const feeHead = cleanString(input.feeHead, 80) || 'Tuition Fee';
  const dueDate = cleanString(input.dueDate, 32) || 'Dec 28, 2026';
  const amount = Math.max(0, Math.round(Number(input.amount) || 0));
  const status = ['Overdue', 'Due Dec 18', 'Paid'].includes(input.status)
    ? input.status
    : 'Due Dec 18';
  const allowedModes = ['UPI', 'Cash', 'Bank Transfer', 'Cheque'];
  const paymentMode =
    status === 'Paid' && allowedModes.includes(input.paymentMode)
      ? input.paymentMode
      : status === 'Paid'
        ? 'UPI'
        : '';

  const invNum = Math.floor(2100 + Math.random() * 800);
  const receiptNo =
    status === 'Paid' ? `RCP-${(school.code || 'SC').toUpperCase()}-${invNum}` : '';
  const newInvoice = {
    schoolId: safeSchoolId,
    id: `inv-${school.code.toLowerCase()}-${invNum}`,
    studentId,
    studentName,
    invoiceCode: `#INV-${invNum}`,
    campusName: school.name,
    feeHead,
    dueDate,
    amount,
    status,
    paidDate: status === 'Paid' ? 'Dec 18' : undefined,
    paymentMode,
    paymentRef: cleanString(input.paymentRef, 60),
    receiptNo,
    reminded: false,
  };

  if (dbMode === 'mongodb') {
    await FeeInvoiceModel.create(newInvoice);
    return getWorkspaceSnapshot(safeSchoolId);
  }

  localState.invoices = [newInvoice, ...localState.invoices];
  persistLocalStore();
  return getWorkspaceSnapshot(safeSchoolId);
}

export async function getInvoiceByIdInDb(schoolId, id) {
  const safeSchoolId = cleanString(schoolId, 60);
  const safeId = cleanString(id, 40);
  if (dbMode === 'mongodb') {
    return FeeInvoiceModel.findOne({ schoolId: safeSchoolId, id: safeId }).lean();
  }
  return localState.invoices.find((i) => i.schoolId === safeSchoolId && i.id === safeId) || null;
}

export async function submitInvoicePaymentRefInDb(schoolId, id, paymentRef) {
  const safeSchoolId = cleanString(schoolId, 60);
  const safeId = cleanString(id, 40);
  const safeRef = cleanString(paymentRef, 60);
  if (!safeRef) return null;

  if (dbMode === 'mongodb') {
    await FeeInvoiceModel.updateOne(
      { schoolId: safeSchoolId, id: safeId, status: mongoose.trusted({ $ne: 'Paid' }) },
      { $set: { status: 'Pending Verification', paymentRef: safeRef, reminded: false } }
    );
    return true;
  }

  localState.invoices = localState.invoices.map((inv) =>
    inv.schoolId === safeSchoolId && inv.id === safeId && inv.status !== 'Paid'
      ? { ...inv, status: 'Pending Verification', paymentRef: safeRef, reminded: false }
      : inv
  );
  persistLocalStore();
  return true;
}

export async function remindInvoiceInDb(schoolId, id) {
  const safeSchoolId = cleanString(schoolId, 60);
  const safeId = cleanString(id, 40);
  if (dbMode === 'mongodb') {
    await FeeInvoiceModel.updateOne(
      { schoolId: safeSchoolId, id: safeId },
      { $set: { reminded: true } }
    );
    return getWorkspaceSnapshot(safeSchoolId);
  }
  localState.invoices = localState.invoices.map((inv) =>
    inv.schoolId === safeSchoolId && inv.id === safeId ? { ...inv, reminded: true } : inv
  );
  persistLocalStore();
  return getWorkspaceSnapshot(safeSchoolId);
}

export async function remindAllInvoicesInDb(schoolId) {
  const safeSchoolId = cleanString(schoolId, 60);
  if (dbMode === 'mongodb') {
    await FeeInvoiceModel.updateMany(
      { schoolId: safeSchoolId, status: mongoose.trusted({ $ne: 'Paid' }) },
      { $set: { reminded: true } }
    );
    return getWorkspaceSnapshot(safeSchoolId);
  }
  localState.invoices = localState.invoices.map((inv) =>
    inv.schoolId === safeSchoolId && inv.status !== 'Paid' ? { ...inv, reminded: true } : inv
  );
  persistLocalStore();
  return getWorkspaceSnapshot(safeSchoolId);
}

export async function markInvoicePaidInDb(schoolId, id, paymentMode = 'UPI') {
  const safeSchoolId = cleanString(schoolId, 60);
  const safeId = cleanString(id, 40);
  const school = await getSchoolRecord(safeSchoolId);
  const allowedModes = ['UPI', 'Cash', 'Bank Transfer', 'Cheque'];
  const safeMode = allowedModes.includes(paymentMode) ? paymentMode : 'UPI';
  const existing = await getInvoiceByIdInDb(safeSchoolId, safeId);
  const suffix = String(existing?.invoiceCode || safeId).replace(/[^0-9]/g, '').slice(-4) || String(Math.floor(1000 + Math.random() * 9000));
  const receiptNo = existing?.receiptNo || `RCP-${(school?.code || 'SC').toUpperCase()}-${suffix}`;

  if (dbMode === 'mongodb') {
    await FeeInvoiceModel.updateOne(
      { schoolId: safeSchoolId, id: safeId },
      {
        $set: {
          status: 'Paid',
          paidDate: 'Dec 18',
          paymentMode: safeMode,
          receiptNo,
          reminded: false,
        },
      }
    );
    return getWorkspaceSnapshot(safeSchoolId);
  }
  localState.invoices = localState.invoices.map((inv) =>
    inv.schoolId === safeSchoolId && inv.id === safeId
      ? {
          ...inv,
          status: 'Paid',
          paidDate: 'Dec 18',
          paymentMode: safeMode,
          receiptNo,
          reminded: false,
        }
      : inv
  );
  persistLocalStore();
  return getWorkspaceSnapshot(safeSchoolId);
}

// ============================================================================
// ASSIGNMENTS & SUBMISSIONS
// ============================================================================

export async function getAssignmentByIdInDb(schoolId, id) {
  const safeSchoolId = cleanString(schoolId, 60);
  const safeId = cleanString(id, 60);
  if (dbMode === 'mongodb') {
    return AssignmentModel.findOne({ schoolId: safeSchoolId, id: safeId }).lean();
  }
  return (localState.assignments || []).find((a) => a.schoolId === safeSchoolId && a.id === safeId) || null;
}

export async function createAssignmentInDb(schoolId, input) {
  const safeSchoolId = cleanString(schoolId, 60);
  const school = await getSchoolRecord(safeSchoolId);
  const section = input.section === '11a' ? '11a' : '10b';
  const maxRaw = Number(input.maxMarks);
  const maxMarks = Number.isFinite(maxRaw) ? Math.max(1, Math.min(100, Math.round(maxRaw))) : 20;
  const newAssignment = {
    schoolId: safeSchoolId,
    id: `asg-${(school?.code || 'sc').toLowerCase()}-${Date.now()}`,
    section,
    subject: cleanString(input.subject, 60) || 'General Studies',
    title: cleanString(input.title, 110),
    instructions: cleanString(input.instructions, 600),
    dueDate: cleanString(input.dueDate, 32) || 'Dec 22, 2026',
    maxMarks,
    createdById: cleanString(input.createdById, 64),
    createdByName: cleanString(input.createdByName, 80) || 'Class Teacher',
    submissions: [],
  };

  if (dbMode === 'mongodb') {
    await AssignmentModel.create(newAssignment);
    return newAssignment;
  }
  localState.assignments = [newAssignment, ...(localState.assignments || [])];
  persistLocalStore();
  return newAssignment;
}

export async function submitAssignmentInDb(schoolId, assignmentId, submission) {
  const safeSchoolId = cleanString(schoolId, 60);
  const safeId = cleanString(assignmentId, 60);
  const studentId = cleanString(submission.studentId, 40);
  const entry = {
    studentId,
    studentName: cleanString(submission.studentName, 80),
    text: cleanString(submission.text, 1000),
    submittedAt: 'Just now',
    status: 'Submitted',
    marks: null,
    feedback: '',
  };

  if (dbMode === 'mongodb') {
    const doc = await AssignmentModel.findOne({ schoolId: safeSchoolId, id: safeId });
    if (!doc) return { error: 'Assignment not found.', code: 404 };
    const existing = (doc.submissions || []).find((s) => s.studentId === studentId);
    if (existing && existing.status === 'Graded') {
      return {
        error: 'This submission has already been graded and can no longer be edited.',
        code: 409,
      };
    }
    const filtered = (doc.submissions || []).filter((s) => s.studentId !== studentId);
    doc.submissions = [entry, ...filtered];
    await doc.save();
    return entry;
  }

  const target = (localState.assignments || []).find(
    (a) => a.schoolId === safeSchoolId && a.id === safeId
  );
  if (!target) return { error: 'Assignment not found.', code: 404 };
  const existing = (target.submissions || []).find((s) => s.studentId === studentId);
  if (existing && existing.status === 'Graded') {
    return {
      error: 'This submission has already been graded and can no longer be edited.',
      code: 409,
    };
  }

  localState.assignments = (localState.assignments || []).map((a) => {
    if (a.schoolId !== safeSchoolId || a.id !== safeId) return a;
    const filtered = (a.submissions || []).filter((s) => s.studentId !== studentId);
    return { ...a, submissions: [entry, ...filtered] };
  });
  persistLocalStore();
  return entry;
}

export async function gradeAssignmentSubmissionInDb(
  schoolId,
  assignmentId,
  studentId,
  { marks, feedback }
) {
  const safeSchoolId = cleanString(schoolId, 60);
  const safeId = cleanString(assignmentId, 60);
  const safeStudentId = cleanString(studentId, 40);
  const safeFeedback = cleanString(feedback, 400);

  if (dbMode === 'mongodb') {
    const doc = await AssignmentModel.findOne({ schoolId: safeSchoolId, id: safeId });
    if (!doc) return false;
    const clampedMarks = Math.max(0, Math.min(doc.maxMarks || 100, Math.round(Number(marks) || 0)));
    let found = false;
    doc.submissions = (doc.submissions || []).map((s) => {
      if (s.studentId !== safeStudentId) return s;
      found = true;
      return {
        ...(s.toObject ? s.toObject() : s),
        status: 'Graded',
        marks: clampedMarks,
        feedback: safeFeedback,
      };
    });
    if (!found) return false;
    await doc.save();
    return true;
  }

  let found = false;
  localState.assignments = (localState.assignments || []).map((a) => {
    if (a.schoolId !== safeSchoolId || a.id !== safeId) return a;
    const clampedMarks = Math.max(0, Math.min(a.maxMarks || 100, Math.round(Number(marks) || 0)));
    const nextSubs = (a.submissions || []).map((s) => {
      if (s.studentId !== safeStudentId) return s;
      found = true;
      return { ...s, status: 'Graded', marks: clampedMarks, feedback: safeFeedback };
    });
    return { ...a, submissions: nextSubs };
  });
  if (found) persistLocalStore();
  return found;
}

// ============================================================================
// LEAVE & EARLY-PICKUP GATE-PASS REQUESTS
// ============================================================================

export async function getLeaveRequestByIdInDb(schoolId, id) {
  const safeSchoolId = cleanString(schoolId, 60);
  const safeId = cleanString(id, 60);
  if (dbMode === 'mongodb') {
    return LeaveRequestModel.findOne({ schoolId: safeSchoolId, id: safeId }).lean();
  }
  return (
    (localState.leaveRequests || []).find((l) => l.schoolId === safeSchoolId && l.id === safeId) ||
    null
  );
}

export async function createLeaveRequestInDb(schoolId, input) {
  const safeSchoolId = cleanString(schoolId, 60);
  const school = await getSchoolRecord(safeSchoolId);
  const allowedCategories = ['Sick Leave', 'Family Leave', 'Early Pickup', 'Duty Leave'];
  const newLeave = {
    schoolId: safeSchoolId,
    id: `lv-${(school?.code || 'sc').toLowerCase()}-${Date.now()}`,
    type: input.type === 'staff' ? 'staff' : 'student',
    applicantId: cleanString(input.applicantId, 64),
    applicantName: cleanString(input.applicantName, 90),
    studentId: cleanString(input.studentId, 40),
    section: input.section === '11a' ? '11a' : input.section === '10b' ? '10b' : '',
    category: allowedCategories.includes(input.category) ? input.category : 'Sick Leave',
    dateRange: cleanString(input.dateRange, 50) || 'Tomorrow',
    reason: cleanString(input.reason, 400),
    status: 'Pending',
    reviewedBy: '',
    decisionNote: '',
    createdLabel: 'Just now',
  };

  if (dbMode === 'mongodb') {
    await LeaveRequestModel.create(newLeave);
    return newLeave;
  }
  localState.leaveRequests = [newLeave, ...(localState.leaveRequests || [])];
  persistLocalStore();
  return newLeave;
}

export async function decideLeaveRequestInDb(schoolId, id, { status, reviewedBy, decisionNote }) {
  const safeSchoolId = cleanString(schoolId, 60);
  const safeId = cleanString(id, 60);
  const safeStatus = status === 'Declined' ? 'Declined' : 'Approved';
  const safeReviewer = cleanString(reviewedBy, 80);
  const safeNote = cleanString(decisionNote, 240);

  if (dbMode === 'mongodb') {
    await LeaveRequestModel.updateOne(
      { schoolId: safeSchoolId, id: safeId },
      { $set: { status: safeStatus, reviewedBy: safeReviewer, decisionNote: safeNote } }
    );
    return true;
  }
  localState.leaveRequests = (localState.leaveRequests || []).map((lv) =>
    lv.schoolId === safeSchoolId && lv.id === safeId
      ? { ...lv, status: safeStatus, reviewedBy: safeReviewer, decisionNote: safeNote }
      : lv
  );
  persistLocalStore();
  return true;
}

// ============================================================================
// SCHOOL CIRCULARS & ANNOUNCEMENTS
// ============================================================================

export async function getNoticeByIdInDb(schoolId, id) {
  const safeSchoolId = cleanString(schoolId, 60);
  const safeId = cleanString(id, 60);
  if (dbMode === 'mongodb') {
    return NoticeModel.findOne({ schoolId: safeSchoolId, id: safeId }).lean();
  }
  return (localState.notices || []).find((n) => n.schoolId === safeSchoolId && n.id === safeId) || null;
}

export async function createNoticeInDb(schoolId, input) {
  const safeSchoolId = cleanString(schoolId, 60);
  const school = await getSchoolRecord(safeSchoolId);
  const allowedAudiences = ['all', 'staff', 'students', 'parents'];
  const allowedSections = ['all', '10b', '11a'];
  const allowedPriorities = ['Normal', 'Urgent', 'Holiday'];
  const newNotice = {
    schoolId: safeSchoolId,
    id: `nt-${(school?.code || 'sc').toLowerCase()}-${Date.now()}`,
    title: cleanString(input.title, 120),
    body: cleanString(input.body, 800),
    audience: allowedAudiences.includes(input.audience) ? input.audience : 'all',
    section: allowedSections.includes(input.section) ? input.section : 'all',
    priority: allowedPriorities.includes(input.priority) ? input.priority : 'Normal',
    authorId: cleanString(input.authorId, 64),
    authorName: cleanString(input.authorName, 80) || 'School Office',
    authorRole: cleanString(input.authorRole, 24) || 'admin',
    dateLabel: 'Dec 18',
  };

  if (dbMode === 'mongodb') {
    await NoticeModel.create(newNotice);
    return newNotice;
  }
  localState.notices = [newNotice, ...(localState.notices || [])];
  persistLocalStore();
  return newNotice;
}

export async function deleteNoticeInDb(schoolId, id) {
  const safeSchoolId = cleanString(schoolId, 60);
  const safeId = cleanString(id, 60);
  if (dbMode === 'mongodb') {
    const res = await NoticeModel.deleteOne({ schoolId: safeSchoolId, id: safeId });
    return res.deletedCount > 0;
  }
  const before = (localState.notices || []).length;
  localState.notices = (localState.notices || []).filter(
    (n) => !(n.schoolId === safeSchoolId && n.id === safeId)
  );
  persistLocalStore();
  return localState.notices.length < before;
}

export async function addCareItemInDb(schoolId, input) {
  const safeSchoolId = cleanString(schoolId, 60);
  const school = await getSchoolRecord(safeSchoolId);
  const validCategories = ['Bus', 'Clinic', 'Note', 'Gate'];
  const validStatuses = ['On Schedule', 'Cleared', 'Open', 'Verified'];
  const newItem = {
    schoolId: safeSchoolId,
    id: `care-${Date.now()}`,
    category: validCategories.includes(input.category) ? input.category : 'Note',
    title: cleanString(input.title, 120),
    subtitle: cleanString(input.subtitle, 200) || 'Logged at School Care Desk',
    campusName: school?.name || cleanString(input.campusName, 100) || 'Main Campus',
    timestamp: 'Just now',
    status: validStatuses.includes(input.status) ? input.status : 'Open',
  };

  if (dbMode === 'mongodb') {
    await CareItemModel.create(newItem);
    return getWorkspaceSnapshot(safeSchoolId);
  }

  localState.careItems = [newItem, ...localState.careItems];
  persistLocalStore();
  return getWorkspaceSnapshot(safeSchoolId);
}

export async function updateSettingsInDb(schoolId, next) {
  const safeSchoolId = cleanString(schoolId, 60);
  const school = await getSchoolRecord(safeSchoolId);
  if (!school) return null;

  const safeSettings = {
    termName: cleanString(next.termName, 80) || school.settings?.termName || DEFAULT_SETTINGS.termName,
    rollCutoff: ['830', '845', '900'].includes(next.rollCutoff)
      ? next.rollCutoff
      : school.settings?.rollCutoff || '830',
    termDates: cleanString(next.termDates, 60) || school.settings?.termDates || DEFAULT_SETTINGS.termDates,
    gradingScale: ['cbse10', 'jkbose100'].includes(next.gradingScale)
      ? next.gradingScale
      : school.settings?.gradingScale || 'cbse10',
    autoNudgeRolls: Boolean(next.autoNudgeRolls),
    busDelayAlerts: Boolean(next.busDelayAlerts),
    digitalGatePass: Boolean(next.digitalGatePass),
  };

  const nextName = cleanString(next.schoolName, 90) || school.name;
  const nextDistrict = cleanString(next.district, 60) || school.district;
  const nextBoard = cleanString(next.board, 30) || school.board;
  const nextGrades = cleanString(next.grades, 40) || school.grades;

  if (dbMode === 'mongodb') {
    await SchoolModel.updateOne(
      { id: safeSchoolId },
      {
        $set: {
          name: nextName,
          district: nextDistrict,
          board: nextBoard,
          grades: nextGrades,
          settings: safeSettings,
        },
      }
    );
    return getWorkspaceSnapshot(safeSchoolId);
  }

  localState.schools = localState.schools.map((s) =>
    s.id === safeSchoolId
      ? {
          ...s,
          name: nextName,
          district: nextDistrict,
          board: nextBoard,
          grades: nextGrades,
          settings: safeSettings,
        }
      : s
  );
  persistLocalStore();
  return getWorkspaceSnapshot(safeSchoolId);
}

export async function payParentLabFeeInDb(schoolId) {
  const safeSchoolId = cleanString(schoolId, 60);
  if (dbMode === 'mongodb') {
    await SchoolModel.updateOne({ id: safeSchoolId }, { $set: { parentLabFeePaid: true } });
    return getWorkspaceSnapshot(safeSchoolId);
  }
  localState.schools = localState.schools.map((s) =>
    s.id === safeSchoolId ? { ...s, parentLabFeePaid: true } : s
  );
  persistLocalStore();
  return getWorkspaceSnapshot(safeSchoolId);
}

export async function signParentSlipInDb(schoolId) {
  const safeSchoolId = cleanString(schoolId, 60);
  if (dbMode === 'mongodb') {
    await SchoolModel.updateOne({ id: safeSchoolId }, { $set: { parentSlipSigned: true } });
    return getWorkspaceSnapshot(safeSchoolId);
  }
  localState.schools = localState.schools.map((s) =>
    s.id === safeSchoolId ? { ...s, parentSlipSigned: true } : s
  );
  persistLocalStore();
  return getWorkspaceSnapshot(safeSchoolId);
}

export async function resetWorkspaceInDb(schoolId) {
  const safeSchoolId = cleanString(schoolId, 60);
  const seedSchool = SEED_SCHOOLS.find((s) => s.id === safeSchoolId);
  const existingSchool = await getSchoolRecord(safeSchoolId);
  const preservedHash = existingSchool?.adminPasscodeHash || '';
  const preservedRolePasscodes = existingSchool?.rolePasscodes || seedSchool?.rolePasscodes || {};
  const preservedBranding = existingSchool?.branding || seedSchool?.branding || DEFAULT_BRANDING;
  const preservedBilling = existingSchool?.billing || seedSchool?.billing || DEFAULT_BILLING;

  if (dbMode === 'mongodb') {
    await Promise.all([
      TriageItemModel.deleteMany({ schoolId: safeSchoolId }),
      StudentModel.deleteMany({ schoolId: safeSchoolId }),
      RollStudentModel.deleteMany({ schoolId: safeSchoolId }),
      GradebookEntryModel.deleteMany({ schoolId: safeSchoolId }),
      FeeInvoiceModel.deleteMany({ schoolId: safeSchoolId }),
      AssignmentModel.deleteMany({ schoolId: safeSchoolId }),
      LeaveRequestModel.deleteMany({ schoolId: safeSchoolId }),
      NoticeModel.deleteMany({ schoolId: safeSchoolId }),
      CareItemModel.deleteMany({ schoolId: safeSchoolId }),
    ]);

    if (seedSchool) {
      await SchoolModel.replaceOne(
        { id: safeSchoolId },
        {
          ...seedSchool,
          adminPasscodeHash: preservedHash,
          rolePasscodes: preservedRolePasscodes,
          branding: preservedBranding,
          billing: preservedBilling,
        },
        { upsert: true }
      );
      const triage = SEED_TRIAGE_ITEMS.filter((t) => t.schoolId === safeSchoolId);
      const students = SEED_STUDENTS.filter((s) => s.schoolId === safeSchoolId);
      const roll = SEED_ROLL_STUDENTS.filter((r) => r.schoolId === safeSchoolId);
      const grades = SEED_GRADEBOOK_ENTRIES.filter((g) => g.schoolId === safeSchoolId);
      const invoices = SEED_INVOICES.filter((i) => i.schoolId === safeSchoolId);
      const assignments = SEED_ASSIGNMENTS.filter((a) => a.schoolId === safeSchoolId);
      const leaves = SEED_LEAVE_REQUESTS.filter((l) => l.schoolId === safeSchoolId);
      const notices = SEED_NOTICES.filter((n) => n.schoolId === safeSchoolId);
      const care = SEED_CARE_ITEMS.filter((c) => c.schoolId === safeSchoolId);

      await Promise.all([
        triage.length ? TriageItemModel.insertMany(triage) : Promise.resolve(),
        students.length ? StudentModel.insertMany(students) : Promise.resolve(),
        roll.length ? RollStudentModel.insertMany(roll) : Promise.resolve(),
        grades.length ? GradebookEntryModel.insertMany(grades) : Promise.resolve(),
        invoices.length ? FeeInvoiceModel.insertMany(invoices) : Promise.resolve(),
        assignments.length ? AssignmentModel.insertMany(assignments) : Promise.resolve(),
        leaves.length ? LeaveRequestModel.insertMany(leaves) : Promise.resolve(),
        notices.length ? NoticeModel.insertMany(notices) : Promise.resolve(),
        care.length ? CareItemModel.insertMany(care) : Promise.resolve(),
      ]);
    } else if (existingSchool) {
      await SchoolModel.updateOne(
        { id: safeSchoolId },
        {
          $set: {
            rollSubmitted: false,
            rollSubmittedAt: '',
            publishedSections: { '10b': false, '11a': false },
            parentLabFeePaid: false,
            parentSlipSigned: false,
          },
        }
      );
    }
    return getWorkspaceSnapshot(safeSchoolId);
  }

  localState.triageItems = localState.triageItems.filter((t) => t.schoolId !== safeSchoolId);
  localState.students = localState.students.filter((s) => s.schoolId !== safeSchoolId);
  localState.rollStudents = localState.rollStudents.filter((r) => r.schoolId !== safeSchoolId);
  localState.gradebookEntries = localState.gradebookEntries.filter((g) => g.schoolId !== safeSchoolId);
  localState.invoices = localState.invoices.filter((i) => i.schoolId !== safeSchoolId);
  localState.assignments = (localState.assignments || []).filter((a) => a.schoolId !== safeSchoolId);
  localState.leaveRequests = (localState.leaveRequests || []).filter((l) => l.schoolId !== safeSchoolId);
  localState.notices = (localState.notices || []).filter((n) => n.schoolId !== safeSchoolId);
  localState.careItems = localState.careItems.filter((c) => c.schoolId !== safeSchoolId);

  if (seedSchool) {
    localState.schools = localState.schools.map((s) =>
      s.id === safeSchoolId
        ? {
            ...structuredClone(seedSchool),
            adminPasscodeHash: preservedHash,
            rolePasscodes: preservedRolePasscodes,
            branding: preservedBranding,
            billing: preservedBilling,
          }
        : s
    );
    localState.triageItems.push(...structuredClone(SEED_TRIAGE_ITEMS.filter((t) => t.schoolId === safeSchoolId)));
    localState.students.push(...structuredClone(SEED_STUDENTS.filter((s) => s.schoolId === safeSchoolId)));
    localState.rollStudents.push(...structuredClone(SEED_ROLL_STUDENTS.filter((r) => r.schoolId === safeSchoolId)));
    localState.gradebookEntries.push(
      ...structuredClone(SEED_GRADEBOOK_ENTRIES.filter((g) => g.schoolId === safeSchoolId))
    );
    localState.invoices.push(...structuredClone(SEED_INVOICES.filter((i) => i.schoolId === safeSchoolId)));
    localState.assignments.push(...structuredClone(SEED_ASSIGNMENTS.filter((a) => a.schoolId === safeSchoolId)));
    localState.leaveRequests.push(...structuredClone(SEED_LEAVE_REQUESTS.filter((l) => l.schoolId === safeSchoolId)));
    localState.notices.push(...structuredClone(SEED_NOTICES.filter((n) => n.schoolId === safeSchoolId)));
    localState.careItems.push(...structuredClone(SEED_CARE_ITEMS.filter((c) => c.schoolId === safeSchoolId)));
  } else if (existingSchool) {
    localState.schools = localState.schools.map((s) =>
      s.id === safeSchoolId
        ? {
            ...s,
            rollSubmitted: false,
            rollSubmittedAt: '',
            publishedSections: { '10b': false, '11a': false },
            parentLabFeePaid: false,
            parentSlipSigned: false,
          }
        : s
    );
  }
  persistLocalStore();
  return getWorkspaceSnapshot(safeSchoolId);
}

// ============================================================================
// AUDIT GAP HELPERS: GRADEBOOK REMARK, UTR REJECT, INVOICE/ASSIGNMENT DELETE, CARE STATUS
// ============================================================================

export async function updateGradebookRemarkInDb(schoolId, section, studentId, remark) {
  const safeSchoolId = cleanString(schoolId, 60);
  const safeSection = section === '11a' ? '11a' : '10b';
  const safeStudentId = cleanString(studentId, 40);
  const safeRemark = cleanString(remark, 240);
  if (!safeRemark) return false;

  if (dbMode === 'mongodb') {
    const res = await GradebookEntryModel.updateOne(
      { schoolId: safeSchoolId, section: safeSection, studentId: safeStudentId },
      { $set: { remark: safeRemark } }
    );
    return res.matchedCount > 0;
  }

  let found = false;
  localState.gradebookEntries = localState.gradebookEntries.map((entry) => {
    if (
      entry.schoolId === safeSchoolId &&
      entry.section === safeSection &&
      entry.studentId === safeStudentId
    ) {
      found = true;
      return { ...entry, remark: safeRemark };
    }
    return entry;
  });
  if (found) persistLocalStore();
  return found;
}

export async function rejectInvoiceUtrInDb(schoolId, id, reason) {
  const safeSchoolId = cleanString(schoolId, 60);
  const safeId = cleanString(id, 40);
  const safeReason =
    cleanString(reason, 200) || 'UTR reference could not be matched with bank statement. Please verify and resubmit.';

  if (dbMode === 'mongodb') {
    const res = await FeeInvoiceModel.updateOne(
      { schoolId: safeSchoolId, id: safeId, status: 'Pending Verification' },
      { $set: { status: 'Overdue', rejectionReason: safeReason, paymentRef: '' } }
    );
    return res.matchedCount > 0;
  }

  let found = false;
  localState.invoices = localState.invoices.map((inv) => {
    if (
      inv.schoolId === safeSchoolId &&
      inv.id === safeId &&
      inv.status === 'Pending Verification'
    ) {
      found = true;
      return { ...inv, status: 'Overdue', rejectionReason: safeReason, paymentRef: '' };
    }
    return inv;
  });
  if (found) persistLocalStore();
  return found;
}

export async function deleteInvoiceInDb(schoolId, id) {
  const safeSchoolId = cleanString(schoolId, 60);
  const safeId = cleanString(id, 40);
  const existing = await getInvoiceByIdInDb(safeSchoolId, safeId);
  if (!existing) return { error: 'Fee challan not found.', code: 404 };
  if (existing.status === 'Paid') {
    return { error: 'Paid receipts cannot be deleted to preserve the audit trail.', code: 400 };
  }
  if (dbMode === 'mongodb') {
    await FeeInvoiceModel.deleteOne({ schoolId: safeSchoolId, id: safeId });
    return { ok: true };
  }
  localState.invoices = localState.invoices.filter(
    (inv) => !(inv.schoolId === safeSchoolId && inv.id === safeId)
  );
  persistLocalStore();
  return { ok: true };
}

export async function deleteAssignmentInDb(schoolId, id) {
  const safeSchoolId = cleanString(schoolId, 60);
  const safeId = cleanString(id, 60);
  if (dbMode === 'mongodb') {
    const res = await AssignmentModel.deleteOne({ schoolId: safeSchoolId, id: safeId });
    return res.deletedCount > 0;
  }
  const before = (localState.assignments || []).length;
  localState.assignments = (localState.assignments || []).filter(
    (a) => !(a.schoolId === safeSchoolId && a.id === safeId)
  );
  if (localState.assignments.length < before) {
    persistLocalStore();
    return true;
  }
  return false;
}

export async function updateCareItemStatusInDb(schoolId, id, status) {
  const safeSchoolId = cleanString(schoolId, 60);
  const safeId = cleanString(id, 60);
  const validStatuses = ['On Schedule', 'Cleared', 'Open', 'Verified'];
  if (!validStatuses.includes(status)) return false;

  if (dbMode === 'mongodb') {
    const res = await CareItemModel.updateOne(
      { schoolId: safeSchoolId, id: safeId },
      { $set: { status } }
    );
    return res.matchedCount > 0;
  }
  let found = false;
  localState.careItems = localState.careItems.map((item) => {
    if (item.schoolId === safeSchoolId && item.id === safeId) {
      found = true;
      return { ...item, status };
    }
    return item;
  });
  if (found) persistLocalStore();
  return found;
}

// ============================================================================
// TENANT-ISOLATED INTERNAL SCHOOL MESSAGING
// ============================================================================

async function getRawSchoolUsersAndStudents(schoolId) {
  const safeSchoolId = cleanString(schoolId, 60);
  if (dbMode === 'mongodb') {
    const [users, students] = await Promise.all([
      SchoolUserModel.find({
        schoolId: safeSchoolId,
        status: mongoose.trusted({ $ne: 'Disabled' }),
      }).lean(),
      StudentModel.find({ schoolId: safeSchoolId }).lean(),
    ]);
    return { users, students };
  }
  return {
    users: (localState.users || []).filter(
      (u) => u.schoolId === safeSchoolId && u.status !== 'Disabled'
    ),
    students: (localState.students || []).filter((s) => s.schoolId === safeSchoolId),
  };
}

function getUserSections(user, studentsById) {
  if (user.role === 'faculty') {
    return new Set(Array.isArray(user.assignedSections) ? user.assignedSections : []);
  }
  if (user.role === 'student' || user.role === 'parent') {
    const secs = new Set();
    for (const sid of user.linkedStudentIds || []) {
      const stu = studentsById.get(sid);
      if (stu) secs.add(normalizeSectionFromGrade(stu.grade));
    }
    return secs;
  }
  return new Set();
}

function setsOverlap(setA, setB) {
  if (!setA || !setB || setA.size === 0 || setB.size === 0) return false;
  for (const val of setA) {
    if (setB.has(val)) return true;
  }
  return false;
}

function canMessageContact(me, target, studentsById) {
  if (!me || !target || me.id === target.id) return false;
  if (me.schoolId !== target.schoolId) return false;

  const myRole = me.role;
  const targetRole = target.role;

  // School Admin & Principal can reach anyone inside their own school
  if (myRole === 'school_admin' || myRole === 'admin') return true;

  // Anyone inside school can reach School Admin or Principal
  if (targetRole === 'school_admin' || targetRole === 'admin') return true;

  const mySecs = getUserSections(me, studentsById);
  const targetSecs = getUserSections(target, studentsById);

  if (myRole === 'faculty') {
    if (targetRole === 'faculty' || targetRole === 'finance') return true;
    // Teachers can only reach students & parents in their explicitly assigned sections
    if (targetRole === 'student' || targetRole === 'parent') {
      return setsOverlap(mySecs, targetSecs);
    }
    return false;
  }

  if (myRole === 'finance') {
    // Accountant talks to staff and parents (fee desk)
    return targetRole === 'faculty' || targetRole === 'finance' || targetRole === 'parent';
  }

  if (myRole === 'parent') {
    if (targetRole === 'finance') return true;
    if (targetRole === 'faculty') {
      return targetSecs.size === 0 || setsOverlap(mySecs, targetSecs);
    }
    return false;
  }

  if (myRole === 'student') {
    if (targetRole === 'faculty') {
      return targetSecs.size === 0 || setsOverlap(mySecs, targetSecs);
    }
    return false;
  }

  return false;
}

export async function getAllowedMessageContactsInDb(schoolId, auth) {
  const safeSchoolId = cleanString(schoolId, 60);
  const { users, students } = await getRawSchoolUsersAndStudents(safeSchoolId);
  const studentsById = new Map(students.map((s) => [s.id, s]));
  const me =
    users.find((u) => u.id === auth.userId) || {
      id: auth.userId,
      schoolId: safeSchoolId,
      role: auth.role,
      linkedStudentIds: auth.linkedStudentIds || [],
      assignedSections: auth.assignedSections || [],
    };

  return users
    .filter((target) => canMessageContact(me, target, studentsById))
    .map((u) => ({
      id: u.id,
      name: u.name,
      role: u.role,
      title: u.title || '',
      email: ['school_admin', 'admin', 'faculty', 'finance'].includes(auth.role) ? u.email : '',
      assignedSections: u.assignedSections || [],
      linkedStudentLabel:
        (u.role === 'student' || u.role === 'parent') && (u.linkedStudentIds || []).length > 0
          ? u.linkedStudentIds
              .map((sid) => studentsById.get(sid)?.name || sid)
              .slice(0, 2)
              .join(', ')
          : '',
    }))
    .sort((a, b) => {
      const roleRank = { admin: 0, school_admin: 1, faculty: 2, finance: 3, parent: 4, student: 5 };
      return (roleRank[a.role] ?? 9) - (roleRank[b.role] ?? 9) || a.name.localeCompare(b.name);
    });
}

async function getSchoolConversationsRaw(schoolId) {
  const safeSchoolId = cleanString(schoolId, 60);
  if (dbMode === 'mongodb') {
    return (await ConversationModel.find({ schoolId: safeSchoolId }).sort({ lastMessageAt: -1 }).lean()).map(
      stripMongoFields
    );
  }
  return (localState.conversations || [])
    .filter((c) => c.schoolId === safeSchoolId)
    .sort((a, b) => String(b.lastMessageAt || '').localeCompare(String(a.lastMessageAt || '')));
}

async function getSchoolMessagesRaw(schoolId, conversationId = '') {
  const safeSchoolId = cleanString(schoolId, 60);
  const filter = conversationId
    ? { schoolId: safeSchoolId, conversationId: cleanString(conversationId, 64) }
    : { schoolId: safeSchoolId };
  if (dbMode === 'mongodb') {
    return (await MessageModel.find(filter).sort({ createdAtIso: 1 }).lean()).map(stripMongoFields);
  }
  return (localState.messages || [])
    .filter(
      (m) =>
        m.schoolId === safeSchoolId && (!conversationId || m.conversationId === conversationId)
    )
    .sort((a, b) => String(a.createdAtIso || '').localeCompare(String(b.createdAtIso || '')));
}

export async function getConversationByIdInDb(schoolId, conversationId) {
  const safeSchoolId = cleanString(schoolId, 60);
  const safeConvId = cleanString(conversationId, 64);
  if (dbMode === 'mongodb') {
    const doc = await ConversationModel.findOne({ schoolId: safeSchoolId, id: safeConvId }).lean();
    return doc ? stripMongoFields(doc) : null;
  }
  return (
    (localState.conversations || []).find(
      (c) => c.schoolId === safeSchoolId && c.id === safeConvId
    ) || null
  );
}

export async function listConversationsForUserInDb(schoolId, userId) {
  const safeSchoolId = cleanString(schoolId, 60);
  const safeUserId = cleanString(userId, 64);
  const [{ users }, allConvs, allMsgs] = await Promise.all([
    getRawSchoolUsersAndStudents(safeSchoolId),
    getSchoolConversationsRaw(safeSchoolId),
    getSchoolMessagesRaw(safeSchoolId),
  ]);
  const usersById = new Map(users.map((u) => [u.id, u]));

  const mine = allConvs.filter(
    (c) => Array.isArray(c.participantIds) && c.participantIds.includes(safeUserId)
  );

  return mine.map((conv) => {
    const convMsgs = allMsgs.filter((m) => m.conversationId === conv.id);
    const unreadCount = convMsgs.filter(
      (m) => m.senderId !== safeUserId && !(m.readBy || []).includes(safeUserId)
    ).length;
    const participants = (conv.participantIds || [])
      .map((pid) => {
        const u = usersById.get(pid);
        return u ? { id: u.id, name: u.name, role: u.role, title: u.title || '' } : null;
      })
      .filter(Boolean);
    const otherParticipants = participants.filter((p) => p.id !== safeUserId);
    const displayTitle =
      conv.type === 'group' && conv.title
        ? conv.title
        : otherParticipants.map((p) => p.name).join(', ') || 'Direct Message';

    return {
      id: conv.id,
      type: conv.type,
      title: displayTitle,
      participantIds: conv.participantIds,
      participants,
      lastMessageText: conv.lastMessageText || '',
      lastMessageAt: conv.lastMessageAt || '',
      lastSenderName: conv.lastSenderName || '',
      unreadCount,
    };
  });
}

export async function getConversationMessagesInDb(schoolId, conversationId, userId) {
  const conv = await getConversationByIdInDb(schoolId, conversationId);
  if (!conv) return { error: 'Conversation not found.', code: 404 };
  if (!Array.isArray(conv.participantIds) || !conv.participantIds.includes(userId)) {
    return { error: 'Access denied to this conversation.', code: 403 };
  }
  const messages = await getSchoolMessagesRaw(schoolId, conversationId);
  return { conversation: conv, messages };
}

export async function createOrFindConversationInDb(schoolId, auth, input = {}) {
  const safeSchoolId = cleanString(schoolId, 60);
  const myId = auth.userId;
  const rawRecipientIds = Array.isArray(input.recipientIds) ? input.recipientIds : [];
  const uniqueRecipients = Array.from(
    new Set(rawRecipientIds.map((id) => cleanString(String(id), 64)).filter((id) => id && id !== myId))
  ).slice(0, 12);

  if (uniqueRecipients.length === 0) {
    return { error: 'Select at least one recipient to start a conversation.', code: 400 };
  }

  const allowedContacts = await getAllowedMessageContactsInDb(safeSchoolId, auth);
  const allowedIds = new Set(allowedContacts.map((c) => c.id));
  for (const rid of uniqueRecipients) {
    if (!allowedIds.has(rid)) {
      return {
        error: 'You are not permitted to message one or more selected recipients.',
        code: 403,
      };
    }
  }

  const participantIds = Array.from(new Set([myId, ...uniqueRecipients])).sort();
  const isGroup = participantIds.length > 2 || input.type === 'group';

  if (!isGroup && participantIds.length === 2) {
    const existingAll = await getSchoolConversationsRaw(safeSchoolId);
    const existing = existingAll.find((c) => {
      if (c.type !== 'direct' || !Array.isArray(c.participantIds)) return false;
      const sorted = [...c.participantIds].sort();
      return sorted.length === 2 && sorted[0] === participantIds[0] && sorted[1] === participantIds[1];
    });
    if (existing) {
      return { conversation: existing, existed: true };
    }
  }

  const convTitle = isGroup
    ? cleanString(input.title, 80) || 'School Group Thread'
    : '';
  const nowIso = new Date().toISOString();
  const newConv = {
    schoolId: safeSchoolId,
    id: `conv-${Date.now()}-${Math.floor(100 + Math.random() * 899)}`,
    type: isGroup ? 'group' : 'direct',
    title: convTitle,
    participantIds,
    lastMessageText: '',
    lastMessageAt: nowIso,
    lastSenderName: '',
  };

  if (dbMode === 'mongodb') {
    await ConversationModel.create(newConv);
    return { conversation: newConv, existed: false };
  }
  localState.conversations = [newConv, ...(localState.conversations || [])];
  persistLocalStore();
  return { conversation: newConv, existed: false };
}

export async function createMessageInDb(schoolId, conversationId, auth, { body, clientMsgId }) {
  const safeSchoolId = cleanString(schoolId, 60);
  const safeConvId = cleanString(conversationId, 64);
  const safeBody = cleanString(body, 1500);
  const safeClientMsgId = cleanString(clientMsgId, 80);

  if (!safeBody) {
    return { error: 'Message cannot be empty.', code: 400 };
  }

  const conv = await getConversationByIdInDb(safeSchoolId, safeConvId);
  if (!conv) return { error: 'Conversation not found.', code: 404 };
  if (!Array.isArray(conv.participantIds) || !conv.participantIds.includes(auth.userId)) {
    return { error: 'You are not a participant in this conversation.', code: 403 };
  }

  // Idempotency check using sender-scoped clientMsgId
  if (safeClientMsgId) {
    const existingMsg =
      dbMode === 'mongodb'
        ? await MessageModel.findOne({
            schoolId: safeSchoolId,
            conversationId: safeConvId,
            senderId: auth.userId,
            clientMsgId: safeClientMsgId,
          }).lean()
        : (localState.messages || []).find(
            (m) =>
              m.schoolId === safeSchoolId &&
              m.conversationId === safeConvId &&
              m.senderId === auth.userId &&
              m.clientMsgId === safeClientMsgId
          );
    if (existingMsg) {
      return { conversation: conv, message: stripMongoFields(existingMsg), duplicate: true };
    }
  }

  const nowIso = new Date().toISOString();
  const newMsg = {
    schoolId: safeSchoolId,
    id: `msg-${Date.now()}-${Math.floor(100 + Math.random() * 899)}`,
    conversationId: safeConvId,
    clientMsgId: safeClientMsgId || `srv-${Date.now()}`,
    senderId: auth.userId,
    senderName: auth.name || 'School Member',
    senderRole: auth.role,
    body: safeBody,
    createdAtIso: nowIso,
    readBy: [auth.userId],
  };

  if (dbMode === 'mongodb') {
    await Promise.all([
      MessageModel.create(newMsg),
      ConversationModel.updateOne(
        { schoolId: safeSchoolId, id: safeConvId },
        {
          $set: {
            lastMessageText: safeBody.slice(0, 140),
            lastMessageAt: nowIso,
            lastSenderName: newMsg.senderName,
          },
        }
      ),
    ]);
    return { conversation: conv, message: newMsg, duplicate: false };
  }

  localState.messages = [...(localState.messages || []), newMsg];
  localState.conversations = (localState.conversations || []).map((c) =>
    c.schoolId === safeSchoolId && c.id === safeConvId
      ? {
          ...c,
          lastMessageText: safeBody.slice(0, 140),
          lastMessageAt: nowIso,
          lastSenderName: newMsg.senderName,
        }
      : c
  );
  persistLocalStore();
  return { conversation: conv, message: newMsg, duplicate: false };
}

export async function markConversationReadInDb(schoolId, conversationId, userId) {
  const safeSchoolId = cleanString(schoolId, 60);
  const safeConvId = cleanString(conversationId, 64);
  const safeUserId = cleanString(userId, 64);
  const conv = await getConversationByIdInDb(safeSchoolId, safeConvId);
  if (!conv) return { error: 'Conversation not found.', code: 404 };
  if (!Array.isArray(conv.participantIds) || !conv.participantIds.includes(safeUserId)) {
    return { error: 'Access denied to this conversation.', code: 403 };
  }

  if (dbMode === 'mongodb') {
    await MessageModel.updateMany(
      {
        schoolId: safeSchoolId,
        conversationId: safeConvId,
        readBy: mongoose.trusted({ $ne: safeUserId }),
      },
      { $addToSet: { readBy: safeUserId } }
    );
    return { conversation: conv, ok: true };
  }

  let changed = false;
  localState.messages = (localState.messages || []).map((m) => {
    if (
      m.schoolId === safeSchoolId &&
      m.conversationId === safeConvId &&
      !(m.readBy || []).includes(safeUserId)
    ) {
      changed = true;
      return { ...m, readBy: [...(m.readBy || []), safeUserId] };
    }
    return m;
  });
  if (changed) persistLocalStore();
  return { conversation: conv, ok: true };
}


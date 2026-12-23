import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';
import {
  AssignmentModel,
  AttendanceLogModel,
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
  computeActiveModulesMap,
  computeSchoolAddonMrrINR,
  computeSchoolAddonOneTimeINR,
  getBillingCycleMonths,
  isModuleGloballyEnabled,
  MODULE_CATALOG,
  normalizeModuleEntitlements,
  normalizeModuleToggles,
} from './modules/moduleRegistry.js';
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
    attendanceLogs: [],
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
        return {
          ...createDefaultLocalState(),
          ...parsed,
          attendanceLogs: Array.isArray(parsed.attendanceLogs) ? parsed.attendanceLogs : [],
        };
      }
    }
  } catch {
    // Recreate clean multi-school v6 defaults if file is missing or legacy
  }
  return createDefaultLocalState();
}

export function getServerTodayIso(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function isValidIsoDate(val) {
  return typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val);
}

function getServerTimeLabel(date = new Date()) {
  return date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

function getServerShortDateLabel(date = new Date()) {
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function getServerFullDateLabel(date = new Date()) {
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function getServerWeekdayDateLabel(date = new Date()) {
  return date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

function getFutureFullDateLabel(daysAhead = 10) {
  const dt = new Date();
  dt.setDate(dt.getDate() + daysAhead);
  return getServerFullDateLabel(dt);
}

const TIMETABLE_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
const ALLOWED_SLOT_BADGES = new Set(['', 'Sub', 'Cover', 'Cancelled']);

export const DEFAULT_TIMETABLE = {
  Mon: [
    {
      period: 'Period 1',
      time: '8:50 – 9:35',
      classes: [
        { title: 'Mathematics (NCERT)', detail: 'Rm 301 · Core Maths', badge: '' },
        { title: 'Urdu & Kashmiri Lit.', detail: 'Rm 108 · Regional Languages', badge: '' },
      ],
    },
    {
      period: 'Period 2',
      time: '9:40 – 10:25',
      classes: [
        { title: 'Science & Biology', detail: 'Lab 204 · Practical Batch', badge: '' },
        { title: 'History of Kashmir & India', detail: 'Rm 114 · Humanities', badge: '' },
      ],
    },
    {
      period: 'Period 3',
      time: '10:35 – 11:20',
      classes: [
        { title: 'Physics & Chemistry Lab', detail: 'Lab B · Senior Wing', badge: '' },
        { title: 'Sozni & Visual Arts', detail: 'Art Studio · Fine Arts', badge: '' },
      ],
    },
    {
      period: 'Period 4',
      time: '11:25 – 12:10',
      classes: [
        { title: 'Computer Science (Python)', detail: 'Rm 402 · Computing Lab', badge: '' },
        { title: 'English Core', detail: 'Rm 119 · Literature', badge: '' },
      ],
    },
  ],
  Tue: [
    {
      period: 'Period 1',
      time: '8:50 – 9:35',
      classes: [
        { title: 'Biology Practical', detail: 'Lab 204 · Morning Batch', badge: '' },
        { title: 'Mathematics Standard', detail: 'Rm 302 · Problem Lab', badge: '' },
      ],
    },
    {
      period: 'Period 2',
      time: '9:40 – 10:25',
      classes: [
        { title: 'Geography & Ecology', detail: 'Rm 214 · Valley Studies', badge: '' },
        { title: 'Physics Mechanics', detail: 'Lab A · Applied Physics', badge: '' },
      ],
    },
    {
      period: 'Period 3',
      time: '10:35 – 11:20',
      classes: [
        { title: 'English Composition', detail: 'Rm 118 · Writing Lab', badge: '' },
        { title: 'Santoor & Folk Choir', detail: 'Hall B · Cultural Wing', badge: '' },
      ],
    },
    {
      period: 'Period 4',
      time: '11:25 – 12:10',
      classes: [
        { title: 'House Assembly & Mentor', detail: 'Main Hall · Class Advisors', badge: '' },
        { title: 'Indoor Athletics', detail: 'Sports Complex · Winter Track', badge: '' },
      ],
    },
  ],
  Wed: [
    {
      period: 'Period 1',
      time: '8:50 – 9:35',
      classes: [
        { title: 'Mathematics (NCERT)', detail: 'Rm 301 · Morning Session', badge: '' },
        { title: 'Urdu & Kashmiri Lit.', detail: 'Rm 108 · Verse Study', badge: '' },
      ],
    },
    {
      period: 'Period 2',
      time: '9:40 – 10:25',
      isLive: true,
      classes: [
        { title: 'Biology Practical', detail: 'Lab 204 · Practical Batch', badge: '' },
        { title: 'History of Kashmir & India', detail: 'Rm 114 · Humanities', badge: '' },
      ],
    },
    {
      period: 'Period 3',
      time: '10:35 – 11:20',
      classes: [
        { title: 'Chemistry Lab', detail: 'Lab B · Titration Prep', badge: '' },
        { title: 'Sozni & Visual Arts', detail: 'Art Studio · Craft Wing', badge: '' },
      ],
    },
    {
      period: 'Period 4',
      time: '11:25 – 12:10',
      classes: [
        { title: 'Computer Science (Python)', detail: 'Rm 402 · Computing Lab', badge: '' },
        { title: 'English Core', detail: 'Rm 119 · Reading Seminar', badge: '' },
      ],
    },
  ],
  Thu: [
    {
      period: 'Period 1',
      time: '8:50 – 9:35',
      classes: [
        { title: 'Data Structures & SQL', detail: 'Rm 402 · Computer Dept', badge: '' },
        { title: 'English Core', detail: 'Rm 119 · Debate Prep', badge: '' },
      ],
    },
    {
      period: 'Period 2',
      time: '9:40 – 10:25',
      classes: [
        { title: 'Organic Chemistry', detail: 'Lab B · Senior Wing', badge: '' },
        { title: 'Sozni & Visual Arts', detail: 'Art Studio · Design', badge: '' },
      ],
    },
    {
      period: 'Period 3',
      time: '10:35 – 11:20',
      classes: [
        { title: 'Mathematics (NCERT)', detail: 'Rm 301 · Core Maths', badge: '' },
        { title: 'Urdu & Kashmiri Lit.', detail: 'Rm 108 · Grammar', badge: '' },
      ],
    },
    {
      period: 'Period 4',
      time: '11:25 – 12:10',
      classes: [
        { title: 'Biology Honours', detail: 'Lab 204 · Lab Seminar', badge: '' },
        { title: 'Social Science', detail: 'Rm 114 · Civics', badge: '' },
      ],
    },
  ],
  Fri: [
    {
      period: 'Period 1',
      time: '8:50 – 9:35',
      classes: [
        { title: 'Friday Science Colloquium', detail: 'Main Hall · Science Dept', badge: '' },
        { title: 'Kashmiri Prose Seminar', detail: 'Rm 118 · Humanities', badge: '' },
      ],
    },
    {
      period: 'Period 2',
      time: '9:40 – 10:25',
      classes: [
        { title: 'Olympiad Maths Workshop', detail: 'Rm 301 · Problem Solving', badge: '' },
        { title: 'Civics & Constitution', detail: 'Rm 114 · Social Studies', badge: '' },
      ],
    },
    {
      period: 'Period 3',
      time: '10:35 – 11:20',
      classes: [
        { title: 'Atal Tinkering Lab', detail: 'Lab 402 · Robotics', badge: '' },
        { title: 'Papier-Mâché Craft', detail: 'Art Studio · Heritage Arts', badge: '' },
      ],
    },
    {
      period: 'Period 4',
      time: '11:25 – 12:10',
      classes: [
        { title: 'School Assembly', detail: 'Main Courtyard · Principal Desk', badge: '' },
        { title: 'Early Friday Dispersal', detail: 'School buses depart 12:30 PM', badge: '' },
      ],
    },
  ],
};

function sanitizeTimetable(raw) {
  if (!raw || typeof raw !== 'object') {
    return structuredClone(DEFAULT_TIMETABLE);
  }
  const result = {};
  for (const day of TIMETABLE_DAYS) {
    const rawPeriods = Array.isArray(raw[day]) ? raw[day] : DEFAULT_TIMETABLE[day];
    result[day] = rawPeriods.slice(0, 8).map((p, pIdx) => {
      const periodName = cleanString(p?.period, 40) || `Period ${pIdx + 1}`;
      const time = cleanString(p?.time, 40) || '9:00 – 9:45';
      const rawClasses = Array.isArray(p?.classes) ? p.classes : [];
      const classes = rawClasses
        .slice(0, 6)
        .map((c) => {
          const title = cleanString(c?.title, 80);
          if (!title) return null;
          const badgeRaw = cleanString(c?.badge, 20);
          return {
            title,
            detail: cleanString(c?.detail, 120) || 'Room TBD',
            badge: ALLOWED_SLOT_BADGES.has(badgeRaw) ? badgeRaw : '',
          };
        })
        .filter(Boolean);
      return {
        period: periodName,
        time,
        isLive: Boolean(p?.isLive),
        classes: classes.length > 0 ? classes : [{ title: 'Free Period', detail: 'Unassigned', badge: '' }],
      };
    });
  }
  return result;
}

export async function updateTimetableInDb(schoolId, rawTimetable) {
  const safeSchoolId = cleanString(schoolId, 60);
  const safeTimetable = sanitizeTimetable(rawTimetable);
  if (dbMode === 'mongodb') {
    await SchoolModel.updateOne(
      { id: safeSchoolId },
      { $set: { timetable: safeTimetable } }
    );
    return safeTimetable;
  }
  localState.schools = localState.schools.map((s) =>
    s.id === safeSchoolId ? { ...s, timetable: safeTimetable } : s
  );
  persistLocalStore();
  return safeTimetable;
}

export async function resetTimetableInDb(schoolId) {
  const safeSchoolId = cleanString(schoolId, 60);
  if (dbMode === 'mongodb') {
    await SchoolModel.updateOne({ id: safeSchoolId }, { $set: { timetable: null } });
    return structuredClone(DEFAULT_TIMETABLE);
  }
  localState.schools = localState.schools.map((s) =>
    s.id === safeSchoolId ? { ...s, timetable: null } : s
  );
  persistLocalStore();
  return structuredClone(DEFAULT_TIMETABLE);
}

function buildNotificationsForRole({
  role,
  invoices = [],
  leaveRequests = [],
  notices = [],
  careItems = [],
  assignments = [],
  triageItems = [],
  rollSubmissions = {},
}) {
  const items = [];

  if (role === 'admin' || role === 'faculty') {
    const openRolls = Object.entries(rollSubmissions || {}).filter(([, meta]) => !meta?.submitted);
    if (openRolls.length > 0) {
      items.push({
        id: 'notif-open-rolls',
        category: 'Attendance',
        title: `${openRolls.length} morning roll${openRolls.length === 1 ? '' : 's'} pending`,
        detail: openRolls
          .map(([sec, meta]) => meta?.sectionLabel || (sec === '11a' ? 'Class XI-A' : 'Class X-B'))
          .join(', '),
        tone: 'warning',
        targetView: role === 'faculty' ? 'attendance-roll' : 'overview',
      });
    }
    const openTriage = triageItems.filter((t) => !t.nudged).length;
    if (openTriage > 0 && openRolls.length === 0) {
      items.push({
        id: 'notif-triage',
        category: 'Attendance',
        title: `${openTriage} homeroom${openTriage === 1 ? '' : 's'} awaiting verification`,
        detail: 'Review on Morning Overview',
        tone: 'warning',
        targetView: 'overview',
      });
    }
  }

  const pendingVerification = invoices.filter((i) => i.status === 'Pending Verification');
  if (pendingVerification.length > 0 && (role === 'admin' || role === 'finance')) {
    items.push({
      id: 'notif-utr-verify',
      category: 'Fees',
      title: `${pendingVerification.length} UTR / challan submission${pendingVerification.length === 1 ? '' : 's'} awaiting verification`,
      detail: 'Confirm bank credit before issuing official receipts',
      tone: 'warning',
      targetView: 'fees',
    });
  }

  if (pendingVerification.length > 0 && (role === 'parent' || role === 'student')) {
    const firstPending = pendingVerification[0];
    items.push({
      id: 'notif-utr-pending',
      category: 'Fees',
      title: `${pendingVerification.length} payment${pendingVerification.length === 1 ? '' : 's'} under Accounts review`,
      detail: firstPending?.paymentRef
        ? `UTR: ${firstPending.paymentRef} · Provisional acknowledgment ready`
        : 'Awaiting verification before official receipt is issued',
      tone: 'info',
      targetView: 'fees',
    });
  }

  const overdueOrDue = invoices.filter((i) => i.status === 'Overdue' || String(i.status || '').startsWith('Due'));
  if (overdueOrDue.length > 0 && (role === 'parent' || role === 'student')) {
    items.push({
      id: 'notif-fee-due',
      category: 'Fees',
      title: `${overdueOrDue.length} fee challan${overdueOrDue.length === 1 ? '' : 's'} open`,
      detail:
        role === 'parent'
          ? overdueOrDue[0]?.feeHead || 'Pay online or submit UTR in Fees'
          : overdueOrDue[0]?.feeHead || 'View status in Fees (paid by parent)',
      tone: overdueOrDue.some((i) => i.status === 'Overdue') ? 'error' : 'warning',
      targetView: 'fees',
    });
  }

  const pendingLeaves = leaveRequests.filter((lv) => lv.status === 'Pending');
  if (pendingLeaves.length > 0) {
    items.push({
      id: 'notif-leaves',
      category: 'Leave',
      title: `${pendingLeaves.length} pending leave / gate-pass request${pendingLeaves.length === 1 ? '' : 's'}`,
      detail: pendingLeaves[0]?.applicantName ? `Latest: ${pendingLeaves[0].applicantName}` : 'Review request queue',
      tone: 'info',
      targetView: 'overview',
    });
  }

  const openCare = careItems.filter((c) => c.status === 'Open');
  if (openCare.length > 0 && (role === 'school_admin' || role === 'admin' || role === 'finance')) {
    items.push({
      id: 'notif-care',
      category: 'Care Desk',
      title: `${openCare.length} open care desk entr${openCare.length === 1 ? 'y' : 'ies'}`,
      detail: openCare[0]?.title || 'Bus, clinic, or gate follow-up',
      tone: 'info',
      targetView: 'care',
    });
  }

  if (role === 'student' || role === 'parent') {
    const recentHw = assignments.slice(0, 1)[0];
    if (recentHw) {
      items.push({
        id: `notif-hw-${recentHw.id}`,
        category: 'Homework',
        title: recentHw.title,
        detail: `${recentHw.subject} · Due ${recentHw.dueDate}`,
        tone: 'info',
        targetView: 'overview',
      });
    }
  }

  for (const nt of notices.slice(0, 2)) {
    items.push({
      id: `notif-notice-${nt.id}`,
      category: nt.priority === 'Urgent' ? 'Urgent Circular' : 'Circular',
      title: nt.title,
      detail: `${nt.authorName || 'School Office'} · ${nt.dateLabel || ''}`,
      tone: nt.priority === 'Urgent' ? 'error' : 'info',
      targetView: 'overview',
    });
  }

  return items.slice(0, 8);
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
  logoShape: 'rounded',
  logoFit: 'contain',
  fontStyle: 'editorial',
  cornerStyle: 'soft',
  tagline: 'Academic Excellence & Student Care',
};

const DEFAULT_BILLING = {
  planType: 'subscription',
  billingCycle: 'annual',
  planTier: 'Growth',
  planName: '',
  amountINR: 96000,
  setupFeeINR: 0,
  amcAnnualINR: 0,
  discountType: 'none',
  discountValue: 0,
  gstRate: 0,
  status: 'Active',
  startDate: '',
  renewalDate: 'Oct 2027',
  renewalIsoDate: '',
  trialEndsAt: '',
  gracePeriodDays: 7,
  autoRenew: true,
  seatLimit: 1500,
  staffSeatLimit: 0,
  busFleetLimit: 0,
  enforceSeatLimit: false,
  supportTier: 'Standard',
  paymentTerms: 'Prepaid',
  contractRef: '',
  includedFeatures: '',
  customNotes: '',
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
  if (/^https:\/\/[^\s<>"']{4,500}$/i.test(trimmed)) {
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
    logoShape: ['rounded', 'circle'].includes(input.logoShape) ? input.logoShape : base.logoShape,
    logoFit: ['contain', 'cover'].includes(input.logoFit) ? input.logoFit : base.logoFit,
    fontStyle: ['editorial', 'modern'].includes(input.fontStyle) ? input.fontStyle : base.fontStyle,
    cornerStyle: ['soft', 'crisp'].includes(input.cornerStyle) ? input.cornerStyle : base.cornerStyle,
    tagline: cleanString(input.tagline, 100) || base.tagline,
  };
}

function parseOptionalNumber(val, fallback, { min = 0, max = Infinity, round = true } = {}) {
  if (val === undefined || val === null || val === '') return fallback;
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  const clamped = Math.min(max, Math.max(min, num));
  return round ? Math.round(clamped) : clamped;
}

function sanitizeIsoDate(val, fallback = '') {
  if (val === undefined) return fallback;
  if (typeof val !== 'string') return '';
  const trimmed = val.trim();
  if (!trimmed) return '';
  return /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? trimmed : fallback;
}

function sanitizeBilling(input = {}, current = {}) {
  const base = { ...DEFAULT_BILLING, ...current };
  const planType = ['subscription', 'one_time'].includes(input.planType)
    ? input.planType
    : base.planType;
  const validSubCycles = ['monthly', 'quarterly', 'half_yearly', 'annual'];
  const billingCycle =
    planType === 'one_time'
      ? 'one_time'
      : validSubCycles.includes(input.billingCycle)
        ? input.billingCycle
        : validSubCycles.includes(base.billingCycle)
          ? base.billingCycle
          : 'annual';
  const planTier = ['Starter', 'Growth', 'Enterprise', 'Custom'].includes(input.planTier)
    ? input.planTier
    : base.planTier;
  const planName =
    input.planName !== undefined ? cleanString(input.planName, 80) : cleanString(base.planName, 80);
  const amountINR = parseOptionalNumber(input.amountINR, base.amountINR, { min: 0 });
  const setupFeeINR = parseOptionalNumber(input.setupFeeINR, base.setupFeeINR || 0, { min: 0 });
  const amcAnnualINR =
    planType === 'one_time'
      ? parseOptionalNumber(input.amcAnnualINR, base.amcAnnualINR || 0, { min: 0 })
      : 0;
  const discountType = ['none', 'flat', 'percent'].includes(input.discountType)
    ? input.discountType
    : ['none', 'flat', 'percent'].includes(base.discountType)
      ? base.discountType
      : 'none';
  const discountValue =
    discountType === 'none'
      ? 0
      : parseOptionalNumber(input.discountValue, base.discountValue || 0, {
          min: 0,
          max: discountType === 'percent' ? 100 : amountINR,
          round: discountType !== 'percent',
        });
  const gstRate = parseOptionalNumber(input.gstRate, base.gstRate || 0, {
    min: 0,
    max: 28,
    round: false,
  });
  const seatLimit = parseOptionalNumber(input.seatLimit, base.seatLimit || 1500, { min: 10 });
  const staffSeatLimit = parseOptionalNumber(input.staffSeatLimit, base.staffSeatLimit || 0, {
    min: 0,
  });
  const busFleetLimit = parseOptionalNumber(input.busFleetLimit, base.busFleetLimit || 0, {
    min: 0,
  });
  const enforceSeatLimit =
    typeof input.enforceSeatLimit === 'boolean'
      ? input.enforceSeatLimit
      : Boolean(base.enforceSeatLimit);
  const status = ['Active', 'Trial', 'Pending', 'Suspended'].includes(input.status)
    ? input.status
    : base.status;
  const renewalDate =
    input.renewalDate !== undefined
      ? cleanString(input.renewalDate, 60) ||
        (planType === 'one_time' ? 'Perpetual License' : base.renewalDate)
      : planType === 'one_time'
        ? base.renewalDate || 'Perpetual License'
        : base.renewalDate;
  const startDate = sanitizeIsoDate(input.startDate, base.startDate || '');
  const renewalIsoDate = sanitizeIsoDate(input.renewalIsoDate, base.renewalIsoDate || '');
  const trialEndsAt = sanitizeIsoDate(input.trialEndsAt, base.trialEndsAt || '');
  const gracePeriodDays = parseOptionalNumber(input.gracePeriodDays, base.gracePeriodDays ?? 7, {
    min: 0,
    max: 90,
  });
  const autoRenew =
    planType === 'one_time'
      ? false
      : typeof input.autoRenew === 'boolean'
        ? input.autoRenew
        : base.autoRenew !== false;
  const supportTier = ['Standard', 'Priority', 'Dedicated'].includes(input.supportTier)
    ? input.supportTier
    : ['Standard', 'Priority', 'Dedicated'].includes(base.supportTier)
      ? base.supportTier
      : 'Standard';
  const paymentTerms =
    input.paymentTerms !== undefined
      ? cleanString(input.paymentTerms, 40) || 'Prepaid'
      : cleanString(base.paymentTerms, 40) || 'Prepaid';
  const contractRef =
    input.contractRef !== undefined
      ? cleanString(input.contractRef, 60)
      : cleanString(base.contractRef, 60);
  const includedFeatures =
    input.includedFeatures !== undefined
      ? cleanString(input.includedFeatures, 400)
      : cleanString(base.includedFeatures, 400);
  const customNotes =
    input.customNotes !== undefined
      ? cleanString(input.customNotes, 600)
      : cleanString(base.customNotes, 600);

  return {
    planType,
    billingCycle,
    planTier,
    planName,
    amountINR,
    setupFeeINR,
    amcAnnualINR,
    discountType,
    discountValue,
    gstRate,
    status,
    startDate,
    renewalDate,
    renewalIsoDate,
    trialEndsAt,
    gracePeriodDays,
    autoRenew,
    seatLimit,
    staffSeatLimit,
    busFleetLimit,
    enforceSeatLimit,
    supportTier,
    paymentTerms,
    contractRef,
    includedFeatures,
    customNotes,
  };
}

function formatPublicBilling(rawBilling = {}) {
  const billing = sanitizeBilling(rawBilling, {});
  // Strip provider-internal notes from school-facing workspace snapshots
  const { customNotes: _internalNotes, ...publicFields } = billing;
  return publicFields;
}

function computeSchoolBillingBreakdown(billing, schoolDoc) {
  const baseRawINR = billing.amountINR || 0;
  const discountINR =
    billing.discountType === 'flat'
      ? Math.min(baseRawINR, Math.round(billing.discountValue || 0))
      : billing.discountType === 'percent'
        ? Math.round((baseRawINR * Math.min(100, billing.discountValue || 0)) / 100)
        : 0;
  const baseNetINR = Math.max(0, baseRawINR - discountINR);
  const cycleMonths = getBillingCycleMonths(billing.billingCycle);
  const baseMonthlyINR =
    billing.planType === 'one_time' || cycleMonths <= 0 ? 0 : Math.round(baseNetINR / cycleMonths);
  const amcMonthlyINR =
    billing.planType === 'one_time' && billing.amcAnnualINR > 0
      ? Math.round(billing.amcAnnualINR / 12)
      : 0;
  const addonMonthlyINR = computeSchoolAddonMrrINR(
    { ...schoolDoc, billing: { ...billing, status: 'Active' } },
    { includeTrial: true }
  );
  const addonOneTimeINR = computeSchoolAddonOneTimeINR(schoolDoc);
  const oneTimeBaseNetINR = billing.planType === 'one_time' ? baseNetINR : 0;
  const oneTimeExGstINR = oneTimeBaseNetINR + (billing.setupFeeINR || 0) + addonOneTimeINR;
  const gstRate = Number(billing.gstRate) || 0;
  const recurringMonthlyExGstINR = baseMonthlyINR + amcMonthlyINR + addonMonthlyINR;
  const recurringMonthlyGstINR = Math.round((recurringMonthlyExGstINR * gstRate) / 100);
  const oneTimeGstINR = Math.round((oneTimeExGstINR * gstRate) / 100);
  return {
    baseRawINR,
    discountINR,
    baseNetINR,
    baseMonthlyINR,
    amcMonthlyINR,
    addonMonthlyINR,
    addonOneTimeINR,
    recurringMonthlyExGstINR,
    recurringMonthlyGstINR,
    recurringMonthlyIncGstINR: recurringMonthlyExGstINR + recurringMonthlyGstINR,
    oneTimeBaseNetINR,
    oneTimeExGstINR,
    oneTimeGstINR,
    oneTimeIncGstINR: oneTimeExGstINR + oneTimeGstINR,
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
    modules: normalizeModuleToggles(schoolDoc.modules, {}),
    moduleEntitlements: normalizeModuleEntitlements(schoolDoc.moduleEntitlements, {}),
    activeModules: computeActiveModulesMap(schoolDoc),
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

  const staffRoles = ['school_admin', 'admin', 'faculty', 'finance'];
  if (staffRoles.includes(role)) {
    const school = await getSchoolRecord(safeSchoolId);
    const billing = sanitizeBilling(school?.billing, {});
    if (billing.enforceSeatLimit && billing.staffSeatLimit > 0) {
      const currentStaffCount =
        dbMode === 'mongodb'
          ? await SchoolUserModel.countDocuments({
              schoolId: safeSchoolId,
              role: { $in: staffRoles },
              status: { $ne: 'Disabled' },
            })
          : localState.users.filter(
              (u) =>
                u.schoolId === safeSchoolId &&
                staffRoles.includes(u.role) &&
                u.status !== 'Disabled'
            ).length;
      if (currentStaffCount >= billing.staffSeatLimit) {
        return {
          error: `Staff seat limit reached (${currentStaffCount}/${billing.staffSeatLimit}). Contact Cutting Edge Enterprise to expand your plan.`,
        };
      }
    }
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

  const staffRoles = ['school_admin', 'admin', 'faculty', 'finance'];
  const studentCountsBySchool = {};
  const staffCountsBySchool = {};
  if (dbMode === 'mongodb') {
    const [studentAgg, staffAgg] = await Promise.all([
      StudentModel.aggregate([{ $group: { _id: '$schoolId', count: { $sum: 1 } } }]),
      SchoolUserModel.aggregate([
        { $match: { role: { $in: staffRoles }, status: { $ne: 'Disabled' } } },
        { $group: { _id: '$schoolId', count: { $sum: 1 } } },
      ]),
    ]);
    for (const row of studentAgg) studentCountsBySchool[row._id] = row.count;
    for (const row of staffAgg) staffCountsBySchool[row._id] = row.count;
  } else {
    for (const st of localState.students) {
      studentCountsBySchool[st.schoolId] = (studentCountsBySchool[st.schoolId] || 0) + 1;
    }
    for (const u of localState.users) {
      if (staffRoles.includes(u.role) && u.status !== 'Disabled') {
        staffCountsBySchool[u.schoolId] = (staffCountsBySchool[u.schoolId] || 0) + 1;
      }
    }
  }

  const schools = allSchools.map((s) => {
    const billing = sanitizeBilling(s.billing, {});
    const branding = sanitizeBranding(s.branding, {});
    const breakdown = computeSchoolBillingBreakdown(billing, s);
    const currentStudentsCount = (s.baselineStudentCount || 0) + (studentCountsBySchool[s.id] || 0);
    const currentStaffCount = staffCountsBySchool[s.id] || 0;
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
      billingBreakdown: breakdown,
      modules: normalizeModuleToggles(s.modules, {}),
      moduleEntitlements: normalizeModuleEntitlements(s.moduleEntitlements, {}),
      activeModules: computeActiveModulesMap(s),
      addonMrrINR: computeSchoolAddonMrrINR(s),
      addonOneTimeINR: computeSchoolAddonOneTimeINR(s),
      protectedRoles: getProtectedRolesMap(s, envPasscode),
      baselineStudentCount: s.baselineStudentCount || 0,
      currentStudentsCount,
      currentStaffCount,
    };
  });

  const activeSchools = schools.filter((s) => s.billing.status === 'Active').length;
  const trialSchools = schools.filter((s) => s.billing.status === 'Trial').length;
  const pendingSchools = schools.filter((s) => s.billing.status === 'Pending').length;
  const suspendedSchools = schools.filter((s) => s.billing.status === 'Suspended').length;
  const subscriptionSchools = schools.filter((s) => s.billing.planType === 'subscription');
  const oneTimeSchools = schools.filter((s) => s.billing.planType === 'one_time');

  const baseMrrINR = schools.reduce((sum, s) => {
    if (s.billing.status !== 'Active') return sum;
    return sum + (s.billingBreakdown.baseMonthlyINR || 0) + (s.billingBreakdown.amcMonthlyINR || 0);
  }, 0);
  const addonMrrINR = schools.reduce((sum, s) => {
    if (s.billing.status !== 'Active') return sum;
    return sum + (s.billingBreakdown.addonMonthlyINR || 0);
  }, 0);
  const mrrINR = baseMrrINR + addonMrrINR;
  const trialPipelineMrrINR = schools.reduce((sum, s) => {
    if (s.billing.status !== 'Trial') return sum;
    return sum + (s.billingBreakdown.recurringMonthlyExGstINR || 0);
  }, 0);
  const oneTimeRevenueINR = schools.reduce(
    (sum, s) =>
      sum +
      (s.billing.status === 'Suspended' ? 0 : s.billingBreakdown.oneTimeExGstINR || 0),
    0
  );
  const totalSeats = schools.reduce((sum, s) => sum + (s.billing.seatLimit || 0), 0);
  const usedSeats = schools.reduce((sum, s) => sum + (s.currentStudentsCount || 0), 0);

  const globalModules = Object.fromEntries(
    MODULE_CATALOG.map((m) => [m.id, isModuleGloballyEnabled(m.id)])
  );

  return {
    dbMode,
    syncedAt: new Date().toISOString(),
    moduleCatalog: MODULE_CATALOG,
    globalModules,
    summary: {
      totalSchools: schools.length,
      activeSchools,
      trialSchools,
      pendingSchools,
      suspendedSchools,
      subscriptionCount: subscriptionSchools.length,
      oneTimeCount: oneTimeSchools.length,
      baseMrrINR,
      addonMrrINR,
      mrrINR,
      trialPipelineMrrINR,
      oneTimeRevenueINR,
      totalSeats,
      usedSeats,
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
    modules: normalizeModuleToggles(input.modules, {}),
    moduleEntitlements: normalizeModuleEntitlements(input.moduleEntitlements, {}),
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
  const prevEntitlements = normalizeModuleEntitlements(existing.moduleEntitlements || {}, {});
  const nextEntitlements = normalizeModuleEntitlements(
    input.moduleEntitlements || {},
    existing.moduleEntitlements || {}
  );
  const nextModules = normalizeModuleToggles(input.modules || {}, existing.modules || {});
  for (const meta of MODULE_CATALOG) {
    const toggleKey = `${meta.id}Enabled`;
    if (!nextEntitlements[meta.id]?.licensed) {
      // Revoking a paid add-on entitlement immediately deactivates its runtime toggle
      nextModules[toggleKey] = false;
    } else if (
      !prevEntitlements[meta.id]?.licensed &&
      typeof input.modules?.[toggleKey] !== 'boolean'
    ) {
      // Newly licensing or re-licensing a module activates it immediately by default
      nextModules[toggleKey] = true;
    }
  }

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
          moduleEntitlements: nextEntitlements,
          modules: nextModules,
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
          moduleEntitlements: nextEntitlements,
          modules: nextModules,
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
  const studentId = String(rollEntry?.studentId || '').toLowerCase();
  const nameLower = String(rollEntry?.name || '').toLowerCase();

  const matchedStudent =
    students.find((s) => s.id && (studentId === String(s.id).toLowerCase() || code.includes(String(s.id).toLowerCase()))) ||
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

function buildSectionRollSubmissions(cleanSchool, todayLogs = [], schoolUsers = []) {
  const todayIso = getServerTodayIso();
  const storedMap =
    cleanSchool?.rollSubmissions && typeof cleanSchool.rollSubmissions === 'object'
      ? cleanSchool.rollSubmissions
      : {};
  const result = {};
  for (const sec of ['10b', '11a']) {
    const log = todayLogs.find((l) => l.section === sec && l.date === todayIso);
    const stored = storedMap[`${todayIso}:${sec}`] || storedMap[sec] || null;
    const assignedTeacher = (schoolUsers || []).find(
      (u) =>
        u.role === 'faculty' &&
        u.status !== 'Disabled' &&
        Array.isArray(u.assignedSections) &&
        u.assignedSections.includes(sec)
    );
    const defaultLabel = sec === '11a' ? 'Class XI-A' : 'Class X-B';
    const defaultRoom = sec === '11a' ? 'Period 1 · Room 302' : 'Period 1 · Bio Lab 204';
    const teacherName =
      log?.submittedByName ||
      stored?.submittedByName ||
      assignedTeacher?.name ||
      (sec === '10b' ? cleanSchool.facultyName || 'Class Teacher' : 'Class Teacher');
    result[sec] = {
      section: sec,
      sectionLabel: defaultLabel,
      date: todayIso,
      teacherName,
      room: stored?.room || defaultRoom,
      submitted: Boolean(log ? log.submitted : stored?.submitted),
      submittedAt: log?.submittedAt || stored?.submittedAt || '',
      submittedByName: log?.submittedByName || stored?.submittedByName || '',
    };
  }
  return result;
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
  attendanceLogs = [],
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
  const rollSubmissions = buildSectionRollSubmissions(cleanSchool, attendanceLogs, schoolUsers);
  const allSectionsSubmitted =
    Boolean(rollSubmissions['10b']?.submitted) && Boolean(rollSubmissions['11a']?.submitted);
  const anySubmittedAt =
    rollSubmissions['10b']?.submittedAt || rollSubmissions['11a']?.submittedAt || '';
  const activeTimetable = sanitizeTimetable(cleanSchool.timetable);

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
    modules: normalizeModuleToggles(cleanSchool.modules, {}),
    moduleEntitlements: normalizeModuleEntitlements(cleanSchool.moduleEntitlements, {}),
    activeModules: computeActiveModulesMap(cleanSchool),
    gstProfile: {
      gstin: cleanSchool.gstProfile?.gstin || '',
      stateCode: cleanSchool.gstProfile?.stateCode || '01',
      registrationType: cleanSchool.gstProfile?.registrationType || 'exempt_plus_taxable',
      fiscalYearStart: cleanSchool.gstProfile?.fiscalYearStart || '04',
      defaultEduSac: cleanSchool.gstProfile?.defaultEduSac || '9992',
      tuitionExempt: cleanSchool.gstProfile?.tuitionExempt !== false,
    },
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
      todayIso: getServerTodayIso(),
      currentUser,
      school: baseSchoolPublic,
      schools: [formatSchoolPublicSummary(schoolDoc, envPasscode)],
      triageItems: [],
      students: ownedStudents,
      rollStudents: scopedRoll,
      rollSubmitted: false,
      rollSubmittedAt: '',
      rollSubmissions: {},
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
      timetable: activeTimetable,
      notifications: buildNotificationsForRole({
        role,
        students: ownedStudents,
        invoices: scopedInvoices,
        leaveRequests: scopedLeaves,
        notices: scopedNotices,
        careItems: scopedCare,
        assignments: scopedAssignments,
        triageItems: [],
        rollSubmissions: {},
      }),
      parentLabFeePaid: role === 'parent' ? ownedStudents.length > 0 && ownedStudents.every((s) => Boolean(s.excursionFeePaid)) : false,
      parentSlipSigned: role === 'parent' ? ownedStudents.length > 0 && ownedStudents.every((s) => Boolean(s.excursionSlipSigned)) : false,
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

    const scopedRollSubmissions = {};
    for (const sec of ['10b', '11a']) {
      if (assignedSections.has(sec)) {
        scopedRollSubmissions[sec] = rollSubmissions[sec];
      }
    }
    const scopedSectionKeys = Object.keys(scopedRollSubmissions);
    const facultyRollSubmitted =
      scopedSectionKeys.length > 0 &&
      scopedSectionKeys.every((sec) => Boolean(scopedRollSubmissions[sec]?.submitted));
    const facultyRollSubmittedAt =
      scopedSectionKeys.map((sec) => scopedRollSubmissions[sec]?.submittedAt).find(Boolean) || '';

    return {
      dbMode,
      syncedAt: new Date().toISOString(),
      todayIso: getServerTodayIso(),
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
      rollSubmitted: facultyRollSubmitted,
      rollSubmittedAt: facultyRollSubmittedAt,
      rollSubmissions: scopedRollSubmissions,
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
      timetable: activeTimetable,
      notifications: buildNotificationsForRole({
        role,
        students: scopedStudents,
        invoices: [],
        leaveRequests: scopedLeaves,
        notices: scopedNotices,
        careItems,
        assignments: scopedAssignments,
        triageItems: triageItems.filter(
          (t) => Boolean(teacherName && String(t.teacher || '').toLowerCase() === teacherName)
        ),
        rollSubmissions: scopedRollSubmissions,
      }),
      parentLabFeePaid: false,
      parentSlipSigned: false,
    };
  }

  // ACCOUNTANT (finance): invoices + fee metrics + billing-safe student summaries only
  if (role === 'finance') {
    return {
      dbMode,
      syncedAt: new Date().toISOString(),
      todayIso: getServerTodayIso(),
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
      rollSubmitted: false,
      rollSubmittedAt: '',
      rollSubmissions: {},
      gradebook: { '10b': [], '11a': [] },
      publishedSections: cleanSchool.publishedSections || { '10b': false, '11a': false },
      invoices,
      assignments: [],
      leaveRequests: leaveRequests.filter((lv) => auth?.userId && lv.applicantId === auth.userId),
      notices: notices.filter((nt) => ['all', 'staff', 'parents'].includes(nt.audience)),
      careItems: careItems.filter((c) => c.category === 'Note' || c.category === 'Bus'),
      settings: cleanSchool.settings || DEFAULT_SETTINGS,
      timetable: activeTimetable,
      notifications: buildNotificationsForRole({
        role,
        students,
        invoices,
        leaveRequests: leaveRequests.filter((lv) => auth?.userId && lv.applicantId === auth.userId),
        notices: notices.filter((nt) => ['all', 'staff', 'parents'].includes(nt.audience)),
        careItems: careItems.filter((c) => c.category === 'Note' || c.category === 'Bus'),
        assignments: [],
        triageItems: [],
        rollSubmissions: {},
      }),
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
      todayIso: getServerTodayIso(),
      currentUser,
      school: {
        ...cleanSchool,
        schoolAdminName: cleanSchool.schoolAdminName || 'School Admin Desk',
        schoolAdminEmail: cleanSchool.schoolAdminEmail || 'admin@school.edu.in',
        branding: publicBranding,
        modules: normalizeModuleToggles(cleanSchool.modules, {}),
        moduleEntitlements: normalizeModuleEntitlements(cleanSchool.moduleEntitlements, {}),
        activeModules: computeActiveModulesMap(cleanSchool),
        protectedRoles: getProtectedRolesMap(schoolDoc, envPasscode),
        metrics: fullMetrics,
      },
      schools: [formatSchoolPublicSummary(schoolDoc, envPasscode)],
      staffDirectory,
      triageItems,
      students,
      rollStudents: enrichedRollStudents,
      rollSubmitted: allSectionsSubmitted,
      rollSubmittedAt: anySubmittedAt,
      rollSubmissions,
      gradebook: { '10b': grade10b, '11a': grade11a },
      publishedSections: cleanSchool.publishedSections || { '10b': false, '11a': false },
      invoices,
      assignments,
      leaveRequests,
      notices,
      careItems,
      settings: cleanSchool.settings || DEFAULT_SETTINGS,
      timetable: activeTimetable,
      notifications: buildNotificationsForRole({
        role,
        students,
        invoices,
        leaveRequests,
        notices,
        careItems,
        assignments,
        triageItems,
        rollSubmissions,
      }),
      parentLabFeePaid: false,
      parentSlipSigned: false,
    };
  }

  // SCHOOL ADMIN (school_admin): school setup, SaaS license summary, user account management
  return {
    dbMode,
    syncedAt: new Date().toISOString(),
    todayIso: getServerTodayIso(),
    currentUser,
    school: {
      ...cleanSchool,
      schoolAdminName: cleanSchool.schoolAdminName || 'School Admin Desk',
      schoolAdminEmail: cleanSchool.schoolAdminEmail || 'admin@school.edu.in',
      branding: publicBranding,
      billing: formatPublicBilling(cleanSchool.billing),
      modules: normalizeModuleToggles(cleanSchool.modules, {}),
      moduleEntitlements: normalizeModuleEntitlements(cleanSchool.moduleEntitlements, {}),
      activeModules: computeActiveModulesMap(cleanSchool),
      protectedRoles: getProtectedRolesMap(schoolDoc, envPasscode),
      metrics: fullMetrics,
    },
    schools,
    schoolUsers: schoolUsers || [],
    triageItems,
    students,
    rollStudents: enrichedRollStudents,
    rollSubmitted: allSectionsSubmitted,
    rollSubmittedAt: anySubmittedAt,
    rollSubmissions,
    gradebook: { '10b': grade10b, '11a': grade11a },
    publishedSections: cleanSchool.publishedSections || { '10b': false, '11a': false },
    invoices,
    assignments,
    leaveRequests,
    notices,
    careItems,
    settings: cleanSchool.settings || DEFAULT_SETTINGS,
    timetable: activeTimetable,
    notifications: buildNotificationsForRole({
      role,
      students,
      invoices,
      leaveRequests,
      notices,
      careItems,
      assignments,
      triageItems,
      rollSubmissions,
    }),
    parentLabFeePaid: false,
    parentSlipSigned: false,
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
      attendanceLogs,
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
        : SchoolUserModel.find({ schoolId: safeId, role: 'faculty', status: 'Active' }).lean(),
      AttendanceLogModel.find({ schoolId: safeId, date: getServerTodayIso() }).lean(),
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
      attendanceLogs: (attendanceLogs || []).map(stripMongoFields),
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
  const attendanceLogs = (localState.attendanceLogs || []).filter(
    (l) => l.schoolId === safeId && l.date === getServerTodayIso()
  );
  const schoolUsers =
    effectiveAuth.role === 'school_admin' || effectiveAuth.role === 'admin'
      ? localState.users.filter((u) => u.schoolId === safeId).map(formatUserPublic)
      : localState.users
          .filter((u) => u.schoolId === safeId && u.role === 'faculty' && u.status !== 'Disabled')
          .map(formatUserPublic);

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
    attendanceLogs,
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

  const billing = sanitizeBilling(school.billing, {});
  if (billing.enforceSeatLimit && billing.seatLimit > 0) {
    const existingStudentRecords =
      dbMode === 'mongodb'
        ? await StudentModel.countDocuments({ schoolId: safeSchoolId })
        : localState.students.filter((s) => s.schoolId === safeSchoolId).length;
    const totalStudents = (school.baselineStudentCount || 0) + existingStudentRecords;
    if (totalStudents >= billing.seatLimit) {
      return {
        error: `Student seat limit reached (${totalStudents}/${billing.seatLimit}). Upgrade the school plan to enroll more students.`,
        code: 'SEAT_LIMIT_REACHED',
      };
    }
  }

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
  const targetSection = normalizeSectionFromGrade(grade);
  const busRoute = cleanString(input.busRoute, 60) || 'Parent Pickup';
  const todayLabel = getServerWeekdayDateLabel();
  const nowTime = getServerTimeLabel();

  const openingFeeRaw = Number(input.openingFeeAmount);
  const hasOpeningFee = Number.isFinite(openingFeeRaw) && openingFeeRaw > 0;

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
    gpa: '—',
    busRoute,
    feeStatus: hasOpeningFee ? 'Due' : 'Paid',
    guardianSummary: `${guardianName} · ${guardianPhone}`,
    careNote,
    clinicStatus: 'Cleared',
    allergies: cleanString(input.allergies, 120) || 'None reported',
    afternoonBus: busRoute === 'Parent Pickup' ? 'Parent Pickup · Gate 1' : `${busRoute} · Afternoon`,
    guardians: [{ name: guardianName, relation: 'Primary Guardian', phone: guardianPhone }],
    courses: [
      {
        course: 'Advisory Homeroom · ADV-100',
        code: 'ADV-100',
        teacher: school.facultyName || 'Class Teacher',
        room: 'Room 101',
        period: 'Period 1',
        score: 0,
        letter: '—',
        remark: 'Pending first assessment',
      },
    ],
    attendanceHistory: [
      {
        date: `${todayLabel} · Main Gate`,
        gate: 'Main',
        detail: `Enrolled and checked in at ${nowTime}`,
        status: 'Present',
      },
    ],
    advisorNotes: [],
    excursionFeePaid: false,
    excursionFeePaidAt: '',
    excursionSlipSigned: false,
    excursionSlipSignedAt: '',
  };

  // Sync student into daily Attendance Roll roster
  const newRollEntry = {
    schoolId: safeSchoolId,
    id: `roll-${id.toLowerCase()}`,
    studentId: id,
    section: targetSection,
    initials,
    name,
    code: `${id} · Class ${grade}`,
    gateDetail: `Enrolled ${nowTime}`,
    status: 'present',
  };

  // Sync student into Gradebook for their assigned section
  const newGradeEntry = {
    schoolId: safeSchoolId,
    section: targetSection,
    studentId: id,
    name,
    code: id,
    unit4Lab: 0,
    midterm: 0,
    termAvg: 0,
    letter: '—',
    remark: 'Pending first assessment',
  };

  if (dbMode === 'mongodb') {
    await Promise.all([
      StudentModel.create(newStudent),
      RollStudentModel.updateOne(
        { schoolId: safeSchoolId, id: newRollEntry.id },
        { $setOnInsert: newRollEntry },
        { upsert: true }
      ),
      GradebookEntryModel.updateOne(
        { schoolId: safeSchoolId, section: targetSection, studentId: id },
        { $setOnInsert: newGradeEntry },
        { upsert: true }
      ),
    ]);
  } else {
    localState.students = [newStudent, ...localState.students];
    if (!localState.rollStudents.some((r) => r.schoolId === safeSchoolId && r.id === newRollEntry.id)) {
      localState.rollStudents = [...localState.rollStudents, newRollEntry];
    }
    if (
      !localState.gradebookEntries.some(
        (g) => g.schoolId === safeSchoolId && g.section === targetSection && g.studentId === id
      )
    ) {
      localState.gradebookEntries = [...localState.gradebookEntries, newGradeEntry];
    }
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

  // Provision/link a parent login account automatically if parentEmail provided
  const parentEmail = cleanString(input.parentEmail, 120).toLowerCase();
  if (parentEmail && parentEmail.includes('@')) {
    if (dbMode === 'mongodb') {
      const existingParent = await SchoolUserModel.findOne({
        schoolId: safeSchoolId,
        email: parentEmail,
      });
      if (existingParent && existingParent.role === 'parent') {
        const merged = Array.from(new Set([...(existingParent.linkedStudentIds || []), id]));
        existingParent.linkedStudentIds = merged;
        await existingParent.save();
      } else if (!existingParent) {
        await createSchoolUserInDb(safeSchoolId, {
          email: parentEmail,
          name: guardianName,
          role: 'parent',
          title: `Parent · ${name} (${id})`,
          linkedStudentIds: [id],
        });
      }
    } else {
      const existingIdx = localState.users.findIndex(
        (u) => u.schoolId === safeSchoolId && u.email === parentEmail
      );
      if (existingIdx >= 0 && localState.users[existingIdx].role === 'parent') {
        const currentLinks = localState.users[existingIdx].linkedStudentIds || [];
        localState.users[existingIdx] = {
          ...localState.users[existingIdx],
          linkedStudentIds: Array.from(new Set([...currentLinks, id])),
        };
        persistLocalStore();
      } else if (existingIdx < 0) {
        await createSchoolUserInDb(safeSchoolId, {
          email: parentEmail,
          name: guardianName,
          role: 'parent',
          title: `Parent · ${name} (${id})`,
          linkedStudentIds: [id],
        });
      }
    }
  }

  // Auto-generate opening admission/tuition fee challan if amount provided
  if (hasOpeningFee) {
    await createInvoiceInDb(safeSchoolId, {
      studentId: id,
      studentName: name,
      feeHead: cleanString(input.openingFeeHead, 80) || 'Admission & Term Tuition',
      dueDate: getFutureFullDateLabel(10),
      amount: openingFeeRaw,
      status: 'Due',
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

export async function getStudentByIdInDb(schoolId, studentId) {
  const safeSchoolId = cleanString(schoolId, 60);
  const safeId = cleanString(studentId, 40);
  if (dbMode === 'mongodb') {
    return StudentModel.findOne({ schoolId: safeSchoolId, id: safeId }).lean();
  }
  return (
    localState.students.find((s) => s.schoolId === safeSchoolId && s.id === safeId) || null
  );
}

export async function updateStudentInDb(schoolId, studentId, input = {}) {
  const safeSchoolId = cleanString(schoolId, 60);
  const safeId = cleanString(studentId, 40);
  const existing = await getStudentByIdInDb(safeSchoolId, safeId);
  if (!existing) return null;

  const nextName = input.name !== undefined ? cleanString(input.name, 80) || existing.name : existing.name;
  const nextGrade = input.grade !== undefined ? cleanString(input.grade, 20) || existing.grade : existing.grade;
  const nextAdvisor = input.advisor !== undefined ? cleanString(input.advisor, 80) || existing.advisor : existing.advisor;
  const nextBusRoute = input.busRoute !== undefined ? cleanString(input.busRoute, 60) || 'Parent Pickup' : existing.busRoute;
  const nextAllergies = input.allergies !== undefined ? cleanString(input.allergies, 120) || 'None reported' : existing.allergies;
  const allowedClinic = ['Cleared', 'Monitoring', 'Action Plan', 'MI Room'];
  const nextClinicStatus =
    input.clinicStatus !== undefined && allowedClinic.includes(cleanString(input.clinicStatus, 40))
      ? cleanString(input.clinicStatus, 40)
      : existing.clinicStatus;
  const nextCareNote = input.careNote !== undefined ? cleanString(input.careNote, 160) : existing.careNote;

  const parts = nextName.split(/\s+/).filter(Boolean);
  const nextInitials =
    parts.length >= 2
      ? `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
      : nextName.slice(0, 2).toUpperCase();

  const existingGuardians = Array.isArray(existing.guardians) ? [...existing.guardians] : [];
  const nextGuardianName =
    input.guardianName !== undefined
      ? cleanString(input.guardianName, 80) || existingGuardians[0]?.name || 'Guardian'
      : existingGuardians[0]?.name || 'Guardian';
  const nextGuardianPhone =
    input.guardianPhone !== undefined
      ? cleanString(input.guardianPhone, 30) || existingGuardians[0]?.phone || ''
      : existingGuardians[0]?.phone || '';

  const nextGuardians =
    existingGuardians.length > 0
      ? [{ ...existingGuardians[0], name: nextGuardianName, phone: nextGuardianPhone }, ...existingGuardians.slice(1)]
      : [{ name: nextGuardianName, relation: 'Primary Guardian', phone: nextGuardianPhone }];

  const nextGuardianSummary = nextGuardianPhone
    ? `${nextGuardianName} · ${nextGuardianPhone}`
    : nextGuardianName;
  const nextAfternoonBus =
    nextBusRoute === 'Parent Pickup' ? 'Parent Pickup · Gate 1' : `${nextBusRoute} · Afternoon`;
  const oldSection = normalizeSectionFromGrade(existing.grade);
  const nextSection = normalizeSectionFromGrade(nextGrade);
  const nextCode = `${safeId} · Class ${nextGrade}`;

  const patch = {
    name: nextName,
    initials: nextInitials,
    grade: nextGrade,
    advisor: nextAdvisor,
    busRoute: nextBusRoute,
    afternoonBus: nextAfternoonBus,
    allergies: nextAllergies,
    clinicStatus: nextClinicStatus,
    careNote: nextCareNote,
    guardians: nextGuardians,
    guardianSummary: nextGuardianSummary,
  };

  if (dbMode === 'mongodb') {
    await StudentModel.updateOne({ schoolId: safeSchoolId, id: safeId }, { $set: patch });
    await RollStudentModel.updateMany(
      {
        schoolId: safeSchoolId,
        $or: mongoose.trusted([{ studentId: safeId }, { id: `roll-${safeId.toLowerCase()}` }]),
      },
      {
        $set: {
          studentId: safeId,
          section: nextSection,
          name: nextName,
          initials: nextInitials,
          code: nextCode,
        },
      }
    );
    if (oldSection !== nextSection) {
      const oldGradeRow = await GradebookEntryModel.findOne({
        schoolId: safeSchoolId,
        section: oldSection,
        studentId: safeId,
      }).lean();
      if (oldGradeRow) {
        await GradebookEntryModel.deleteOne({
          schoolId: safeSchoolId,
          section: oldSection,
          studentId: safeId,
        });
        await GradebookEntryModel.updateOne(
          { schoolId: safeSchoolId, section: nextSection, studentId: safeId },
          {
            $setOnInsert: {
              schoolId: safeSchoolId,
              section: nextSection,
              studentId: safeId,
              name: nextName,
              code: safeId,
              unit4Lab: oldGradeRow.unit4Lab ?? 0,
              midterm: oldGradeRow.midterm ?? 0,
              termAvg: oldGradeRow.termAvg ?? 0,
              letter: oldGradeRow.letter || '—',
              remark: oldGradeRow.remark || 'Transferred section',
            },
          },
          { upsert: true }
        );
      }
    } else {
      await GradebookEntryModel.updateMany(
        { schoolId: safeSchoolId, studentId: safeId },
        { $set: { name: nextName } }
      );
    }
    return stripMongoFields({ ...existing, ...patch });
  }

  localState.students = localState.students.map((s) =>
    s.schoolId === safeSchoolId && s.id === safeId ? { ...s, ...patch } : s
  );
  const idLower = safeId.toLowerCase();
  localState.rollStudents = localState.rollStudents.map((r) => {
    if (r.schoolId !== safeSchoolId) return r;
    const match =
      r.studentId === safeId ||
      r.id === `roll-${idLower}` ||
      String(r.code || '').toLowerCase().includes(idLower);
    if (!match) return r;
    return {
      ...r,
      studentId: safeId,
      section: nextSection,
      name: nextName,
      initials: nextInitials,
      code: nextCode,
    };
  });
  localState.gradebookEntries = localState.gradebookEntries.map((g) =>
    g.schoolId === safeSchoolId && g.studentId === safeId
      ? { ...g, name: nextName, section: nextSection }
      : g
  );
  persistLocalStore();
  return { ...existing, ...patch };
}

export async function deleteStudentInDb(schoolId, studentId) {
  const safeSchoolId = cleanString(schoolId, 60);
  const safeId = cleanString(studentId, 40);
  const idLower = safeId.toLowerCase();

  if (dbMode === 'mongodb') {
    const res = await StudentModel.deleteOne({ schoolId: safeSchoolId, id: safeId });
    if (res.deletedCount === 0) return false;
    await Promise.all([
      RollStudentModel.deleteMany({
        schoolId: safeSchoolId,
        $or: mongoose.trusted([
          { studentId: safeId },
          { id: `roll-${idLower}` },
        ]),
      }),
      GradebookEntryModel.deleteMany({ schoolId: safeSchoolId, studentId: safeId }),
      SchoolUserModel.updateMany(
        { schoolId: safeSchoolId, linkedStudentIds: safeId },
        { $pull: { linkedStudentIds: safeId } }
      ),
    ]);
    return true;
  }

  const before = localState.students.length;
  localState.students = localState.students.filter(
    (s) => !(s.schoolId === safeSchoolId && s.id === safeId)
  );
  if (localState.students.length === before) return false;
  localState.rollStudents = localState.rollStudents.filter((r) => {
    if (r.schoolId !== safeSchoolId) return true;
    return !(
      r.studentId === safeId ||
      r.id === `roll-${idLower}` ||
      String(r.code || '').toLowerCase().includes(idLower)
    );
  });
  localState.gradebookEntries = localState.gradebookEntries.filter(
    (g) => !(g.schoolId === safeSchoolId && g.studentId === safeId)
  );
  localState.users = localState.users.map((u) => {
    if (u.schoolId !== safeSchoolId || !Array.isArray(u.linkedStudentIds)) return u;
    if (!u.linkedStudentIds.includes(safeId)) return u;
    return {
      ...u,
      linkedStudentIds: u.linkedStudentIds.filter((sid) => sid !== safeId),
    };
  });
  persistLocalStore();
  return true;
}

async function buildBaseEntriesForSection(schoolId, section) {
  let rollRows;
  let studentRows;
  let gradeRows;
  if (dbMode === 'mongodb') {
    [rollRows, studentRows, gradeRows] = await Promise.all([
      RollStudentModel.find({ schoolId }).sort({ id: 1 }).lean(),
      StudentModel.find({ schoolId }).lean(),
      GradebookEntryModel.find({ schoolId }).lean(),
    ]);
  } else {
    rollRows = localState.rollStudents.filter((r) => r.schoolId === schoolId);
    studentRows = localState.students.filter((s) => s.schoolId === schoolId);
    gradeRows = localState.gradebookEntries.filter((g) => g.schoolId === schoolId);
  }
  const g10b = gradeRows.filter((r) => r.section === '10b');
  const g11a = gradeRows.filter((r) => r.section === '11a');
  const enriched = enrichRollStudentsWithSection(rollRows, studentRows, g10b, g11a);
  return enriched
    .filter((r) => !section || r.section === section)
    .map((r) => ({
      rollId: r.id,
      studentId: r.studentId || '',
      initials: r.initials,
      name: r.name,
      code: r.code,
      gateDetail: r.gateDetail,
      section: r.section,
      status: r.status || 'present',
    }));
}

export async function getAttendanceByDateInDb(schoolId, dateStr, allowedSections = null) {
  const safeSchoolId = cleanString(schoolId, 60);
  const safeDate = isValidIsoDate(dateStr) ? dateStr : getServerTodayIso();
  const todayIso = getServerTodayIso();
  const sections = Array.isArray(allowedSections)
    ? allowedSections.filter((s) => s === '10b' || s === '11a')
    : ['10b', '11a'];

  let logs = [];
  if (dbMode === 'mongodb') {
    logs = await AttendanceLogModel.find({
      schoolId: safeSchoolId,
      date: safeDate,
    }).lean();
  } else {
    logs = (localState.attendanceLogs || []).filter(
      (l) => l.schoolId === safeSchoolId && l.date === safeDate
    );
  }

  const baseRoster = await buildBaseEntriesForSection(safeSchoolId, null);
  const bySection = {};
  const combinedStudents = [];

  for (const sec of sections) {
    const existingLog = logs.find((l) => l.section === sec);
    const secRoster = baseRoster.filter((r) => r.section === sec);
    const entryMap = new Map(
      (existingLog?.entries || []).map((e) => [e.rollId, e])
    );

    const rows = secRoster.map((r) => {
      const saved = entryMap.get(r.rollId);
      const status = saved ? saved.status : safeDate === todayIso ? r.status : 'present';
      return {
        id: r.rollId,
        studentId: r.studentId,
        initials: r.initials,
        name: r.name,
        code: r.code,
        gateDetail: saved?.gateDetail || r.gateDetail,
        section: sec,
        status,
      };
    });

    bySection[sec] = {
      section: sec,
      date: safeDate,
      submitted: Boolean(existingLog?.submitted),
      submittedAt: existingLog?.submittedAt || '',
      submittedByName: existingLog?.submittedByName || '',
      recorded: Boolean(existingLog),
    };
    combinedStudents.push(...rows);
  }

  const submittedKeys = Object.keys(bySection);
  return {
    date: safeDate,
    isToday: safeDate === todayIso,
    rollStudents: combinedStudents,
    rollSubmissions: bySection,
    rollSubmitted:
      submittedKeys.length > 0 && submittedKeys.every((s) => Boolean(bySection[s]?.submitted)),
    rollSubmittedAt:
      submittedKeys.map((s) => bySection[s]?.submittedAt).find(Boolean) || '',
  };
}

async function upsertAttendanceLogRecord(safeSchoolId, safeDate, section, updater) {
  if (dbMode === 'mongodb') {
    let existing = await AttendanceLogModel.findOne({
      schoolId: safeSchoolId,
      date: safeDate,
      section,
    });
    if (!existing) {
      const baseEntries = await buildBaseEntriesForSection(safeSchoolId, section);
      existing = new AttendanceLogModel({
        schoolId: safeSchoolId,
        date: safeDate,
        section,
        submitted: false,
        submittedAt: '',
        submittedById: '',
        submittedByName: '',
        entries: baseEntries.map((e) => ({
          rollId: e.rollId,
          studentId: e.studentId,
          name: e.name,
          code: e.code,
          gateDetail: e.gateDetail,
          status: e.status,
        })),
      });
    }
    updater(existing);
    existing.markModified('entries');
    await existing.save();
    return stripMongoFields(existing.toObject());
  }

  const list = localState.attendanceLogs || [];
  let idx = list.findIndex(
    (l) => l.schoolId === safeSchoolId && l.date === safeDate && l.section === section
  );
  let record;
  if (idx >= 0) {
    record = structuredClone(list[idx]);
  } else {
    const baseEntries = await buildBaseEntriesForSection(safeSchoolId, section);
    record = {
      schoolId: safeSchoolId,
      date: safeDate,
      section,
      submitted: false,
      submittedAt: '',
      submittedById: '',
      submittedByName: '',
      entries: baseEntries.map((e) => ({
        rollId: e.rollId,
        studentId: e.studentId,
        name: e.name,
        code: e.code,
        gateDetail: e.gateDetail,
        status: e.status,
      })),
    };
  }
  updater(record);
  if (idx >= 0) {
    localState.attendanceLogs[idx] = record;
  } else {
    localState.attendanceLogs = [...list, record];
  }
  persistLocalStore();
  return record;
}

export async function updateRollStatusInDb(schoolId, id, status, dateStr = '', sectionHint = '') {
  const safeSchoolId = cleanString(schoolId, 60);
  const safeId = cleanString(id, 40);
  const safeStatus = ['present', 'late', 'absent'].includes(status) ? status : 'present';
  const todayIso = getServerTodayIso();
  const safeDate = isValidIsoDate(dateStr) ? dateStr : todayIso;

  // Update live RollStudent roster if updating today
  if (safeDate === todayIso) {
    if (dbMode === 'mongodb') {
      await RollStudentModel.updateOne(
        { schoolId: safeSchoolId, id: safeId },
        { $set: { status: safeStatus } }
      );
    } else {
      localState.rollStudents = localState.rollStudents.map((s) =>
        s.schoolId === safeSchoolId && s.id === safeId ? { ...s, status: safeStatus } : s
      );
      persistLocalStore();
    }
  }

  let resolvedSection = sectionHint === '10b' || sectionHint === '11a' ? sectionHint : '';
  if (!resolvedSection) {
    const roster = await buildBaseEntriesForSection(safeSchoolId, null);
    resolvedSection = roster.find((r) => r.rollId === safeId)?.section || '10b';
  }

  await upsertAttendanceLogRecord(safeSchoolId, safeDate, resolvedSection, (rec) => {
    const entry = rec.entries.find((e) => e.rollId === safeId);
    if (entry) {
      entry.status = safeStatus;
    } else {
      rec.entries.push({ rollId: safeId, status: safeStatus });
    }
  });

  return getWorkspaceSnapshot(safeSchoolId);
}

export async function markAllRollPresentInDb(schoolId, allowedRollIds = null, dateStr = '', requestedSections = null) {
  const safeSchoolId = cleanString(schoolId, 60);
  const todayIso = getServerTodayIso();
  const safeDate = isValidIsoDate(dateStr) ? dateStr : todayIso;
  const hasFilter = Array.isArray(allowedRollIds);
  const safeIds = hasFilter
    ? allowedRollIds.map((id) => cleanString(id, 40)).filter(Boolean)
    : [];
  if (hasFilter && safeIds.length === 0) {
    return getWorkspaceSnapshot(safeSchoolId);
  }
  const idSet = hasFilter ? new Set(safeIds) : null;

  if (safeDate === todayIso) {
    if (dbMode === 'mongodb') {
      const filter = hasFilter
        ? { schoolId: safeSchoolId, id: mongoose.trusted({ $in: safeIds }) }
        : { schoolId: safeSchoolId };
      await RollStudentModel.updateMany(filter, { $set: { status: 'present' } });
    } else {
      localState.rollStudents = localState.rollStudents.map((s) =>
        s.schoolId === safeSchoolId && (!idSet || idSet.has(s.id)) ? { ...s, status: 'present' } : s
      );
      persistLocalStore();
    }
  }

  const targetSections = Array.isArray(requestedSections) && requestedSections.length > 0
    ? requestedSections.filter((s) => s === '10b' || s === '11a')
    : ['10b', '11a'];

  for (const sec of targetSections) {
    await upsertAttendanceLogRecord(safeSchoolId, safeDate, sec, (rec) => {
      for (const entry of rec.entries) {
        if (!idSet || idSet.has(entry.rollId)) {
          entry.status = 'present';
        }
      }
    });
  }

  return getWorkspaceSnapshot(safeSchoolId);
}

export async function submitRollInDb(schoolId, options = {}) {
  const safeSchoolId = cleanString(schoolId, 60);
  const todayIso = getServerTodayIso();
  const safeDate = isValidIsoDate(options.date) ? options.date : todayIso;
  const submittedAt = getServerTimeLabel();
  const submittedById = cleanString(options.submittedById, 64);
  const submittedByName = cleanString(options.submittedByName, 80);
  const targetSections = Array.isArray(options.sections) && options.sections.length > 0
    ? options.sections.filter((s) => s === '10b' || s === '11a')
    : ['10b', '11a'];

  for (const sec of targetSections) {
    await upsertAttendanceLogRecord(safeSchoolId, safeDate, sec, (rec) => {
      rec.submitted = true;
      rec.submittedAt = submittedAt;
      rec.submittedById = submittedById;
      rec.submittedByName = submittedByName;
    });
  }

  // Update per-section rollSubmissions map & triage items if submitting for today
  if (safeDate === todayIso) {
    if (dbMode === 'mongodb') {
      const schoolDoc = await SchoolModel.findOne({ id: safeSchoolId });
      if (schoolDoc) {
        const nextMap = { ...(schoolDoc.rollSubmissions || {}) };
        for (const sec of targetSections) {
          nextMap[`${todayIso}:${sec}`] = {
            submitted: true,
            submittedAt,
            submittedByName,
          };
          nextMap[sec] = {
            submitted: true,
            submittedAt,
            submittedByName,
          };
        }
        schoolDoc.rollSubmissions = nextMap;
        schoolDoc.markModified('rollSubmissions');
        schoolDoc.rollSubmitted =
          Boolean(nextMap['10b']?.submitted) && Boolean(nextMap['11a']?.submitted);
        schoolDoc.rollSubmittedAt = submittedAt;
        await schoolDoc.save();
      }
      if (submittedByName) {
        await TriageItemModel.updateMany(
          { schoolId: safeSchoolId, teacher: submittedByName },
          { $set: { nudged: true } }
        );
      } else {
        await TriageItemModel.updateMany({ schoolId: safeSchoolId }, { $set: { nudged: true } });
      }
    } else {
      localState.schools = localState.schools.map((s) => {
        if (s.id !== safeSchoolId) return s;
        const nextMap = { ...(s.rollSubmissions || {}) };
        for (const sec of targetSections) {
          nextMap[`${todayIso}:${sec}`] = {
            submitted: true,
            submittedAt,
            submittedByName,
          };
          nextMap[sec] = {
            submitted: true,
            submittedAt,
            submittedByName,
          };
        }
        return {
          ...s,
          rollSubmissions: nextMap,
          rollSubmitted: Boolean(nextMap['10b']?.submitted) && Boolean(nextMap['11a']?.submitted),
          rollSubmittedAt: submittedAt,
        };
      });
      localState.triageItems = localState.triageItems.map((t) => {
        if (t.schoolId !== safeSchoolId) return t;
        if (submittedByName && String(t.teacher || '').toLowerCase() !== submittedByName.toLowerCase()) {
          return t;
        }
        return { ...t, nudged: true };
      });
      persistLocalStore();
    }
  }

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
  const dueDate = cleanString(input.dueDate, 32) || getFutureFullDateLabel(10);
  const amount = Math.max(0, Math.round(Number(input.amount) || 0));
  const rawStatus = cleanString(input.status, 30);
  const status = ['Overdue', 'Due', 'Due Dec 18', 'Paid'].includes(rawStatus)
    ? rawStatus === 'Due Dec 18'
      ? 'Due'
      : rawStatus
    : 'Due';
  const allowedModes = ['UPI', 'Cash', 'Bank Transfer', 'Cheque'];
  const paymentMode =
    status === 'Paid' && allowedModes.includes(input.paymentMode)
      ? input.paymentMode
      : status === 'Paid'
        ? 'UPI'
        : '';

  const invNum = Math.floor(2100 + Math.random() * 7800);
  const receiptNo =
    status === 'Paid' ? `RCP-${(school.code || 'SC').toUpperCase()}-${invNum}` : '';
  const newInvoice = {
    schoolId: safeSchoolId,
    id: `inv-${school.code.toLowerCase()}-${invNum}-${Date.now().toString().slice(-3)}`,
    studentId,
    studentName,
    invoiceCode: `#INV-${invNum}`,
    campusName: school.name,
    feeHead,
    dueDate,
    amount,
    status,
    paidDate: status === 'Paid' ? getServerShortDateLabel() : undefined,
    paymentMode,
    paymentRef: cleanString(input.paymentRef, 60),
    receiptNo,
    reminded: false,
    hsnSac: cleanString(input.hsnSac, 10) || '9992',
    gstRate: Number.isFinite(Number(input.gstRate)) ? Math.max(0, Number(input.gstRate)) : 0,
    taxExempt: input.taxExempt !== false && Number(input.gstRate || 0) === 0,
    submittedBy: '',
    submittedAt: '',
    verifiedBy: status === 'Paid' ? cleanString(input.actor?.name || 'Accounts Desk', 80) : '',
    verifiedAt: status === 'Paid' ? new Date().toISOString() : '',
    rejectedBy: '',
    rejectedAt: '',
    auditTrail: [
      {
        action: status === 'Paid' ? 'CHALLAN_CREATED_PAID' : 'CHALLAN_CREATED',
        actorId: cleanString(input.actor?.id || '', 60),
        actorName: cleanString(input.actor?.name || 'System', 80),
        actorRole: cleanString(input.actor?.role || 'system', 30),
        statusFrom: '',
        statusTo: status,
        paymentMode,
        paymentRef: cleanString(input.paymentRef, 60),
        note: cleanString(input.auditNote || 'Fee challan issued', 200),
        at: new Date().toISOString(),
      },
    ],
  };

  if (dbMode === 'mongodb') {
    await FeeInvoiceModel.create(newInvoice);
    return getWorkspaceSnapshot(safeSchoolId);
  }

  localState.invoices = [newInvoice, ...localState.invoices];
  persistLocalStore();
  return getWorkspaceSnapshot(safeSchoolId);
}

export async function createBulkInvoicesInDb(schoolId, input = {}) {
  const safeSchoolId = cleanString(schoolId, 60);
  const school = await getSchoolRecord(safeSchoolId);
  if (!school) return { createdCount: 0, skippedCount: 0 };

  const targetSection = ['10b', '11a'].includes(input.section) ? input.section : 'all';
  const feeHead = cleanString(input.feeHead, 80) || 'Term II Tuition Fee';
  const dueDate = cleanString(input.dueDate, 32) || getFutureFullDateLabel(10);
  const amount = Math.max(0, Math.round(Number(input.amount) || 0));
  const rawStatus = cleanString(input.status, 30);
  const status = ['Overdue', 'Due', 'Paid'].includes(rawStatus) ? rawStatus : 'Due';
  const skipExisting = input.skipExisting !== false;

  if (amount <= 0) {
    return { createdCount: 0, skippedCount: 0 };
  }

  let schoolStudents;
  let existingInvoices;
  if (dbMode === 'mongodb') {
    [schoolStudents, existingInvoices] = await Promise.all([
      StudentModel.find({ schoolId: safeSchoolId }).lean(),
      FeeInvoiceModel.find({ schoolId: safeSchoolId }).lean(),
    ]);
  } else {
    schoolStudents = localState.students.filter((s) => s.schoolId === safeSchoolId);
    existingInvoices = localState.invoices.filter((i) => i.schoolId === safeSchoolId);
  }

  const eligibleStudents = schoolStudents.filter((s) =>
    targetSection === 'all' ? true : normalizeSectionFromGrade(s.grade) === targetSection
  );

  const feeHeadLower = feeHead.toLowerCase();
  const existingKeys = new Set(
    existingInvoices.map(
      (inv) => `${String(inv.studentId || inv.studentName || '').toLowerCase()}::${String(inv.feeHead || '').toLowerCase()}`
    )
  );

  const toCreate = [];
  let skippedCount = 0;
  const nowStamp = Date.now().toString().slice(-4);
  for (let i = 0; i < eligibleStudents.length; i += 1) {
    const stu = eligibleStudents[i];
    const keyById = `${String(stu.id || '').toLowerCase()}::${feeHeadLower}`;
    const keyByName = `${String(stu.name || '').toLowerCase()}::${feeHeadLower}`;
    if (skipExisting && (existingKeys.has(keyById) || existingKeys.has(keyByName))) {
      skippedCount += 1;
      continue;
    }
    const invNum = Math.floor(2100 + Math.random() * 7800);
    const receiptNo =
      status === 'Paid' ? `RCP-${(school.code || 'SC').toUpperCase()}-${invNum}` : '';
    toCreate.push({
      schoolId: safeSchoolId,
      id: `inv-${school.code.toLowerCase()}-b${invNum}-${nowStamp}${i}`,
      studentId: stu.id,
      studentName: stu.name,
      invoiceCode: `#INV-${invNum}`,
      campusName: school.name,
      feeHead,
      dueDate,
      amount,
      status,
      paidDate: status === 'Paid' ? getServerShortDateLabel() : undefined,
      paymentMode: status === 'Paid' ? 'UPI' : '',
      paymentRef: '',
      receiptNo,
      reminded: false,
    });
  }

  if (toCreate.length > 0) {
    if (dbMode === 'mongodb') {
      await FeeInvoiceModel.insertMany(toCreate);
    } else {
      localState.invoices = [...toCreate, ...localState.invoices];
      persistLocalStore();
    }
  }

  return { createdCount: toCreate.length, skippedCount };
}

export async function getInvoiceByIdInDb(schoolId, id) {
  const safeSchoolId = cleanString(schoolId, 60);
  const safeId = cleanString(id, 40);
  if (dbMode === 'mongodb') {
    return FeeInvoiceModel.findOne({ schoolId: safeSchoolId, id: safeId }).lean();
  }
  return localState.invoices.find((i) => i.schoolId === safeSchoolId && i.id === safeId) || null;
}

export async function submitInvoicePaymentRefInDb(schoolId, id, paymentRef, actor = {}) {
  const safeSchoolId = cleanString(schoolId, 60);
  const safeId = cleanString(id, 40);
  const safeRef = cleanString(paymentRef, 60);
  if (!safeRef) return null;

  const existing = await getInvoiceByIdInDb(safeSchoolId, safeId);
  if (!existing || existing.status === 'Paid' || existing.status === 'Pending Verification') {
    return null;
  }

  const nowIso = new Date().toISOString();
  const actorName = cleanString(actor?.name || 'Parent', 80);
  const entry = {
    action: 'UTR_SUBMITTED',
    actorId: cleanString(actor?.id || '', 60),
    actorName,
    actorRole: cleanString(actor?.role || 'parent', 30),
    statusFrom: existing.status,
    statusTo: 'Pending Verification',
    paymentMode: 'UPI / Bank',
    paymentRef: safeRef,
    note: 'Payment reference submitted by parent; awaiting Accounts verification.',
    at: nowIso,
  };

  if (dbMode === 'mongodb') {
    const res = await FeeInvoiceModel.updateOne(
      {
        schoolId: safeSchoolId,
        id: safeId,
        status: mongoose.trusted({ $nin: ['Paid', 'Pending Verification'] }),
      },
      {
        $set: {
          status: 'Pending Verification',
          paymentMode: 'UPI',
          paymentRef: safeRef,
          reminded: false,
          rejectionReason: '',
          submittedBy: actorName,
          submittedAt: nowIso,
        },
        $push: { auditTrail: entry },
      }
    );
    return res.matchedCount > 0;
  }

  let updated = false;
  localState.invoices = localState.invoices.map((inv) => {
    if (
      inv.schoolId === safeSchoolId &&
      inv.id === safeId &&
      inv.status !== 'Paid' &&
      inv.status !== 'Pending Verification'
    ) {
      updated = true;
      return {
        ...inv,
        status: 'Pending Verification',
        paymentMode: 'UPI',
        paymentRef: safeRef,
        reminded: false,
        rejectionReason: '',
        submittedBy: actorName,
        submittedAt: nowIso,
        auditTrail: [...(Array.isArray(inv.auditTrail) ? inv.auditTrail : []), entry],
      };
    }
    return inv;
  });
  if (updated) persistLocalStore();
  return updated;
}

export async function submitGatewayPaymentForVerificationInDb(
  schoolId,
  id,
  { paymentMode = 'Razorpay', paymentRef = '', submittedBy = '', note = '' } = {}
) {
  const safeSchoolId = cleanString(schoolId, 60);
  const safeId = cleanString(id, 40);
  const safeRef = cleanString(paymentRef, 80);
  const safeMode = ['Razorpay', 'UPI', 'Bank Transfer'].includes(paymentMode)
    ? paymentMode
    : 'Razorpay';
  if (!safeRef) return null;

  const existing = await getInvoiceByIdInDb(safeSchoolId, safeId);
  if (!existing) return null;
  // Never regress an already-approved Paid receipt
  if (existing.status === 'Paid') return existing;
  // Idempotent guard for duplicate checkout + webhook delivery
  if (existing.status === 'Pending Verification' && existing.paymentRef === safeRef) {
    return existing;
  }

  const nowIso = new Date().toISOString();
  const actorName = cleanString(submittedBy || `${safeMode} Gateway`, 80);
  const entry = {
    action: 'PAYMENT_CAPTURED_AWAITING_ACCOUNTS',
    actorId: 'razorpay',
    actorName,
    actorRole: 'gateway',
    statusFrom: existing.status,
    statusTo: 'Pending Verification',
    paymentMode: safeMode,
    paymentRef: safeRef,
    note:
      cleanString(note, 220) ||
      'Payment captured online. Queued for Accounts Desk verification before receipt & ledger posting.',
    at: nowIso,
  };

  const patchFields = {
    status: 'Pending Verification',
    paymentMode: safeMode,
    paymentRef: safeRef,
    reminded: false,
    rejectionReason: '',
    submittedBy: actorName,
    submittedAt: nowIso,
  };

  if (dbMode === 'mongodb') {
    await FeeInvoiceModel.updateOne(
      { schoolId: safeSchoolId, id: safeId, status: mongoose.trusted({ $ne: 'Paid' }) },
      { $set: patchFields, $push: { auditTrail: entry } }
    );
    return getInvoiceByIdInDb(safeSchoolId, safeId);
  }

  let updatedInv = null;
  localState.invoices = localState.invoices.map((inv) => {
    if (inv.schoolId === safeSchoolId && inv.id === safeId && inv.status !== 'Paid') {
      updatedInv = {
        ...inv,
        ...patchFields,
        auditTrail: [...(Array.isArray(inv.auditTrail) ? inv.auditTrail : []), entry],
      };
      return updatedInv;
    }
    return inv;
  });
  if (updatedInv) persistLocalStore();
  return updatedInv || existing;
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

export async function markInvoicePaidInDb(schoolId, id, paymentMode = 'UPI', paymentRef = '', actor = {}) {
  const safeSchoolId = cleanString(schoolId, 60);
  const safeId = cleanString(id, 40);
  const existing = await getInvoiceByIdInDb(safeSchoolId, safeId);
  if (!existing) return getWorkspaceSnapshot(safeSchoolId);
  // Idempotent guard: preserve original receipt and audit record if already verified Paid
  if (existing.status === 'Paid') return getWorkspaceSnapshot(safeSchoolId);

  const school = await getSchoolRecord(safeSchoolId);
  const allowedModes = ['UPI', 'Cash', 'Bank Transfer', 'Cheque', 'Razorpay'];
  const safeMode = allowedModes.includes(paymentMode) ? paymentMode : 'UPI';
  const safeRef = cleanString(paymentRef, 80);
  const suffix = String(existing?.invoiceCode || safeId).replace(/[^0-9]/g, '').slice(-4) || String(Math.floor(1000 + Math.random() * 9000));
  const receiptNo = existing?.receiptNo || `RCP-${(school?.code || 'SC').toUpperCase()}-${suffix}`;

  const paidDateLabel = getServerShortDateLabel();
  const nowIso = new Date().toISOString();
  const verifiedBy = cleanString(
    actor?.name || (safeMode === 'Razorpay' ? 'Razorpay Gateway' : 'Accounts Desk'),
    80
  );
  const isGatewayAutoVerify =
    safeMode === 'Razorpay' && (actor?.role === 'gateway' || actor?.id === 'razorpay');
  const entry = {
    action: isGatewayAutoVerify
      ? 'PAYMENT_AUTO_VERIFIED_RAZORPAY'
      : safeMode === 'Razorpay'
        ? 'PAYMENT_APPROVED_RAZORPAY'
        : 'PAYMENT_VERIFIED_ACCOUNTS',
    actorId: cleanString(actor?.id || '', 60),
    actorName: verifiedBy,
    actorRole: cleanString(actor?.role || (isGatewayAutoVerify ? 'gateway' : 'finance'), 30),
    statusFrom: existing.status,
    statusTo: 'Paid',
    paymentMode: safeMode,
    paymentRef: safeRef || existing.paymentRef || '',
    note: isGatewayAutoVerify
      ? 'Cryptographically verified via Razorpay signature/webhook. Official receipt issued & posted to Razorpay Clearing A/c (1030) pending bank settlement.'
      : 'Payment approved by Accounts Desk; official receipt issued and posted to ledger.',
    at: nowIso,
  };

  const patchFields = {
    status: 'Paid',
    paidDate: paidDateLabel,
    paymentMode: safeMode,
    receiptNo,
    reminded: false,
    verifiedBy,
    verifiedAt: nowIso,
    ...(safeRef ? { paymentRef: safeRef } : {}),
  };

  const isExcursionFee = /excursion|science practical/i.test(String(existing.feeHead || ''));

  if (dbMode === 'mongodb') {
    await FeeInvoiceModel.updateOne(
      { schoolId: safeSchoolId, id: safeId, status: mongoose.trusted({ $ne: 'Paid' }) },
      { $set: patchFields, $push: { auditTrail: entry } }
    );
    if (isExcursionFee && existing.studentId) {
      await StudentModel.updateOne(
        { schoolId: safeSchoolId, id: existing.studentId },
        { $set: { excursionFeePaid: true, excursionFeePaidAt: paidDateLabel } }
      );
    }
    return getWorkspaceSnapshot(safeSchoolId);
  }

  localState.invoices = localState.invoices.map((inv) =>
    inv.schoolId === safeSchoolId && inv.id === safeId
      ? {
          ...inv,
          ...patchFields,
          auditTrail: [...(Array.isArray(inv.auditTrail) ? inv.auditTrail : []), entry],
        }
      : inv
  );
  if (isExcursionFee && existing.studentId) {
    localState.students = localState.students.map((s) =>
      s.schoolId === safeSchoolId && s.id === existing.studentId
        ? { ...s, excursionFeePaid: true, excursionFeePaidAt: paidDateLabel }
        : s
    );
  }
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

  const target = await getLeaveRequestByIdInDb(safeSchoolId, safeId);
  if (!target) return false;

  if (dbMode === 'mongodb') {
    await LeaveRequestModel.updateOne(
      { schoolId: safeSchoolId, id: safeId },
      { $set: { status: safeStatus, reviewedBy: safeReviewer, decisionNote: safeNote } }
    );
  } else {
    localState.leaveRequests = (localState.leaveRequests || []).map((lv) =>
      lv.schoolId === safeSchoolId && lv.id === safeId
        ? { ...lv, status: safeStatus, reviewedBy: safeReviewer, decisionNote: safeNote }
        : lv
    );
    persistLocalStore();
  }

  // Operational workflow automation when a student leave / early pickup is approved
  if (safeStatus === 'Approved' && target.type === 'student') {
    const todayShort = getServerShortDateLabel();
    const nowTime = getServerTimeLabel();
    if (target.category === 'Early Pickup') {
      await addCareItemInDb(safeSchoolId, {
        category: 'Gate',
        title: `Early pickup pass · ${target.applicantName}`,
        subtitle: `${target.dateRange} · ${target.reason} (Approved by ${safeReviewer || 'Office'})`,
        status: 'Verified',
      });
    } else if (
      target.studentId &&
      (target.category === 'Sick Leave' || target.category === 'Family Leave')
    ) {
      const historyEntry = {
        date: `${todayShort} · Approved Leave`,
        gate: target.category,
        detail: `${target.dateRange} · Approved by ${safeReviewer || 'Office'} at ${nowTime}`,
        status: 'Excused',
      };
      if (dbMode === 'mongodb') {
        await StudentModel.updateOne(
          { schoolId: safeSchoolId, id: target.studentId },
          {
            $set: { statusToday: 'Excused', statusBadgeText: 'Excused' },
            $push: { attendanceHistory: { $each: [historyEntry], $position: 0 } },
          }
        );
      } else {
        localState.students = localState.students.map((s) =>
          s.schoolId === safeSchoolId && s.id === target.studentId
            ? {
                ...s,
                statusToday: 'Excused',
                statusBadgeText: 'Excused',
                attendanceHistory: [historyEntry, ...(s.attendanceHistory || [])],
              }
            : s
        );
        persistLocalStore();
      }
    }
  }
  return true;
}

export async function deleteLeaveRequestInDb(schoolId, id) {
  const safeSchoolId = cleanString(schoolId, 60);
  const safeId = cleanString(id, 60);
  if (dbMode === 'mongodb') {
    const res = await LeaveRequestModel.deleteOne({ schoolId: safeSchoolId, id: safeId });
    return res.deletedCount > 0;
  }
  const before = (localState.leaveRequests || []).length;
  localState.leaveRequests = (localState.leaveRequests || []).filter(
    (lv) => !(lv.schoolId === safeSchoolId && lv.id === safeId)
  );
  persistLocalStore();
  return (localState.leaveRequests || []).length < before;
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
    dateLabel: getServerShortDateLabel(),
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

export async function deleteCareItemInDb(schoolId, id) {
  const safeSchoolId = cleanString(schoolId, 60);
  const safeId = cleanString(id, 60);
  if (dbMode === 'mongodb') {
    const res = await CareItemModel.deleteOne({ schoolId: safeSchoolId, id: safeId });
    return res.deletedCount > 0;
  }
  const before = (localState.careItems || []).length;
  localState.careItems = (localState.careItems || []).filter(
    (c) => !(c.schoolId === safeSchoolId && c.id === safeId)
  );
  persistLocalStore();
  return (localState.careItems || []).length < before;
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

  const existingEntitlements = normalizeModuleEntitlements(school.moduleEntitlements, {});
  const requestedModules = normalizeModuleToggles(next.modules, school.modules);
  // STRICT ENTITLEMENT GUARD: Schools may ONLY toggle ON modules licensed by CampusCare SaaS Admin
  const nextModules = { ...requestedModules };
  for (const meta of MODULE_CATALOG) {
    if (!existingEntitlements[meta.id]?.licensed) {
      nextModules[`${meta.id}Enabled`] = false;
    }
  }

  const nextGstProfile = {
    gstin:
      next.gstProfile && typeof next.gstProfile.gstin === 'string'
        ? cleanString(next.gstProfile.gstin.toUpperCase(), 15)
        : school.gstProfile?.gstin || '',
    stateCode:
      next.gstProfile && typeof next.gstProfile.stateCode === 'string'
        ? cleanString(next.gstProfile.stateCode, 2) || '01'
        : school.gstProfile?.stateCode || '01',
    registrationType:
      next.gstProfile &&
      ['exempt_only', 'exempt_plus_taxable', 'regular'].includes(next.gstProfile.registrationType)
        ? next.gstProfile.registrationType
        : school.gstProfile?.registrationType || 'exempt_plus_taxable',
    fiscalYearStart: school.gstProfile?.fiscalYearStart || '04',
    defaultEduSac:
      next.gstProfile && typeof next.gstProfile.defaultEduSac === 'string'
        ? cleanString(next.gstProfile.defaultEduSac, 10) || '9992'
        : school.gstProfile?.defaultEduSac || '9992',
    tuitionExempt:
      typeof next.gstProfile?.tuitionExempt === 'boolean'
        ? next.gstProfile.tuitionExempt
        : school.gstProfile?.tuitionExempt !== false,
  };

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
          modules: nextModules,
          gstProfile: nextGstProfile,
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
          modules: nextModules,
          gstProfile: nextGstProfile,
        }
      : s
  );
  persistLocalStore();
  return getWorkspaceSnapshot(safeSchoolId);
}

export async function payParentLabFeeInDb(schoolId, studentId = '', auth = null) {
  const safeSchoolId = cleanString(schoolId, 60);
  const linkedIds = Array.isArray(auth?.linkedStudentIds) ? auth.linkedStudentIds : [];
  const targetId = cleanString(studentId, 40) || linkedIds[0] || '';
  if (!targetId) return getWorkspaceSnapshot(safeSchoolId, auth);

  const feeHead = 'Science Practical & Excursion Fee';
  const dueDate = getFutureFullDateLabel(7);

  // Never auto-mark Paid or fabricate a UPI ref. Issue a real Due challan so payment goes
  // through Razorpay verification or parent UTR submission + Accounts verification.
  if (dbMode === 'mongodb') {
    const studentDoc = await StudentModel.findOne({ schoolId: safeSchoolId, id: targetId }).lean();
    if (!studentDoc) return getWorkspaceSnapshot(safeSchoolId, auth);
    const existingInv = await FeeInvoiceModel.findOne({
      schoolId: safeSchoolId,
      studentId: studentDoc.id,
      feeHead: /excursion|science practical/i,
    }).lean();
    if (!existingInv) {
      await createInvoiceInDb(safeSchoolId, {
        studentId: studentDoc.id,
        studentName: studentDoc.name,
        feeHead,
        dueDate,
        amount: 1450,
        status: 'Due',
        hsnSac: '9992',
        gstRate: 0,
        taxExempt: true,
        actor: { id: auth?.userId || '', name: auth?.name || 'Parent', role: auth?.role || 'parent' },
        auditNote: 'Excursion fee challan requested; awaiting payment and verification.',
      });
    }
    return getWorkspaceSnapshot(safeSchoolId, auth);
  }

  const targetStudent = localState.students.find(
    (s) => s.schoolId === safeSchoolId && s.id === targetId
  );
  if (targetStudent) {
    const existingInv = localState.invoices.find(
      (i) =>
        i.schoolId === safeSchoolId &&
        i.studentId === targetStudent.id &&
        /excursion|science practical/i.test(String(i.feeHead || ''))
    );
    if (!existingInv) {
      await createInvoiceInDb(safeSchoolId, {
        studentId: targetStudent.id,
        studentName: targetStudent.name,
        feeHead,
        dueDate,
        amount: 1450,
        status: 'Due',
        hsnSac: '9992',
        gstRate: 0,
        taxExempt: true,
        actor: { id: auth?.userId || '', name: auth?.name || 'Parent', role: auth?.role || 'parent' },
        auditNote: 'Excursion fee challan requested; awaiting payment and verification.',
      });
    }
  }
  return getWorkspaceSnapshot(safeSchoolId, auth);
}

export async function signParentSlipInDb(schoolId, studentId = '', auth = null) {
  const safeSchoolId = cleanString(schoolId, 60);
  const linkedIds = Array.isArray(auth?.linkedStudentIds) ? auth.linkedStudentIds : [];
  const targetId = cleanString(studentId, 40) || linkedIds[0] || '';
  if (!targetId) return getWorkspaceSnapshot(safeSchoolId, auth);

  const signedAt = getServerShortDateLabel();
  if (dbMode === 'mongodb') {
    await StudentModel.updateOne(
      { schoolId: safeSchoolId, id: targetId },
      { $set: { excursionSlipSigned: true, excursionSlipSignedAt: signedAt } }
    );
    return getWorkspaceSnapshot(safeSchoolId, auth);
  }
  localState.students = localState.students.map((s) =>
    s.schoolId === safeSchoolId && s.id === targetId
      ? { ...s, excursionSlipSigned: true, excursionSlipSignedAt: signedAt }
      : s
  );
  persistLocalStore();
  return getWorkspaceSnapshot(safeSchoolId, auth);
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
      AttendanceLogModel.deleteMany({ schoolId: safeSchoolId }),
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
            rollSubmissions: {},
            timetable: null,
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
  localState.attendanceLogs = (localState.attendanceLogs || []).filter((l) => l.schoolId !== safeSchoolId);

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
            rollSubmissions: {},
            timetable: null,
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

export async function rejectInvoiceUtrInDb(schoolId, id, reason, actor = {}) {
  const safeSchoolId = cleanString(schoolId, 60);
  const safeId = cleanString(id, 40);
  const safeReason =
    cleanString(reason, 200) || 'UTR reference could not be matched with bank statement. Please verify and resubmit.';
  const nowIso = new Date().toISOString();
  const rejectedBy = cleanString(actor?.name || 'Accounts Desk', 80);
  const existing = await getInvoiceByIdInDb(safeSchoolId, safeId);
  if (!existing || existing.status !== 'Pending Verification') return false;

  const entry = {
    action: existing.paymentMode === 'Razorpay' ? 'ONLINE_PAYMENT_REJECTED' : 'UTR_REJECTED',
    actorId: cleanString(actor?.id || '', 60),
    actorName: rejectedBy,
    actorRole: cleanString(actor?.role || 'finance', 30),
    statusFrom: 'Pending Verification',
    statusTo: 'Overdue',
    paymentMode: existing.paymentMode || '',
    paymentRef: existing.paymentRef || '',
    note: safeReason,
    at: nowIso,
  };

  if (dbMode === 'mongodb') {
    const res = await FeeInvoiceModel.updateOne(
      { schoolId: safeSchoolId, id: safeId, status: 'Pending Verification' },
      {
        $set: {
          status: 'Overdue',
          rejectionReason: safeReason,
          paymentRef: '',
          paymentMode: '',
          rejectedBy,
          rejectedAt: nowIso,
        },
        $push: { auditTrail: entry },
      }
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
      return {
        ...inv,
        status: 'Overdue',
        rejectionReason: safeReason,
        paymentRef: '',
        paymentMode: '',
        rejectedBy,
        rejectedAt: nowIso,
        auditTrail: [...(Array.isArray(inv.auditTrail) ? inv.auditTrail : []), entry],
      };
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
      linkedStudentIds: ['school_admin', 'admin', 'faculty', 'finance'].includes(auth.role)
        ? u.linkedStudentIds || []
        : [],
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


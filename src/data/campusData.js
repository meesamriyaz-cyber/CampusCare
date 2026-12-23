export const formatINR = (amount) =>
  `₹${Number(amount || 0).toLocaleString('en-IN')}`;

export function getInitials(name, fallback = 'SC') {
  const parts = String(name || '')
    .replace(/^(Dr\.|Mr\.|Mrs\.|Ms\.|Prof\.)\s+/i, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  return (parts[0]?.slice(0, 2) || fallback).toUpperCase();
}

export const ROLE_ORDER = ['school_admin', 'admin', 'faculty', 'finance', 'student', 'parent'];

export const ROLE_META = {
  school_admin: { label: 'School Admin' },
  admin: { label: 'Principal' },
  faculty: { label: 'Teacher' },
  finance: { label: 'Accountant' },
  student: { label: 'Student' },
  parent: { label: 'Parent' },
  saas_admin: { label: 'Platform Admin' },
};

export const NAV_ITEMS_BY_ROLE = {
  school_admin: [
    { id: 'overview', label: 'School Admin' },
    { id: 'settings', label: 'School Setup' },
    { id: 'students', label: 'Directory' },
    { id: 'transport', label: 'Fleet GPS' }, // [TRANSPORT_MODULE]
    { id: 'messages', label: 'Messages' },
    { id: 'care', label: 'Gate & Fleet' },
  ],
  admin: [
    { id: 'overview', label: 'Principal Desk' },
    { id: 'students', label: 'Students' },
    { id: 'timetable', label: 'Timetable' },
    { id: 'fees', label: 'Fees' },
    { id: 'accounting', label: 'Accounts & GST' }, // [ACCOUNTING_MODULE]
    { id: 'transport', label: 'Fleet GPS' }, // [TRANSPORT_MODULE]
    { id: 'messages', label: 'Messages' },
    { id: 'care', label: 'Care Desk' },
  ],
  faculty: [
    { id: 'overview', label: 'Teacher Desk' },
    { id: 'attendance-roll', label: 'Class Roll' },
    { id: 'gradebook', label: 'Gradebook' },
    { id: 'timetable', label: 'Timetable' },
    { id: 'transport', label: 'Fleet GPS' }, // [TRANSPORT_MODULE]
    { id: 'messages', label: 'Messages' },
    { id: 'students', label: 'Students' },
  ],
  finance: [
    { id: 'overview', label: 'Accounts Desk' },
    { id: 'fees', label: 'Fee Ledger' },
    { id: 'accounting', label: 'Accounts & GST' }, // [ACCOUNTING_MODULE]
    { id: 'transport', label: 'Fleet GPS' }, // [TRANSPORT_MODULE]
    { id: 'students', label: 'Students' },
    { id: 'messages', label: 'Messages' },
    { id: 'care', label: 'Care Desk' },
  ],
  student: [
    { id: 'overview', label: 'My Portal' },
    { id: 'timetable', label: 'Timetable' },
    { id: 'gradebook', label: 'Report Card' },
    { id: 'fees', label: 'Fee Status' },
    { id: 'messages', label: 'Messages' },
  ],
  parent: [
    { id: 'overview', label: 'Parent Portal' },
    { id: 'gradebook', label: 'Report Card' },
    { id: 'timetable', label: 'Schedule' },
    { id: 'fees', label: 'Fees & Slips' },
    { id: 'transport', label: 'Fleet GPS' }, // [TRANSPORT_MODULE]
    { id: 'messages', label: 'Messages' },
    { id: 'care', label: 'Bus & Care' },
  ],
};

export const THEME_PRESETS = [
  {
    id: 'chinar',
    name: 'Chinar Pine',
    primaryColor: '#143C33',
    accentColor: '#B44318',
    surfaceTone: 'parchment',
  },
  {
    id: 'dal-royal',
    name: 'Dal Royal',
    primaryColor: '#1E3A8A',
    accentColor: '#D97706',
    surfaceTone: 'crisp',
  },
  {
    id: 'walnut-plum',
    name: 'Walnut Plum',
    primaryColor: '#5B21B6',
    accentColor: '#0F766E',
    surfaceTone: 'ivory',
  },
  {
    id: 'saffron-cedar',
    name: 'Saffron Cedar',
    primaryColor: '#7C2D12',
    accentColor: '#0F766E',
    surfaceTone: 'parchment',
  },
  {
    id: 'zabarwan-slate',
    name: 'Zabarwan Slate',
    primaryColor: '#1E293B',
    accentColor: '#0284C7',
    surfaceTone: 'crisp',
  },
];

export const LOGO_PRESETS = [
  { id: 'preset:chinar', label: 'Chinar Leaf' },
  { id: 'preset:crest', label: 'Heritage Crest' },
  { id: 'preset:lotus', label: 'Dal Lotus' },
  { id: 'preset:book', label: 'Open Book' },
  { id: 'preset:compass', label: 'Scholar Compass' },
];

export const BILLING_CYCLE_LABELS = {
  monthly: 'Monthly',
  quarterly: 'Quarterly',
  half_yearly: 'Half-Yearly',
  annual: 'Annual',
  one_time: 'One-Time',
};

export const BILLING_CYCLE_SHORT = {
  monthly: '₹/mo',
  quarterly: '₹/qtr',
  half_yearly: '₹/6 mo',
  annual: '₹/yr',
  one_time: 'One-time',
};

export function getCycleMonths(cycle) {
  if (cycle === 'monthly') return 1;
  if (cycle === 'quarterly') return 3;
  if (cycle === 'half_yearly') return 6;
  if (cycle === 'annual') return 12;
  return 0;
}

export function getPlanDisplayName(billing = {}) {
  const custom = String(billing.planName || '').trim();
  if (custom) return custom;
  return billing.planTier || 'Growth';
}

export function getBillingCycleLabel(billing = {}) {
  if (billing.planType === 'one_time' || billing.billingCycle === 'one_time') return 'One-Time';
  return BILLING_CYCLE_LABELS[billing.billingCycle] || 'Annual';
}

export function getBillingStatusClasses(status) {
  if (status === 'Suspended') {
    return 'bg-light-error-container text-light-on-error-container';
  }
  if (status === 'Trial') {
    return 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200';
  }
  if (status === 'Pending') {
    return 'bg-light-surface-container-high text-light-on-surface-variant dark:bg-dark-surface-container-high dark:text-dark-on-surface-variant';
  }
  return 'bg-success-container text-on-success-container';
}

export function computeBillingBreakdown(billing = {}, moduleEntitlements = {}) {
  const planType = billing.planType === 'one_time' ? 'one_time' : 'subscription';
  const billingCycle =
    planType === 'one_time'
      ? 'one_time'
      : ['monthly', 'quarterly', 'half_yearly', 'annual'].includes(billing.billingCycle)
        ? billing.billingCycle
        : 'annual';
  const cycleMonths = getCycleMonths(billingCycle);
  const baseRawINR = Math.max(0, Math.round(Number(billing.amountINR) || 0));
  const setupFeeINR = Math.max(0, Math.round(Number(billing.setupFeeINR) || 0));
  const amcAnnualINR = planType === 'one_time' ? Math.max(0, Math.round(Number(billing.amcAnnualINR) || 0)) : 0;
  const discountType = ['none', 'flat', 'percent'].includes(billing.discountType)
    ? billing.discountType
    : 'none';
  const discountValueRaw = Math.max(0, Number(billing.discountValue) || 0);
  const discountValue = discountType === 'percent' ? Math.min(100, discountValueRaw) : Math.round(discountValueRaw);
  const discountINR =
    discountType === 'flat'
      ? Math.min(baseRawINR, discountValue)
      : discountType === 'percent'
        ? Math.round((baseRawINR * discountValue) / 100)
        : 0;
  const baseNetINR = Math.max(0, baseRawINR - discountINR);
  const gstRate = Math.min(28, Math.max(0, Number(billing.gstRate) || 0));

  const baseMonthlyINR = cycleMonths > 0 ? Math.round(baseNetINR / cycleMonths) : 0;
  const amcMonthlyINR = amcAnnualINR > 0 ? Math.round(amcAnnualINR / 12) : 0;

  let addonMonthlyINR = 0;
  let addonOneTimeINR = 0;
  let licensedAddonCount = 0;
  for (const ent of Object.values(moduleEntitlements || {})) {
    if (!ent?.licensed) continue;
    licensedAddonCount += 1;
    const price = Math.max(0, Math.round(Number(ent.priceINR) || 0));
    const months = getCycleMonths(ent.billingCycle);
    if (months > 0) {
      addonMonthlyINR += Math.round(price / months);
    } else if (ent.billingCycle === 'one_time') {
      addonOneTimeINR += price;
    }
  }

  const recurringMonthlyExGstINR = baseMonthlyINR + addonMonthlyINR + amcMonthlyINR;
  const recurringMonthlyGstINR = Math.round((recurringMonthlyExGstINR * gstRate) / 100);
  const recurringMonthlyIncGstINR = recurringMonthlyExGstINR + recurringMonthlyGstINR;
  const recurringAnnualIncGstINR = recurringMonthlyIncGstINR * 12;

  const oneTimeBaseNetINR = planType === 'one_time' ? baseNetINR : 0;
  const oneTimeExGstINR = oneTimeBaseNetINR + setupFeeINR + addonOneTimeINR;
  const oneTimeGstINR = Math.round((oneTimeExGstINR * gstRate) / 100);
  const oneTimeIncGstINR = oneTimeExGstINR + oneTimeGstINR;

  return {
    planType,
    billingCycle,
    cycleMonths,
    baseRawINR,
    discountType,
    discountValue,
    discountINR,
    baseNetINR,
    gstRate,
    setupFeeINR,
    amcAnnualINR,
    baseMonthlyINR,
    amcMonthlyINR,
    addonMonthlyINR,
    addonOneTimeINR,
    licensedAddonCount,
    recurringMonthlyExGstINR,
    recurringMonthlyGstINR,
    recurringMonthlyIncGstINR,
    recurringAnnualIncGstINR,
    oneTimeBaseNetINR,
    oneTimeExGstINR,
    oneTimeGstINR,
    oneTimeIncGstINR,
  };
}

export const PLAN_CATALOG = [
  {
    id: 'starter-monthly',
    label: 'Starter Monthly',
    planType: 'subscription',
    billingCycle: 'monthly',
    planTier: 'Starter',
    planName: 'Starter Monthly',
    amountINR: 6500,
    setupFeeINR: 0,
    amcAnnualINR: 0,
    gstRate: 18,
    seatLimit: 600,
    staffSeatLimit: 60,
    busFleetLimit: 4,
    supportTier: 'Standard',
    paymentTerms: 'Prepaid',
    renewalDate: 'Monthly Auto-Renew',
  },
  {
    id: 'growth-annual',
    label: 'Growth Annual',
    planType: 'subscription',
    billingCycle: 'annual',
    planTier: 'Growth',
    planName: 'Growth Annual',
    amountINR: 96000,
    setupFeeINR: 10000,
    amcAnnualINR: 0,
    gstRate: 18,
    seatLimit: 1500,
    staffSeatLimit: 150,
    busFleetLimit: 12,
    supportTier: 'Priority',
    paymentTerms: 'Net 15',
    renewalDate: 'Oct 2027',
  },
  {
    id: 'enterprise-onetime',
    label: 'Enterprise One-Time',
    planType: 'one_time',
    billingCycle: 'one_time',
    planTier: 'Enterprise',
    planName: 'Enterprise Perpetual',
    amountINR: 240000,
    setupFeeINR: 0,
    amcAnnualINR: 24000,
    gstRate: 18,
    seatLimit: 2500,
    staffSeatLimit: 0,
    busFleetLimit: 0,
    supportTier: 'Dedicated',
    paymentTerms: '50% Advance',
    renewalDate: 'Perpetual License',
  },
  {
    id: 'custom-blank',
    label: 'Custom',
    planType: 'subscription',
    billingCycle: 'quarterly',
    planTier: 'Custom',
    planName: 'Custom Campus Plan',
    amountINR: 25000,
    setupFeeINR: 0,
    amcAnnualINR: 0,
    gstRate: 0,
    seatLimit: 500,
    staffSeatLimit: 0,
    busFleetLimit: 0,
    supportTier: 'Priority',
    paymentTerms: 'Prepaid',
    renewalDate: 'Quarterly Review',
  },
];

function hexToRgb(hex) {
  const clean = String(hex || '').replace('#', '');
  if (!/^[0-9A-Fa-f]{6}$/.test(clean)) return { r: 20, g: 60, b: 51 };
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

function rgbToHex({ r, g, b }) {
  const clamp = (n) => Math.max(0, Math.min(255, Math.round(n)));
  return `#${[clamp(r), clamp(g), clamp(b)]
    .map((v) => v.toString(16).padStart(2, '0'))
    .join('')}`.toUpperCase();
}

function mixHex(hexA, hexB, ratioB) {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  const t = Math.max(0, Math.min(1, ratioB));
  return rgbToHex({
    r: a.r * (1 - t) + b.r * t,
    g: a.g * (1 - t) + b.g * t,
    b: a.b * (1 - t) + b.b * t,
  });
}

function relativeLuminance(hex) {
  const { r, g, b } = hexToRgb(hex);
  const toLinear = (c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

const SURFACE_TONES = {
  parchment: {
    bg: '#FAF8F5',
    low: '#F4F1EA',
    mid: '#EDE9E0',
    high: '#E5E0D5',
    highest: '#DDD8CC',
  },
  crisp: {
    bg: '#F8FAFC',
    low: '#F1F5F9',
    mid: '#E2E8F0',
    high: '#CBD5E1',
    highest: '#E2E8F0',
  },
  ivory: {
    bg: '#FCFBF8',
    low: '#F5F2EB',
    mid: '#EDE8DD',
    high: '#E2DDD0',
    highest: '#D8D2C3',
  },
};

export function getContrastTextColor(hex) {
  if (!/^#[0-9A-Fa-f]{6}$/.test(hex || '')) return '#FFFFFF';
  return relativeLuminance(hex) > 0.42 ? '#0F172A' : '#FFFFFF';
}

const THEME_VAR_NAMES = [
  '--color-light-primary',
  '--color-light-on-primary',
  '--color-light-primary-container',
  '--color-light-on-primary-container',
  '--color-light-secondary',
  '--color-light-on-secondary',
  '--color-light-background',
  '--color-light-surface',
  '--color-light-surface-container-low',
  '--color-light-surface-container',
  '--color-light-surface-container-high',
  '--color-light-surface-container-highest',
  '--color-dark-primary',
  '--color-dark-on-primary',
  '--color-dark-primary-container',
  '--color-dark-on-primary-container',
  '--color-dark-secondary',
  '--font-display',
  '--radius-sm',
  '--radius-md',
  '--radius-lg',
  '--radius-xl',
];

function buildFaviconDataUrl(primaryColor, schoolName = 'S') {
  const safeColor = /^#[0-9A-Fa-f]{6}$/.test(primaryColor || '') ? primaryColor : '#143C33';
  const fg = getContrastTextColor(safeColor);
  const initial = String(schoolName || 'S').trim().slice(0, 1).toUpperCase() || 'S';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="16" fill="${safeColor}"/><text x="32" y="42" font-family="system-ui,sans-serif" font-size="32" font-weight="700" text-anchor="middle" fill="${fg}">${initial}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

function setDocumentFavicon(href) {
  if (typeof document === 'undefined') return;
  let link = document.querySelector("link[rel='icon']");
  if (!link) {
    link = document.createElement('link');
    link.rel = 'icon';
    document.head.appendChild(link);
  }
  link.href = href;
}

function setDocumentThemeColor(color) {
  if (typeof document === 'undefined') return;
  let meta = document.querySelector("meta[name='theme-color']");
  if (!meta) {
    meta = document.createElement('meta');
    meta.name = 'theme-color';
    document.head.appendChild(meta);
  }
  meta.content = color;
}

export function applyThemeVariables(branding, isProviderRealm = false, schoolName = '') {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (isProviderRealm || !branding) {
    THEME_VAR_NAMES.forEach((name) => root.style.removeProperty(name));
    setDocumentFavicon('/cutting-edge-logo.png');
    setDocumentThemeColor('#143C33');
    return;
  }

  const primary = /^#[0-9A-Fa-f]{6}$/.test(branding.primaryColor || '')
    ? branding.primaryColor
    : '#143C33';
  const secondary = /^#[0-9A-Fa-f]{6}$/.test(branding.accentColor || '')
    ? branding.accentColor
    : '#B44318';

  const onPrimary = getContrastTextColor(primary);
  const primaryContainer = mixHex(primary, '#FFFFFF', 0.14);
  const onPrimaryContainer = mixHex(primary, '#FFFFFF', 0.8);
  const onSecondary = relativeLuminance(secondary) > 0.45 ? '#0F172A' : '#FFFFFF';

  const darkPrimary = mixHex(primary, '#FFFFFF', 0.62);
  const darkOnPrimary = mixHex(primary, '#000000', 0.45);
  const darkPrimaryContainer = mixHex(primary, '#FFFFFF', 0.12);
  const darkOnPrimaryContainer = mixHex(primary, '#FFFFFF', 0.86);
  const darkSecondary = mixHex(secondary, '#FFFFFF', 0.58);

  const tone = SURFACE_TONES[branding.surfaceTone] || SURFACE_TONES.parchment;

  root.style.setProperty('--color-light-primary', primary);
  root.style.setProperty('--color-light-on-primary', onPrimary);
  root.style.setProperty('--color-light-primary-container', primaryContainer);
  root.style.setProperty('--color-light-on-primary-container', onPrimaryContainer);
  root.style.setProperty('--color-light-secondary', secondary);
  root.style.setProperty('--color-light-on-secondary', onSecondary);
  root.style.setProperty('--color-light-background', tone.bg);
  root.style.setProperty('--color-light-surface', tone.bg);
  root.style.setProperty('--color-light-surface-container-low', tone.low);
  root.style.setProperty('--color-light-surface-container', tone.mid);
  root.style.setProperty('--color-light-surface-container-high', tone.high);
  root.style.setProperty('--color-light-surface-container-highest', tone.highest);
  root.style.setProperty('--color-dark-primary', darkPrimary);
  root.style.setProperty('--color-dark-on-primary', darkOnPrimary);
  root.style.setProperty('--color-dark-primary-container', darkPrimaryContainer);
  root.style.setProperty('--color-dark-on-primary-container', darkOnPrimaryContainer);
  root.style.setProperty('--color-dark-secondary', darkSecondary);

  if (branding.fontStyle === 'modern') {
    root.style.setProperty('--font-display', '"Bricolage Grotesque", sans-serif');
  } else {
    root.style.removeProperty('--font-display');
  }

  if (branding.cornerStyle === 'crisp') {
    root.style.setProperty('--radius-sm', '4px');
    root.style.setProperty('--radius-md', '6px');
    root.style.setProperty('--radius-lg', '10px');
    root.style.setProperty('--radius-xl', '12px');
  } else {
    root.style.removeProperty('--radius-sm');
    root.style.removeProperty('--radius-md');
    root.style.removeProperty('--radius-lg');
    root.style.removeProperty('--radius-xl');
  }

  const isCustomRaster =
    typeof branding.logoUrl === 'string' &&
    /^(https:\/\/|data:image\/(png|jpeg|jpg|webp);base64,)/i.test(branding.logoUrl);
  setDocumentFavicon(isCustomRaster ? branding.logoUrl : buildFaviconDataUrl(primary, schoolName));
  setDocumentThemeColor(primary);
}

export function getSchoolRoleProfiles(school, primaryStudent = null) {
  const s = school || {};
  const schoolAdminName = s.schoolAdminName || 'School Admin Desk';
  const principalName = s.principalName || 'Principal Desk';
  const facultyName = s.facultyName || 'Faculty Lead';
  const financeName = s.financeName || 'Accounts Office';
  const studentName = primaryStudent?.name || 'Ayaan Mir';
  const parentName = s.parentName || 'Parent Desk';

  const firstWord = (full) => {
    const cleaned = String(full || '').trim();
    const parts = cleaned.split(/\s+/);
    if (parts.length >= 2 && /^(Dr\.|Mr\.|Mrs\.|Ms\.|Prof\.)$/i.test(parts[0])) {
      return `${parts[0]} ${parts[1]}`;
    }
    return parts[0] || cleaned;
  };

  return {
    school_admin: {
      label: 'School Admin',
      name: schoolAdminName,
      greetingName: `School Admin · ${firstWord(schoolAdminName)}`,
      initials: getInitials(schoolAdminName, 'SA'),
      email: s.schoolAdminEmail || 'admin@school.edu.in',
      workspaceTitle: 'School App & Role Security Console',
    },
    admin: {
      label: 'Principal',
      name: principalName,
      greetingName: `Good morning, ${firstWord(principalName)}`,
      initials: getInitials(principalName, 'PR'),
      email: s.principalEmail || 'principal@school.edu.in',
      workspaceTitle: 'Executive School Overview',
    },
    faculty: {
      label: 'Teacher',
      name: facultyName,
      greetingName: `Good morning, ${firstWord(facultyName)}`,
      initials: getInitials(facultyName, 'TR'),
      email: s.facultyEmail || 'faculty@school.edu.in',
      workspaceTitle: 'Classroom & Assessment Desk',
    },
    finance: {
      label: 'Accountant',
      name: financeName,
      greetingName: `Accounts Desk · ${firstWord(financeName)}`,
      initials: getInitials(financeName, 'AC'),
      email: s.financeEmail || 'accounts@school.edu.in',
      workspaceTitle: 'Fees, Challans & Accounts',
    },
    student: {
      label: 'Student',
      name: studentName,
      greetingName: `Assalam-o-Alaikum, ${firstWord(studentName)}`,
      initials: getInitials(studentName, 'ST'),
      email: `${studentName.toLowerCase().replace(/[^a-z0-9]+/g, '.')}@scholar.edu.in`,
      workspaceTitle: 'Student Scholar Portal',
    },
    parent: {
      label: 'Parent',
      name: parentName,
      greetingName: `Assalam-o-Alaikum, ${firstWord(parentName)}`,
      initials: getInitials(parentName, 'PT'),
      email: s.parentEmail || 'parent@school.edu.in',
      workspaceTitle: 'Parent & Guardian Portal',
    },
  };
}

export const DEFAULT_SCHOOL_SUMMARY = {
  id: 'chinar-valley-rajbagh',
  code: 'CV',
  name: 'Chinar Valley Sr. Sec. School',
  shortName: 'Chinar Valley',
  district: 'Rajbagh, Srinagar',
  board: 'CBSE',
  grades: 'Classes IX–XII',
  status: 'Active',
  schoolAdminName: 'Mr. Owais Ahmad Dar',
  schoolAdminEmail: 'admin@chinarvalley.edu.in',
  principalName: 'Dr. Farooq Ahmad Bhat',
  principalEmail: 'principal@chinarvalley.edu.in',
  facultyName: 'Ms. Mehvish Jan',
  facultyEmail: 'm.jan@chinarvalley.edu.in',
  financeName: 'Mr. Tariq Ahmad Lone',
  financeEmail: 'accounts@chinarvalley.edu.in',
  parentName: 'Mrs. Nusrat Mir',
  parentEmail: 'nusrat.mir@kashmirmail.in',
  rollSectionLabel: 'Class X-B',
  rollTeacherRoom: 'Ms. Mehvish Jan · Period 1 · Bio Lab 204',
  rollClassSize: 30,
  branding: {
    primaryColor: '#143C33',
    accentColor: '#B44318',
    surfaceTone: 'parchment',
    logoUrl: 'preset:chinar',
    tagline: 'CBSE Senior Secondary · Heritage of Learning',
  },
  billing: {
    planType: 'subscription',
    billingCycle: 'annual',
    planTier: 'Growth',
    amountINR: 96000,
    status: 'Active',
    renewalDate: 'Oct 2027',
    seatLimit: 1500,
  },
  protectedRoles: {
    school_admin: false,
    admin: false,
    faculty: false,
    finance: false,
    student: false,
    parent: false,
  },
  metrics: {
    studentCount: 1140,
    checkedInCount: 1062,
    attendancePct: '93.2%',
    attendanceDelta: '+0.4% vs Tue',
    collectedAmount: 684000,
    targetAmount: 780000,
    outstandingAmount: 34700,
    feesPct: 87.7,
    overdueCount: 2,
    busFleetCount: 8,
    scholarshipsAmount: 115000,
    scholarshipsFamilies: 18,
  },
};

export const TIMETABLE_BY_DAY = {
  Mon: [
    {
      period: 'Period 1',
      time: '8:50 – 9:35',
      classes: [
        { title: 'Mathematics (NCERT)', detail: 'Rm 301 · Core Maths' },
        { title: 'Urdu & Kashmiri Lit.', detail: 'Rm 108 · Regional Languages' },
      ],
    },
    {
      period: 'Period 2',
      time: '9:40 – 10:25',
      classes: [
        { title: 'Science & Biology', detail: 'Lab 204 · Practical Batch' },
        { title: 'History of Kashmir & India', detail: 'Rm 114 · Humanities' },
      ],
    },
    {
      period: 'Period 3',
      time: '10:35 – 11:20',
      classes: [
        { title: 'Physics & Chemistry Lab', detail: 'Lab B · Senior Wing' },
        { title: 'Sozni & Visual Arts', detail: 'Art Studio · Fine Arts' },
      ],
    },
    {
      period: 'Period 4',
      time: '11:25 – 12:10',
      classes: [
        { title: 'Computer Science (Python)', detail: 'Rm 402 · Computing Lab' },
        { title: 'English Core', detail: 'Rm 119 · Literature' },
      ],
    },
  ],
  Tue: [
    {
      period: 'Period 1',
      time: '8:50 – 9:35',
      classes: [
        { title: 'Biology Practical', detail: 'Lab 204 · Morning Batch' },
        { title: 'Mathematics Standard', detail: 'Rm 302 · Problem Lab' },
      ],
    },
    {
      period: 'Period 2',
      time: '9:40 – 10:25',
      classes: [
        { title: 'Geography & Ecology', detail: 'Rm 214 · Valley Studies' },
        { title: 'Physics Mechanics', detail: 'Lab A · Applied Physics' },
      ],
    },
    {
      period: 'Period 3',
      time: '10:35 – 11:20',
      classes: [
        { title: 'English Composition', detail: 'Rm 118 · Writing Lab' },
        { title: 'Santoor & Folk Choir', detail: 'Hall B · Cultural Wing' },
      ],
    },
    {
      period: 'Period 4',
      time: '11:25 – 12:10',
      classes: [
        { title: 'House Assembly & Mentor', detail: 'Main Hall · Class Advisors' },
        { title: 'Indoor Athletics', detail: 'Sports Complex · Winter Track' },
      ],
    },
  ],
  Wed: [
    {
      period: 'Period 1',
      time: '8:50 – 9:35',
      classes: [
        { title: 'Mathematics (NCERT)', detail: 'Rm 301 · Morning Session' },
        { title: 'Urdu & Kashmiri Lit.', detail: 'Rm 108 · Verse Study' },
      ],
    },
    {
      period: 'Period 2 · Live',
      time: '9:40 – 10:25',
      isLive: true,
      classes: [
        { title: 'Biology Practical', detail: 'Lab 204 · Substitute Cover', badge: 'Sub' },
        { title: 'History of Kashmir & India', detail: 'Rm 114 · Humanities' },
      ],
    },
    {
      period: 'Period 3',
      time: '10:35 – 11:20',
      classes: [
        { title: 'Chemistry Lab', detail: 'Lab B · Titration Prep' },
        { title: 'Sozni & Visual Arts', detail: 'Art Studio · Craft Wing' },
      ],
    },
    {
      period: 'Period 4',
      time: '11:25 – 12:10',
      classes: [
        { title: 'Computer Science (Python)', detail: 'Rm 402 · Computing Lab' },
        { title: 'English Core', detail: 'Rm 119 · Reading Seminar' },
      ],
    },
  ],
  Thu: [
    {
      period: 'Period 1',
      time: '8:50 – 9:35',
      classes: [
        { title: 'Data Structures & SQL', detail: 'Rm 402 · Computer Dept' },
        { title: 'English Core', detail: 'Rm 119 · Debate Prep' },
      ],
    },
    {
      period: 'Period 2',
      time: '9:40 – 10:25',
      classes: [
        { title: 'Organic Chemistry', detail: 'Lab B · Senior Wing' },
        { title: 'Sozni & Visual Arts', detail: 'Art Studio · Design' },
      ],
    },
    {
      period: 'Period 3',
      time: '10:35 – 11:20',
      classes: [
        { title: 'Mathematics (NCERT)', detail: 'Rm 301 · Core Maths' },
        { title: 'Urdu & Kashmiri Lit.', detail: 'Rm 108 · Grammar' },
      ],
    },
    {
      period: 'Period 4',
      time: '11:25 – 12:10',
      classes: [
        { title: 'Biology Honours', detail: 'Lab 204 · Lab Seminar' },
        { title: 'Social Science', detail: 'Rm 114 · Civics' },
      ],
    },
  ],
  Fri: [
    {
      period: 'Period 1',
      time: '8:50 – 9:35',
      classes: [
        { title: 'Friday Science Colloquium', detail: 'Main Hall · Science Dept' },
        { title: 'Kashmiri Prose Seminar', detail: 'Rm 118 · Humanities' },
      ],
    },
    {
      period: 'Period 2',
      time: '9:40 – 10:25',
      classes: [
        { title: 'Olympiad Maths Workshop', detail: 'Rm 301 · Problem Solving' },
        { title: 'Civics & Constitution', detail: 'Rm 114 · Social Studies' },
      ],
    },
    {
      period: 'Period 3',
      time: '10:35 – 11:20',
      classes: [
        { title: 'Atal Tinkering Lab', detail: 'Lab 402 · Robotics' },
        { title: 'Papier-Mâché Craft', detail: 'Art Studio · Heritage Arts' },
      ],
    },
    {
      period: 'Period 4',
      time: '11:25 – 12:10',
      classes: [
        { title: 'School Assembly', detail: 'Main Courtyard · Principal Desk' },
        { title: 'Early Friday Dispersal', detail: 'School buses depart 12:30 PM' },
      ],
    },
  ],
};

export const DEFAULT_SETTINGS = {
  termName: 'Term II · Winter Session 2026',
  rollCutoff: '830',
  termDates: 'Oct 14 – Dec 20, 2026',
  gradingScale: 'cbse10',
  autoNudgeRolls: true,
  busDelayAlerts: true,
  digitalGatePass: true,
};

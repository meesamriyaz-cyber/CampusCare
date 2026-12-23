export const MODULE_CATALOG = [
  {
    id: 'payments',
    name: 'Online Payments (Razorpay)',
    shortLabel: 'Payments',
    category: 'paid_addon',
    description: 'Web checkout, Expo Android payment links, webhook verification & receipts.',
    defaultPriceINR: 2000,
    defaultCycle: 'monthly',
    defaultLicensed: true,
    status: 'available',
    envFlag: 'ENABLE_PAYMENTS',
  },
  {
    id: 'accounting',
    name: 'Enterprise Accounting & GST',
    shortLabel: 'Accounts & GST',
    category: 'paid_addon',
    description: 'Double-entry ledger, AP bills, payroll, fixed assets, GSTR-1/3B & 2B recon.',
    defaultPriceINR: 4500,
    defaultCycle: 'monthly',
    defaultLicensed: true,
    status: 'available',
    envFlag: 'ENABLE_ACCOUNTING',
  },
  {
    id: 'aiChat',
    name: 'AI Help Assistant',
    shortLabel: 'AI Assistant',
    category: 'paid_addon',
    description: 'In-app navigation assistant for staff, parents, and students.',
    defaultPriceINR: 1000,
    defaultCycle: 'monthly',
    defaultLicensed: true,
    status: 'available',
    envFlag: 'ENABLE_AI_CHAT',
  },
  {
    id: 'transport',
    name: 'Fleet & Transport GPS',
    shortLabel: 'Transport',
    category: 'paid_addon',
    description: 'Live bus routes, boarding logs, delay alerts & parent pickup tracking.',
    defaultPriceINR: 2500,
    defaultCycle: 'monthly',
    defaultLicensed: false,
    status: 'available',
    envFlag: 'ENABLE_TRANSPORT',
  },
];

export const VALID_MODULE_IDS = MODULE_CATALOG.map((m) => m.id);
const VALID_CYCLES = new Set(['monthly', 'quarterly', 'half_yearly', 'annual', 'one_time']);

export function isModuleGloballyEnabled(moduleId) {
  const meta = MODULE_CATALOG.find((m) => m.id === moduleId);
  if (!meta) return false;
  if (meta.status === 'coming_soon') return false;
  return String(process.env[meta.envFlag] ?? 'true').trim().toLowerCase() !== 'false';
}

export function normalizeModuleEntitlements(rawEntitlements = {}, fallback = {}) {
  const out = {};
  for (const meta of MODULE_CATALOG) {
    const incoming = rawEntitlements?.[meta.id];
    const prev = fallback?.[meta.id];
    const licensed =
      typeof incoming?.licensed === 'boolean'
        ? incoming.licensed
        : typeof prev?.licensed === 'boolean'
          ? prev.licensed
          : meta.defaultLicensed;
    const rawPrice = incoming?.priceINR ?? prev?.priceINR ?? meta.defaultPriceINR;
    const priceINR = Math.max(0, Math.round(Number(rawPrice) || 0));
    const rawCycle = incoming?.billingCycle ?? prev?.billingCycle ?? meta.defaultCycle;
    const billingCycle = VALID_CYCLES.has(rawCycle) ? rawCycle : meta.defaultCycle;
    out[meta.id] = {
      licensed: meta.status === 'coming_soon' ? false : licensed,
      priceINR,
      billingCycle,
    };
  }
  return out;
}

export function normalizeModuleToggles(rawModules = {}, existingModules = {}) {
  return {
    paymentsEnabled:
      typeof rawModules?.paymentsEnabled === 'boolean'
        ? rawModules.paymentsEnabled
        : existingModules?.paymentsEnabled !== false,
    accountingEnabled:
      typeof rawModules?.accountingEnabled === 'boolean'
        ? rawModules.accountingEnabled
        : existingModules?.accountingEnabled !== false,
    aiChatEnabled:
      typeof rawModules?.aiChatEnabled === 'boolean'
        ? rawModules.aiChatEnabled
        : existingModules?.aiChatEnabled !== false,
    transportEnabled:
      typeof rawModules?.transportEnabled === 'boolean'
        ? rawModules.transportEnabled
        : Boolean(existingModules?.transportEnabled),
  };
}

export function getModuleToggleKey(moduleId) {
  return `${moduleId}Enabled`;
}

export function isSchoolModuleLicensed(school, moduleId) {
  const entitlements = normalizeModuleEntitlements(school?.moduleEntitlements || {});
  return Boolean(entitlements[moduleId]?.licensed);
}

export function isSchoolModuleActive(school, moduleId) {
  if (!isModuleGloballyEnabled(moduleId)) return false;
  if (!isSchoolModuleLicensed(school, moduleId)) return false;
  const toggles = normalizeModuleToggles(school?.modules || {});
  return toggles[getModuleToggleKey(moduleId)] !== false;
}

export function computeActiveModulesMap(school) {
  const active = {};
  for (const meta of MODULE_CATALOG) {
    active[meta.id] = isSchoolModuleActive(school, meta.id);
  }
  return active;
}

export function getBillingCycleMonths(cycle) {
  if (cycle === 'monthly') return 1;
  if (cycle === 'quarterly') return 3;
  if (cycle === 'half_yearly') return 6;
  if (cycle === 'annual') return 12;
  return 0;
}

export function computeSchoolAddonMrrINR(school, { includeTrial = false } = {}) {
  const status = school?.billing?.status || school?.status;
  if (status === 'Suspended' || status === 'Pending') return 0;
  if (status === 'Trial' && !includeTrial) return 0;
  const entitlements = normalizeModuleEntitlements(school?.moduleEntitlements || {});
  let total = 0;
  for (const meta of MODULE_CATALOG) {
    const ent = entitlements[meta.id];
    if (!ent?.licensed) continue;
    const months = getBillingCycleMonths(ent.billingCycle);
    if (months > 0) {
      total += Math.round(ent.priceINR / months);
    }
  }
  return total;
}

export function computeSchoolAddonOneTimeINR(school) {
  const entitlements = normalizeModuleEntitlements(school?.moduleEntitlements || {});
  let total = 0;
  for (const meta of MODULE_CATALOG) {
    const ent = entitlements[meta.id];
    if (ent?.licensed && ent.billingCycle === 'one_time') {
      total += ent.priceINR;
    }
  }
  return total;
}

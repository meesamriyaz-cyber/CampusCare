export const MODULE_CATALOG = [
  {
    id: 'payments',
    name: 'Online Payments (Razorpay)',
    shortLabel: 'Payments',
    description: 'Web checkout, Expo Android payment links, webhook verification & receipts.',
    defaultPriceINR: 2000,
    defaultCycle: 'monthly',
    defaultLicensed: true,
    status: 'available',
    envKey: 'VITE_ENABLE_PAYMENTS',
  },
  {
    id: 'accounting',
    name: 'Enterprise Accounting & GST',
    shortLabel: 'Accounts & GST',
    description: 'Double-entry ledger, AP bills, payroll, fixed assets, GSTR-1/3B & 2B recon.',
    defaultPriceINR: 4500,
    defaultCycle: 'monthly',
    defaultLicensed: true,
    status: 'available',
    envKey: 'VITE_ENABLE_ACCOUNTING',
  },
  {
    id: 'aiChat',
    name: 'AI Help Assistant',
    shortLabel: 'AI Assistant',
    description: 'In-app navigation assistant for staff, parents, and students.',
    defaultPriceINR: 1000,
    defaultCycle: 'monthly',
    defaultLicensed: true,
    status: 'available',
    envKey: 'VITE_ENABLE_AI_CHAT',
  },
  {
    id: 'transport',
    name: 'Fleet & Transport GPS',
    shortLabel: 'Transport',
    description: 'Live bus routes, boarding logs, delay alerts & parent pickup tracking.',
    defaultPriceINR: 2500,
    defaultCycle: 'monthly',
    defaultLicensed: false,
    status: 'available',
    envKey: 'VITE_ENABLE_TRANSPORT',
  },
];

export function isModuleEnvEnabled(moduleId) {
  const meta = MODULE_CATALOG.find((m) => m.id === moduleId);
  if (!meta || meta.status === 'coming_soon') return false;
  return String(import.meta.env[meta.envKey] ?? 'true').trim().toLowerCase() !== 'false';
}

export function isSchoolModuleLicensed(school, moduleId) {
  const meta = MODULE_CATALOG.find((m) => m.id === moduleId);
  if (!meta || meta.status === 'coming_soon') return false;
  const ent = school?.moduleEntitlements?.[moduleId];
  if (typeof ent?.licensed === 'boolean') return ent.licensed;
  return Boolean(meta.defaultLicensed);
}

export function isSchoolModuleActive(school, moduleId) {
  if (!isModuleEnvEnabled(moduleId)) return false;
  if (!school) return false;
  if (typeof school.activeModules?.[moduleId] === 'boolean') {
    return school.activeModules[moduleId];
  }
  if (!isSchoolModuleLicensed(school, moduleId)) return false;
  return school?.modules?.[`${moduleId}Enabled`] !== false;
}

export function formatAddonCycleSuffix(cycle) {
  if (cycle === 'quarterly') return '/qtr';
  if (cycle === 'half_yearly') return '/6 mo';
  if (cycle === 'annual') return '/yr';
  if (cycle === 'one_time') return ' one-time';
  return '/mo';
}

export function getLicensedAddonDetails(moduleEntitlements = {}) {
  const items = [];
  for (const meta of MODULE_CATALOG) {
    const ent = moduleEntitlements?.[meta.id];
    if (!ent?.licensed) continue;
    const priceINR = Math.max(0, Math.round(Number(ent.priceINR) || 0));
    const billingCycle = ent.billingCycle || meta.defaultCycle;
    items.push({
      id: meta.id,
      name: meta.name,
      shortLabel: meta.shortLabel,
      priceINR,
      billingCycle,
      cycleSuffix: formatAddonCycleSuffix(billingCycle),
    });
  }
  return items;
}

export function createDefaultEntitlements() {
  const out = {};
  for (const meta of MODULE_CATALOG) {
    out[meta.id] = {
      licensed: meta.status === 'coming_soon' ? false : meta.defaultLicensed,
      priceINR: meta.defaultPriceINR,
      billingCycle: meta.defaultCycle,
    };
  }
  return out;
}

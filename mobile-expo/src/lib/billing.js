export const MOBILE_MODULE_CATALOG = [
  {
    id: 'payments',
    name: 'Online Payments (Razorpay)',
    shortLabel: 'Payments',
    description: 'Web checkout, Expo Android payment links, webhook verification & receipts.',
    defaultPriceINR: 2000,
    defaultCycle: 'monthly',
  },
  {
    id: 'accounting',
    name: 'Enterprise Accounting & GST',
    shortLabel: 'Accounts & GST',
    description: 'Double-entry ledger, AP bills, payroll, fixed assets, GSTR-1/3B & 2B recon.',
    defaultPriceINR: 4500,
    defaultCycle: 'monthly',
  },
  {
    id: 'aiChat',
    name: 'AI Help Assistant',
    shortLabel: 'AI Assistant',
    description: 'In-app navigation assistant for staff, parents, and students.',
    defaultPriceINR: 1000,
    defaultCycle: 'monthly',
  },
  {
    id: 'transport',
    name: 'Fleet & Transport GPS',
    shortLabel: 'Transport',
    description: 'Live bus routes, boarding logs, delay alerts & parent pickup tracking.',
    defaultPriceINR: 2500,
    defaultCycle: 'monthly',
  },
];

const BILLING_CYCLE_LABELS = {
  monthly: 'Monthly',
  quarterly: 'Quarterly',
  half_yearly: 'Half-Yearly',
  annual: 'Annual',
  one_time: 'One-Time',
};

export function getCycleMonths(cycle) {
  if (cycle === 'monthly') return 1;
  if (cycle === 'quarterly') return 3;
  if (cycle === 'half_yearly') return 6;
  if (cycle === 'annual') return 12;
  return 0;
}

export function formatAddonCycleSuffix(cycle) {
  if (cycle === 'quarterly') return '/qtr';
  if (cycle === 'half_yearly') return '/6 mo';
  if (cycle === 'annual') return '/yr';
  if (cycle === 'one_time') return ' one-time';
  return '/mo';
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

export function getLicensedAddonDetails(moduleEntitlements = {}) {
  const items = [];
  for (const meta of MOBILE_MODULE_CATALOG) {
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
  const amcAnnualINR =
    planType === 'one_time' ? Math.max(0, Math.round(Number(billing.amcAnnualINR) || 0)) : 0;
  const discountType = ['none', 'flat', 'percent'].includes(billing.discountType)
    ? billing.discountType
    : 'none';
  const discountValueRaw = Math.max(0, Number(billing.discountValue) || 0);
  const discountValue =
    discountType === 'percent' ? Math.min(100, discountValueRaw) : Math.round(discountValueRaw);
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

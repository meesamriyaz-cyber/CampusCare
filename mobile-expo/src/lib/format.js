export const TIMETABLE_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];

export function formatINR(value) {
  const num = Number(value) || 0;
  return `₹${num.toLocaleString('en-IN')}`;
}

export function getInitials(name, fallback = 'CC') {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return fallback;
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function getTodayIsoDate() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getCurrentTimetableDay() {
  const day = new Date().getDay();
  const map = { 1: 'Mon', 2: 'Tue', 3: 'Wed', 4: 'Thu', 5: 'Fri' };
  return map[day] || 'Mon';
}

export function parseAttendancePercent(value) {
  const num = parseFloat(String(value || '').replace(/[^0-9.]/g, ''));
  if (!Number.isFinite(num)) return 0;
  return Math.max(0, Math.min(100, Math.round(num)));
}

export function csvCell(value) {
  let str = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function studentSectionOf(grade) {
  const g = String(grade || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  if (g.includes('xi') || g.includes('11') || g.includes('viii') || g.includes('vb')) return '11a';
  return '10b';
}

export const PAYMENT_MODES = ['UPI', 'Cash', 'Bank Transfer', 'Cheque'];
export const INVOICE_STATUS_FILTERS = ['All', 'Pending Verification', 'Overdue', 'Due', 'Paid'];

export function matchesInvoiceFilter(invoice, filter) {
  const f = String(filter || 'All').toLowerCase();
  if (f === 'all') return true;
  const st = String(invoice?.status || '').toLowerCase();
  if (f === 'due') return st.startsWith('due');
  return st === f;
}

export function invoiceStatusTone(status) {
  const s = String(status || '').toLowerCase();
  if (s === 'paid') return 'success';
  if (s === 'overdue') return 'error';
  if (s === 'pending verification' || s.startsWith('due')) return 'warning';
  return 'neutral';
}

export function computeFeeSummary(school, invoices = []) {
  const list = Array.isArray(invoices) ? invoices : [];
  const serverMetrics = school?.metrics || {};
  const paidInvoices = list.filter((inv) => String(inv?.status || '').toLowerCase() === 'paid');
  const openInvoices = list.filter((inv) => String(inv?.status || '').toLowerCase() !== 'paid');

  const ledgerPaidTotal = paidInvoices.reduce((sum, inv) => sum + (Number(inv?.amount) || 0), 0);
  const ledgerDueTotal = openInvoices.reduce((sum, inv) => sum + (Number(inv?.amount) || 0), 0);
  const pendingUtrCount = openInvoices.filter(
    (inv) => String(inv?.status || '').toLowerCase() === 'pending verification'
  ).length;
  const openRemindersCount = openInvoices.filter((inv) => !inv?.reminded).length;
  const computedOverdueCount = openInvoices.filter(
    (inv) => String(inv?.status || '').toLowerCase() === 'overdue'
  ).length;

  const modeTotals = PAYMENT_MODES.reduce((acc, mode) => {
    acc[mode] = paidInvoices
      .filter((inv) => (inv?.paymentMode || 'UPI') === mode)
      .reduce((sum, inv) => sum + (Number(inv?.amount) || 0), 0);
    return acc;
  }, {});

  const collectedAmount =
    Number.isFinite(Number(serverMetrics.collectedAmount))
      ? Number(serverMetrics.collectedAmount)
      : ledgerPaidTotal;
  const outstandingAmount =
    Number.isFinite(Number(serverMetrics.outstandingAmount))
      ? Number(serverMetrics.outstandingAmount)
      : ledgerDueTotal;
  const targetAmount =
    Number.isFinite(Number(serverMetrics.targetAmount)) && Number(serverMetrics.targetAmount) > 0
      ? Number(serverMetrics.targetAmount)
      : Math.max(collectedAmount + outstandingAmount, 1);
  const feesPct =
    Number.isFinite(Number(serverMetrics.feesPct))
      ? Number(serverMetrics.feesPct)
      : Number(((collectedAmount / targetAmount) * 100).toFixed(1));
  const overdueCount =
    Number.isFinite(Number(serverMetrics.overdueCount))
      ? Number(serverMetrics.overdueCount)
      : computedOverdueCount;

  return {
    collectedAmount,
    targetAmount,
    outstandingAmount,
    feesPct,
    overdueCount,
    scholarshipsAmount: Number(serverMetrics.scholarshipsAmount) || 0,
    scholarshipsFamilies: Number(serverMetrics.scholarshipsFamilies) || 0,
    ledgerPaidTotal,
    ledgerDueTotal,
    pendingUtrCount,
    openRemindersCount,
    modeTotals,
  };
}

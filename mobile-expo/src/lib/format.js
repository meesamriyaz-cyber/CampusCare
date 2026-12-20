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

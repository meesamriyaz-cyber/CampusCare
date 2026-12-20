const WEEKDAY_KEYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const TIMETABLE_WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];

export function getTodayIsoDate(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getCurrentTimetableDay(date = new Date()) {
  const short = WEEKDAY_KEYS[date.getDay()];
  return TIMETABLE_WEEKDAYS.includes(short) ? short : 'Mon';
}

export function formatHeaderDateLabel(date = new Date()) {
  return date
    .toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'short',
      day: 'numeric',
    })
    .toUpperCase();
}

export function formatShortDateLabel(date = new Date()) {
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

export function formatFullDateLabel(date = new Date()) {
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatTimeLabel(date = new Date()) {
  return date.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatIsoDateForDisplay(isoDate) {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate || '';
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  if (Number.isNaN(dt.getTime())) return isoDate;
  return formatFullDateLabel(dt);
}

export function formatCutoffLabel(rollCutoff = '830') {
  const digits = String(rollCutoff || '830').replace(/\D/g, '');
  if (digits.length === 3) {
    return `${digits[0]}:${digits.slice(1)} AM`;
  }
  if (digits.length === 4) {
    const hh = Number(digits.slice(0, 2));
    const mm = digits.slice(2);
    const suffix = hh >= 12 ? 'PM' : 'AM';
    const hour12 = hh % 12 === 0 ? 12 : hh % 12;
    return `${hour12}:${mm} ${suffix}`;
  }
  return '8:30 AM';
}

export function getFutureIsoDate(daysAhead = 10) {
  const dt = new Date();
  dt.setDate(dt.getDate() + daysAhead);
  return getTodayIsoDate(dt);
}

function normalizeApiBase(rawValue) {
  let value = String(rawValue || '').trim();
  if (!value) return '';
  if (!/^https?:\/\//i.test(value) && !value.startsWith('/')) {
    const isLocal = /^(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(value);
    value = `${isLocal ? 'http' : 'https'}://${value}`;
  }
  return value.replace(/\/+$/, '').replace(/\/api$/i, '');
}

const RAW_API_BASE = normalizeApiBase(import.meta.env?.VITE_API_BASE_URL);

export function getApiBaseUrl() {
  return RAW_API_BASE;
}

export function resolveApiUrl(path) {
  const safePath = String(path || '');
  if (/^https?:\/\//i.test(safePath)) return safePath;
  const normalized = safePath.startsWith('/') ? safePath : `/${safePath}`;
  return RAW_API_BASE ? `${RAW_API_BASE}${normalized}` : normalized;
}

export function resolveWsUrl(path = '/ws/messages') {
  const safePath = String(path || '/ws/messages');
  const normalized = safePath.startsWith('/') ? safePath : `/${safePath}`;

  if (RAW_API_BASE) {
    try {
      const parsed = new URL(RAW_API_BASE);
      const wsProto = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
      return `${wsProto}//${parsed.host}${normalized}`;
    } catch {
      // Fall through to current window origin if VITE_API_BASE_URL is malformed
    }
  }

  const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${wsProto}//${window.location.host}${normalized}`;
}

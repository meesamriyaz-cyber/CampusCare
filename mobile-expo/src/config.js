import { DEFAULT_PRODUCTION_API_URL } from './providerConfig';

export function normalizeBaseUrl(raw) {
  let value = String(raw || '').trim();
  if (!value) return '';
  if (!/^https?:\/\//i.test(value)) {
    const isLocal = /^(localhost|127\.0\.0\.1|10\.0\.2\.2|192\.168\.|10\.|172\.)(:\d+)?(\/|$)/i.test(
      value
    );
    value = `${isLocal ? 'http' : 'https'}://${value}`;
  }
  return value.replace(/\/+$/, '').replace(/\/api$/i, '');
}

const DEFAULT_DEV_API_URL = 'http://192.168.29.162:3000';

const isProduction =
  process.env.NODE_ENV === 'production' ||
  (typeof __DEV__ !== 'undefined' && !__DEV__);

const envUrl = normalizeBaseUrl(process.env.EXPO_PUBLIC_API_URL);

// Explicit EXPO_PUBLIC_API_URL always wins; otherwise auto-switch between LAN dev and Render production.
export const API_BASE_URL =
  envUrl || (isProduction ? DEFAULT_PRODUCTION_API_URL : DEFAULT_DEV_API_URL);

export const IS_PRODUCTION_BUILD = isProduction;

export const IS_LOCAL_API = /^http:\/\/(localhost|127\.0\.0\.1|10\.0\.2\.2|192\.168\.|10\.|172\.)/i.test(
  API_BASE_URL
);

export function buildWsUrl(path = '/ws/messages') {
  const safePath = path.startsWith('/') ? path : `/${path}`;
  if (API_BASE_URL.startsWith('https://')) {
    return `${API_BASE_URL.replace(/^https:\/\//, 'wss://')}${safePath}`;
  }
  return `${API_BASE_URL.replace(/^http:\/\//, 'ws://')}${safePath}`;
}

export const AI_CHAT_ENV_ENABLED =
  String(process.env.EXPO_PUBLIC_ENABLE_AI_CHAT ?? 'true').trim().toLowerCase() !== 'false';

export const PAYMENTS_ENV_ENABLED =
  String(process.env.EXPO_PUBLIC_ENABLE_PAYMENTS ?? 'true').trim().toLowerCase() !== 'false';

export const TRANSPORT_ENV_ENABLED =
  String(process.env.EXPO_PUBLIC_ENABLE_TRANSPORT ?? 'true').trim().toLowerCase() !== 'false';

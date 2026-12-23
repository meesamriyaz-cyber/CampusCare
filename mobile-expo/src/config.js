import { Platform } from 'react-native';

export function normalizeBaseUrl(raw) {
  let value = String(raw || '').trim();
  if (!value) return '';
  if (!/^https?:\/\//i.test(value)) {
    const isLocal = /^(localhost|127\.0\.0\.1|10\.0\.2\.2)(:\d+)?(\/|$)/i.test(value);
    value = `${isLocal ? 'http' : 'https'}://${value}`;
  }
  return value.replace(/\/+$/, '').replace(/\/api$/i, '');
}

const envUrl = normalizeBaseUrl(process.env.EXPO_PUBLIC_API_URL);

// Default to Android emulator loopback (10.0.2.2) or localhost when unset in dev.
export const API_BASE_URL =
  envUrl || (Platform.OS === 'android' ? 'http://10.0.2.2:3000' : 'http://localhost:3000');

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

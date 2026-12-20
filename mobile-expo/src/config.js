import { Platform } from 'react-native';

function normalizeBaseUrl(raw) {
  return String(raw || '').trim().replace(/\/+$/, '');
}

const envUrl = normalizeBaseUrl(process.env.EXPO_PUBLIC_API_URL);

// Default to Android emulator loopback (10.0.2.2) or localhost when unset in dev.
export const API_BASE_URL =
  envUrl || (Platform.OS === 'android' ? 'http://10.0.2.2:3000' : 'http://localhost:3000');

export function buildWsUrl(path = '/ws/messages') {
  const safePath = path.startsWith('/') ? path : `/${path}`;
  if (API_BASE_URL.startsWith('https://')) {
    return `${API_BASE_URL.replace(/^https:\/\//, 'wss://')}${safePath}`;
  }
  return `${API_BASE_URL.replace(/^http:\/\//, 'ws://')}${safePath}`;
}

export const AI_CHAT_ENV_ENABLED =
  String(process.env.EXPO_PUBLIC_ENABLE_AI_CHAT ?? 'true').trim().toLowerCase() !== 'false';

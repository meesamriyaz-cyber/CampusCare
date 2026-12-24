import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

const TOKEN_KEY = 'campuscare.sessionToken';
const SCHOOL_KEY = 'campuscare.schoolSlug';
const BRANDING_KEY = 'campuscare.schoolBranding';
const SCHOOL_PROFILE_KEY = 'campuscare.schoolProfile';
const THEME_KEY = 'campuscare.darkMode';
const MAX_SAFE_LOGO_CHARS = 180000;

export async function saveSessionToken(token) {
  if (!token) {
    await SecureStore.deleteItemAsync(TOKEN_KEY).catch(() => {});
    return;
  }
  await SecureStore.setItemAsync(TOKEN_KEY, String(token));
}

export async function readSessionToken() {
  try {
    return await SecureStore.getItemAsync(TOKEN_KEY);
  } catch {
    return null;
  }
}

export async function clearSessionToken() {
  try {
    await SecureStore.deleteItemAsync(TOKEN_KEY);
  } catch {
    // ignore cleanup failures
  }
}

export async function saveSchoolSlug(slug) {
  try {
    const clean = String(slug || '').trim().toLowerCase();
    if (!clean) {
      await AsyncStorage.removeItem(SCHOOL_KEY);
    } else {
      await AsyncStorage.setItem(SCHOOL_KEY, clean);
    }
  } catch {
    // ignore storage errors
  }
}

export async function readSchoolSlug() {
  try {
    return ((await AsyncStorage.getItem(SCHOOL_KEY)) || '').trim().toLowerCase();
  } catch {
    return '';
  }
}

function sanitizeBrandingForStorage(branding, stripLargeLogo = false) {
  if (!branding || typeof branding !== 'object') return null;
  const copy = { ...branding };
  if (
    stripLargeLogo &&
    typeof copy.logoUrl === 'string' &&
    copy.logoUrl.startsWith('data:') &&
    copy.logoUrl.length > MAX_SAFE_LOGO_CHARS
  ) {
    copy.logoUrl = 'preset:chinar';
  }
  return copy;
}

export async function saveSchoolBranding(branding) {
  try {
    if (!branding || typeof branding !== 'object') {
      await AsyncStorage.removeItem(BRANDING_KEY);
      return;
    }
    const safe = sanitizeBrandingForStorage(branding, true);
    await AsyncStorage.setItem(BRANDING_KEY, JSON.stringify(safe));
  } catch {
    // Fallback without custom data-URI logo so colors & theme always persist
    try {
      const minimal = { ...branding, logoUrl: 'preset:chinar' };
      await AsyncStorage.setItem(BRANDING_KEY, JSON.stringify(minimal));
    } catch {
      // ignore storage errors
    }
  }
}

export async function readSchoolBranding() {
  try {
    const raw = await AsyncStorage.getItem(BRANDING_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

export async function saveSchoolProfile(school) {
  try {
    if (!school || typeof school !== 'object' || !school.id) {
      await AsyncStorage.removeItem(SCHOOL_PROFILE_KEY);
      return;
    }
    const profile = {
      id: String(school.id).trim().toLowerCase(),
      name: school.name || '',
      shortName: school.shortName || '',
      district: school.district || '',
      board: school.board || '',
      branding: sanitizeBrandingForStorage(school.branding, true),
    };
    await AsyncStorage.setItem(SCHOOL_PROFILE_KEY, JSON.stringify(profile));
  } catch {
    try {
      const fallback = {
        id: String(school.id).trim().toLowerCase(),
        name: school.name || '',
        shortName: school.shortName || '',
        district: school.district || '',
        board: school.board || '',
        branding: school.branding ? { ...school.branding, logoUrl: 'preset:chinar' } : null,
      };
      await AsyncStorage.setItem(SCHOOL_PROFILE_KEY, JSON.stringify(fallback));
    } catch {
      // ignore storage errors
    }
  }
}

export async function readSchoolProfile() {
  try {
    const raw = await AsyncStorage.getItem(SCHOOL_PROFILE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && parsed.id ? parsed : null;
  } catch {
    return null;
  }
}

export async function saveThemePref(mode) {
  try {
    await AsyncStorage.setItem(THEME_KEY, mode);
  } catch {
    // ignore
  }
}

export async function readThemePref() {
  try {
    return (await AsyncStorage.getItem(THEME_KEY)) || 'system';
  } catch {
    return 'system';
  }
}

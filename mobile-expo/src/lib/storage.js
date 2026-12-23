import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

const TOKEN_KEY = 'campuscare.sessionToken';
const SCHOOL_KEY = 'campuscare.schoolSlug';
const BRANDING_KEY = 'campuscare.schoolBranding';
const THEME_KEY = 'campuscare.darkMode';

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
    if (!slug) {
      await AsyncStorage.removeItem(SCHOOL_KEY);
    } else {
      await AsyncStorage.setItem(SCHOOL_KEY, String(slug).toLowerCase());
    }
  } catch {
    // ignore storage errors
  }
}

export async function readSchoolSlug() {
  try {
    return (await AsyncStorage.getItem(SCHOOL_KEY)) || '';
  } catch {
    return '';
  }
}

export async function saveSchoolBranding(branding) {
  try {
    if (!branding || typeof branding !== 'object') {
      await AsyncStorage.removeItem(BRANDING_KEY);
    } else {
      await AsyncStorage.setItem(BRANDING_KEY, JSON.stringify(branding));
    }
  } catch {
    // ignore storage errors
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

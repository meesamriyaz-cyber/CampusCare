import React, { useState } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { API_BASE_URL, IS_LOCAL_API } from '../src/config';
import {
  PROVIDER_EMAIL,
  PROVIDER_FRONTEND_HOST,
  PROVIDER_LOGO,
  PROVIDER_NAME,
  PROVIDER_PLATFORM_NAME,
} from '../src/providerConfig';
import { useMobileCampus } from '../src/context/MobileCampusContext';
import { SchoolLogo } from '../src/components/SchoolLogo';
import { ActionButton, Card } from '../src/components/UI';

export default function SignInScreen() {
  const {
    schools,
    activeSchool,
    selectedSchoolSlug,
    schoolLocked,
    selectSchool,
    login,
    loadSchools,
    busy,
    colors,
    isOnline,
    devicePendingCount,
  } = useMobileCampus();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [showSchoolPicker, setShowSchoolPicker] = useState(false);
  const [error, setError] = useState('');

  const pickerVisible = !schoolLocked || !activeSchool || showSchoolPicker;

  const handleSignIn = async () => {
    setError('');
    if (!selectedSchoolSlug) {
      setError('Select your school first.');
      return;
    }
    if (!email.trim() || !password) {
      setError('Enter both your school email and password.');
      return;
    }
    try {
      await login({ schoolId: selectedSchoolSlug, email, password });
      router.replace('/(tabs)');
    } catch (err) {
      setError(err?.message || 'Unable to sign in. Check your credentials and connection.');
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.brandBlock}>
            {activeSchool ? (
              <>
                <SchoolLogo
                  logoUrl={activeSchool.branding?.logoUrl}
                  primaryColor={activeSchool.branding?.primaryColor || colors.primary}
                  logoShape={activeSchool.branding?.logoShape}
                  logoFit={activeSchool.branding?.logoFit}
                  size={82}
                  borderColor={colors.border}
                  style={{ marginBottom: 4 }}
                />
                <Text style={[styles.title, { color: colors.text, textAlign: 'center' }]}>
                  {activeSchool.shortName || activeSchool.name}
                </Text>
                <Text style={[styles.providerName, { color: colors.primary }]}>
                  {activeSchool.board || 'School'} · {activeSchool.district || 'Campus Portal'}
                </Text>
                <Text style={[styles.subtitle, { color: colors.textMuted }]}>
                  {activeSchool.branding?.tagline ||
                    'School portal for attendance, fees, messages & live bus tracking'}
                </Text>
              </>
            ) : (
              <>
                <View style={[styles.logoRing, { borderColor: colors.border }]}>
                  <Image
                    source={PROVIDER_LOGO}
                    style={styles.logoImage}
                    resizeMode="contain"
                    accessibilityLabel={PROVIDER_NAME}
                  />
                </View>
                <Text style={[styles.title, { color: colors.text }]}>{PROVIDER_PLATFORM_NAME}</Text>
                <Text style={[styles.providerName, { color: colors.primary }]}>{PROVIDER_NAME}</Text>
                <Text style={[styles.subtitle, { color: colors.textMuted }]}>
                  School portal for attendance, fees, messages &amp; live bus tracking
                </Text>
              </>
            )}
          </View>

          <Card colors={colors} style={{ gap: 14 }}>
            {!isOnline ? (
              <View style={[styles.offlineBox, { backgroundColor: colors.warningBg }]}>
                <Ionicons name="cloud-offline-outline" size={18} color={colors.warningText} />
                <Text style={[styles.offlineText, { color: colors.warningText }]}>
                  You appear offline. Cached school branding is loaded, but signing in requires an
                  internet connection.
                  {devicePendingCount > 0
                    ? ` ${devicePendingCount} saved offline change${devicePendingCount === 1 ? '' : 's'} remain safe on this device.`
                    : ''}
                </Text>
              </View>
            ) : null}
            <View style={{ gap: 8 }}>
              <View style={styles.rowBetween}>
                <Text style={[styles.label, { color: colors.textMuted }]}>
                  {pickerVisible ? 'SELECT SCHOOL' : 'LOCKED SCHOOL PORTAL'}
                </Text>
                {!pickerVisible ? (
                  <Pressable onPress={() => setShowSchoolPicker(true)}>
                    <Text style={{ fontSize: 12, fontWeight: '700', color: colors.primary }}>
                      Switch school
                    </Text>
                  </Pressable>
                ) : schools.length === 0 ? (
                  <Pressable onPress={() => loadSchools().catch(() => {})}>
                    <Text style={{ fontSize: 12, fontWeight: '700', color: colors.primary }}>
                      Retry
                    </Text>
                  </Pressable>
                ) : schoolLocked && activeSchool ? (
                  <Pressable onPress={() => setShowSchoolPicker(false)}>
                    <Text style={{ fontSize: 12, fontWeight: '700', color: colors.primary }}>
                      Keep school
                    </Text>
                  </Pressable>
                ) : null}
              </View>
              {pickerVisible ? (
                schools.length === 0 ? (
                  <Text style={{ fontSize: 12.5, color: colors.textMuted }}>
                    No schools loaded yet. Check your network and tap Retry.
                  </Text>
                ) : (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    style={{ marginHorizontal: -16 }}
                    contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}
                  >
                    {schools.map((school) => {
                      const active = school.id === selectedSchoolSlug;
                      return (
                        <Pressable
                          key={school.id}
                          onPress={() => {
                            selectSchool(school.id);
                            setShowSchoolPicker(false);
                          }}
                          style={[
                            styles.schoolChip,
                            {
                              backgroundColor: active ? colors.primary : colors.cardLow,
                              borderColor: active ? colors.primary : colors.border,
                            },
                          ]}
                        >
                          <Text
                            style={{
                              fontSize: 13,
                              fontWeight: '700',
                              color: active ? colors.onPrimary || '#FFFFFF' : colors.text,
                            }}
                          >
                            {school.shortName || school.name}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                )
              ) : (
                <View
                  style={[
                    styles.lockedSchoolBox,
                    { backgroundColor: colors.cardLow, borderColor: colors.border },
                  ]}
                >
                  <Ionicons name="lock-closed-outline" size={14} color={colors.primary} />
                  <Text
                    numberOfLines={1}
                    style={{ flex: 1, fontSize: 13, fontWeight: '700', color: colors.text }}
                  >
                    {activeSchool.name}
                  </Text>
                </View>
              )}
              {activeSchool?.branding?.tagline ? (
                <Text style={{ fontSize: 12, color: colors.primary, fontWeight: '600' }}>
                  {pickerVisible ? `${activeSchool.name} · ` : ''}
                  {activeSchool.branding.tagline}
                </Text>
              ) : null}
            </View>

            <View style={{ gap: 6 }}>
              <Text style={[styles.label, { color: colors.textMuted }]}>SCHOOL EMAIL</Text>
              <TextInput
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                placeholder="name@school.edu.in"
                placeholderTextColor={colors.textMuted}
                style={[
                  styles.input,
                  { backgroundColor: colors.cardLow, borderColor: colors.border, color: colors.text },
                ]}
              />
            </View>

            <View style={{ gap: 6 }}>
              <Text style={[styles.label, { color: colors.textMuted }]}>PASSWORD</Text>
              <View style={styles.passWrap}>
                <TextInput
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry={!showPass}
                  placeholder="Enter your password"
                  placeholderTextColor={colors.textMuted}
                  style={[
                    styles.input,
                    {
                      flex: 1,
                      backgroundColor: colors.cardLow,
                      borderColor: colors.border,
                      color: colors.text,
                    },
                  ]}
                />
                <Pressable
                  onPress={() => setShowPass((p) => !p)}
                  accessibilityLabel={showPass ? 'Hide password' : 'Show password'}
                  style={[
                    styles.eyeBtn,
                    { backgroundColor: colors.cardLow, borderColor: colors.border },
                  ]}
                >
                  <Ionicons
                    name={showPass ? 'eye-off-outline' : 'eye-outline'}
                    size={20}
                    color={colors.textMuted}
                  />
                </Pressable>
              </View>
            </View>

            {error ? (
              <View style={[styles.errorBox, { backgroundColor: colors.errorBg }]}>
                <Text style={{ color: colors.errorText, fontSize: 13 }}>{error}</Text>
              </View>
            ) : null}

            <ActionButton
              label={busy ? 'Signing in…' : 'Sign in'}
              icon="log-in-outline"
              disabled={busy}
              onPress={handleSignIn}
              colors={colors}
            />
          </Card>

          <View style={styles.footerBlock}>
            <Pressable onPress={() => Linking.openURL(`mailto:${PROVIDER_EMAIL}`).catch(() => {})}>
              <Text style={[styles.footerText, { color: colors.textMuted }]}>
                Support: <Text style={{ color: colors.primary, fontWeight: '600' }}>{PROVIDER_EMAIL}</Text>
              </Text>
            </Pressable>
            <Text style={[styles.hint, { color: colors.textMuted }]}>
              {PROVIDER_FRONTEND_HOST}
              {IS_LOCAL_API ? ` · Local: ${API_BASE_URL}` : ''}
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 20,
    gap: 20,
  },
  brandBlock: {
    alignItems: 'center',
    gap: 6,
  },
  logoRing: {
    width: 82,
    height: 82,
    borderRadius: 999,
    backgroundColor: '#143F35',
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    marginBottom: 4,
  },
  logoImage: {
    width: '100%',
    height: '100%',
  },
  title: {
    fontSize: 27,
    fontWeight: '700',
  },
  providerName: {
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  subtitle: {
    fontSize: 13.5,
    textAlign: 'center',
    maxWidth: 290,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  label: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  schoolChip: {
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
    justifyContent: 'center',
  },
  lockedSchoolBox: {
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    fontSize: 15,
  },
  passWrap: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  eyeBtn: {
    width: 48,
    height: 48,
    borderWidth: 1,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorBox: {
    padding: 12,
    borderRadius: 12,
  },
  offlineBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    padding: 12,
    borderRadius: 12,
  },
  offlineText: {
    flex: 1,
    fontSize: 12.5,
    lineHeight: 17,
    fontWeight: '600',
  },
  footerBlock: {
    alignItems: 'center',
    gap: 4,
  },
  footerText: {
    fontSize: 12,
    textAlign: 'center',
  },
  hint: {
    fontSize: 11,
    textAlign: 'center',
  },
});

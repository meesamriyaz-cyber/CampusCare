import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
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
import { API_BASE_URL } from '../src/config';
import { useMobileCampus } from '../src/context/MobileCampusContext';
import { ActionButton, Card } from '../src/components/UI';

export default function SignInScreen() {
  const {
    schools,
    selectedSchoolSlug,
    selectSchool,
    login,
    loadSchools,
    busy,
    colors,
  } = useMobileCampus();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState('');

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
      setError(err?.message || 'Unable to sign in. Check your credentials and server URL.');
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
            <View style={[styles.crest, { backgroundColor: colors.primary }]}>
              <Ionicons name="school" size={28} color="#FFFFFF" />
            </View>
            <Text style={[styles.title, { color: colors.text }]}>CampusCare</Text>
            <Text style={[styles.subtitle, { color: colors.textMuted }]}>
              School operations, morning roll, fees &amp; parent portal
            </Text>
          </View>

          <Card colors={colors} style={{ gap: 14 }}>
            <View style={{ gap: 8 }}>
              <View style={styles.rowBetween}>
                <Text style={[styles.label, { color: colors.textMuted }]}>SELECT SCHOOL</Text>
                {schools.length === 0 ? (
                  <Pressable onPress={() => loadSchools().catch(() => {})}>
                    <Text style={{ fontSize: 12, fontWeight: '700', color: colors.primary }}>
                      Retry
                    </Text>
                  </Pressable>
                ) : null}
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {schools.map((school) => {
                  const active = school.id === selectedSchoolSlug;
                  return (
                    <Pressable
                      key={school.id}
                      onPress={() => selectSchool(school.id)}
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
                          color: active ? '#FFFFFF' : colors.text,
                        }}
                      >
                        {school.shortName || school.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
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

          <Text style={[styles.hint, { color: colors.textMuted }]}>
            Connected server: {API_BASE_URL}
          </Text>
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
    gap: 8,
  },
  crest: {
    width: 60,
    height: 60,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 30,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 14,
    textAlign: 'center',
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
  hint: {
    fontSize: 11,
    textAlign: 'center',
  },
});

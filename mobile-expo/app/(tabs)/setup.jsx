import React, { useEffect, useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Redirect, router } from 'expo-router';
import { useMobileCampus } from '../../src/context/MobileCampusContext';
import {
  ActionButton,
  Badge,
  Card,
  HeroCard,
} from '../../src/components/UI';
import { SchoolLogo } from '../../src/components/SchoolLogo';
import {
  computeBillingBreakdown,
  formatAddonCycleSuffix,
  getBillingCycleLabel,
  getLicensedAddonDetails,
  getPlanDisplayName,
  MOBILE_MODULE_CATALOG,
} from '../../src/lib/billing';
import { formatINR } from '../../src/lib/format';

const ROLL_CUTOFFS = [
  { key: '830', label: '8:30 AM' },
  { key: '845', label: '8:45 AM' },
  { key: '900', label: '9:00 AM' },
];

const GRADING_SCALES = [
  { key: 'cbse10', label: 'CBSE 10-Pt CGPA' },
  { key: 'jkbose100', label: 'JKBOSE 100-Mark' },
];

function buildDraft(settings, school) {
  return {
    schoolName: school?.name || '',
    district: school?.district || '',
    termName: settings?.termName || 'Term II · Winter Session 2026',
    termDates: settings?.termDates || 'Oct 14 – Dec 20, 2026',
    rollCutoff: settings?.rollCutoff || '830',
    gradingScale: settings?.gradingScale || 'cbse10',
    autoNudgeRolls: settings?.autoNudgeRolls !== false,
    busDelayAlerts: settings?.busDelayAlerts !== false,
    digitalGatePass: settings?.digitalGatePass !== false,
    modules: {
      paymentsEnabled: school?.modules?.paymentsEnabled !== false,
      accountingEnabled: school?.modules?.accountingEnabled !== false,
      aiChatEnabled: school?.modules?.aiChatEnabled !== false,
      transportEnabled: Boolean(school?.modules?.transportEnabled),
    },
    gstProfile: {
      gstin: school?.gstProfile?.gstin || '',
      stateCode: school?.gstProfile?.stateCode || '01',
      registrationType: school?.gstProfile?.registrationType || 'exempt_plus_taxable',
      defaultEduSac: school?.gstProfile?.defaultEduSac || '9992',
      tuitionExempt: school?.gstProfile?.tuitionExempt !== false,
    },
  };
}

export default function SchoolSetupScreen() {
  const {
    role,
    activeSchool,
    settings,
    schoolUsers,
    colors,
    darkMode,
    toggleDarkMode,
    refreshing,
    busy,
    refreshWorkspace,
    updateSettings,
  } = useMobileCampus();

  const canAccess = role === 'school_admin';
  const [draft, setDraft] = useState(() => buildDraft(settings, activeSchool));

  useEffect(() => {
    setDraft(buildDraft(settings, activeSchool));
  }, [settings, activeSchool]);

  const billing = activeSchool?.billing || {
    planType: 'subscription',
    billingCycle: 'annual',
    planTier: 'Growth',
    amountINR: 96000,
    status: 'Active',
    renewalDate: 'Oct 2027',
    seatLimit: 1500,
  };
  const billingBreakdown = useMemo(
    () => computeBillingBreakdown(billing, activeSchool?.moduleEntitlements || {}),
    [activeSchool?.moduleEntitlements, billing]
  );
  const licensedAddons = useMemo(
    () => getLicensedAddonDetails(activeSchool?.moduleEntitlements || {}),
    [activeSchool?.moduleEntitlements]
  );
  const planTitle = getPlanDisplayName(billing);
  const cycleLabel = getBillingCycleLabel(billing);
  const configuredUsers = schoolUsers.filter((u) => u.hasPassword).length;
  const branding = activeSchool?.branding || {};

  if (!canAccess) {
    return <Redirect href="/(tabs)" />;
  }

  const handleSave = async () => {
    try {
      await updateSettings(draft);
    } catch {
      // toast handled by context
    }
  };

  const totalLabel =
    billingBreakdown.planType === 'one_time'
      ? `${formatINR(billingBreakdown.oneTimeIncGstINR)} upfront${
          billingBreakdown.recurringMonthlyExGstINR > 0
            ? ` + ${formatINR(billingBreakdown.recurringMonthlyIncGstINR)}/mo`
            : ''
        }`
      : `${formatINR(billingBreakdown.recurringMonthlyIncGstINR)}/mo${
          billingBreakdown.cycleMonths === 12
            ? ` (${formatINR(billingBreakdown.recurringAnnualIncGstINR)}/yr)`
            : billingBreakdown.cycleMonths > 1
              ? ` (${formatINR(
                  billingBreakdown.recurringMonthlyIncGstINR * billingBreakdown.cycleMonths
                )}/${billingBreakdown.cycleMonths === 3 ? 'qtr' : '6mo'})`
              : ''
        }${
          billingBreakdown.oneTimeExGstINR > 0
            ? ` + ${formatINR(billingBreakdown.oneTimeIncGstINR)} upfront`
            : ''
        }`;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top']}>
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.headerEyebrow, { color: colors.textMuted }]}>
            {String(activeSchool?.code || 'SCHOOL').toUpperCase()} · {activeSchool?.board || 'CBSE'}
          </Text>
          <Text style={[styles.headerTitle, { color: colors.text }]}>School &amp; Term Setup</Text>
        </View>
        <ActionButton
          label={busy ? 'Saving…' : 'Save'}
          icon="checkmark-outline"
          disabled={busy}
          colors={colors}
          onPress={handleSave}
          style={{ minHeight: 40, paddingHorizontal: 14 }}
        />
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 32 }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={refreshWorkspace}
              tintColor={colors.primary}
              colors={[colors.primary]}
            />
          }
        >
          {/* White-Label Brand & Combined Plan Card */}
          <HeroCard colors={colors}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <SchoolLogo
                logoUrl={branding.logoUrl}
                primaryColor={branding.primaryColor || colors.primary}
                logoShape={branding.logoShape}
                logoFit={branding.logoFit}
                size={46}
                borderColor="rgba(255,255,255,0.28)"
              />
              <View style={{ flex: 1 }}>
                <Text style={[styles.heroEyebrow, { color: colors.onPrimaryContainer }]}>
                  WHITE-LABEL BRAND &amp; PLAN
                </Text>
                <Text style={styles.heroTitle} numberOfLines={2}>
                  {activeSchool?.name || 'School Portal'}
                </Text>
              </View>
            </View>
            {branding.tagline ? (
              <Text style={{ fontSize: 12.5, color: colors.onPrimaryContainer }}>
                {branding.tagline}
              </Text>
            ) : null}
            <View style={[styles.heroMeta, { borderTopColor: 'rgba(255,255,255,0.18)' }]}>
              <Text style={styles.heroMetaLine}>
                Plan: {planTitle} ({cycleLabel}) · {billing.status || 'Active'}
              </Text>
              <Text style={[styles.heroMetaLine, { fontWeight: '700' }]}>
                Total: {totalLabel}
                {billingBreakdown.gstRate > 0 ? ` (incl. ${billingBreakdown.gstRate}% GST)` : ''}
              </Text>
              <Text style={styles.heroMetaLine}>
                Base: {formatINR(billingBreakdown.baseNetINR)}
                {billingBreakdown.licensedAddonCount > 0
                  ? ` + ${billingBreakdown.licensedAddonCount} add-on${
                      billingBreakdown.licensedAddonCount > 1 ? 's' : ''
                    }`
                  : ''}{' '}
                · Seats: {Number(billing.seatLimit || 1500).toLocaleString('en-IN')}
                {billing.staffSeatLimit > 0 ? ` (${billing.staffSeatLimit} staff)` : ''}
              </Text>
              {licensedAddons.length > 0 ? (
                <Text style={[styles.heroMetaLine, { color: colors.onPrimaryContainer }]}>
                  Add-ons:{' '}
                  {licensedAddons
                    .map((item) =>
                      item.priceINR > 0
                        ? `${item.shortLabel} ${formatINR(item.priceINR)}${item.cycleSuffix}`
                        : `${item.shortLabel} (Included)`
                    )
                    .join(' · ')}
                </Text>
              ) : null}
              <Text style={styles.heroMetaLine}>
                {billing.status === 'Trial' && billing.trialEndsAt
                  ? `Trial ends: ${billing.trialEndsAt}`
                  : `Term: ${billing.renewalIsoDate || billing.renewalDate}`}{' '}
                · Support: {billing.supportTier || 'Standard'}
              </Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 2 }}>
                <Text style={[styles.heroMetaLine, { color: colors.onPrimaryContainer }]}>
                  Swatches:
                </Text>
                <View
                  style={[
                    styles.swatch,
                    { backgroundColor: branding.primaryColor || '#143C33' },
                  ]}
                />
                <View
                  style={[
                    styles.swatch,
                    { backgroundColor: branding.accentColor || '#B44318' },
                  ]}
                />
                <Text style={[styles.heroMetaLine, { color: colors.onPrimaryContainer }]}>
                  {branding.primaryColor || '#143C33'}
                </Text>
              </View>
            </View>
          </HeroCard>

          {/* School Profile & Academic Term */}
          <Card colors={colors} style={{ gap: 12 }}>
            <View style={styles.between}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>
                School profile &amp; term
              </Text>
              <Badge
                label={`${activeSchool?.board || 'CBSE'} · ${billing.status || 'Active'}`}
                tone={billing.status === 'Suspended' ? 'error' : 'success'}
                colors={colors}
              />
            </View>
            <View style={{ gap: 4 }}>
              <Text style={[styles.label, { color: colors.textMuted }]}>School name</Text>
              <TextInput
                value={draft.schoolName}
                onChangeText={(schoolName) => setDraft((prev) => ({ ...prev, schoolName }))}
                style={[
                  styles.input,
                  { backgroundColor: colors.cardLow, borderColor: colors.border, color: colors.text },
                ]}
              />
            </View>
            <View style={{ gap: 4 }}>
              <Text style={[styles.label, { color: colors.textMuted }]}>City / District</Text>
              <TextInput
                value={draft.district}
                onChangeText={(district) => setDraft((prev) => ({ ...prev, district }))}
                style={[
                  styles.input,
                  { backgroundColor: colors.cardLow, borderColor: colors.border, color: colors.text },
                ]}
              />
            </View>
            <View style={{ gap: 4 }}>
              <Text style={[styles.label, { color: colors.textMuted }]}>Term name</Text>
              <TextInput
                value={draft.termName}
                onChangeText={(termName) => setDraft((prev) => ({ ...prev, termName }))}
                style={[
                  styles.input,
                  { backgroundColor: colors.cardLow, borderColor: colors.border, color: colors.text },
                ]}
              />
            </View>
            <View style={{ gap: 4 }}>
              <Text style={[styles.label, { color: colors.textMuted }]}>Term dates</Text>
              <TextInput
                value={draft.termDates}
                onChangeText={(termDates) => setDraft((prev) => ({ ...prev, termDates }))}
                style={[
                  styles.input,
                  { backgroundColor: colors.cardLow, borderColor: colors.border, color: colors.text },
                ]}
              />
            </View>
            <View style={{ gap: 6 }}>
              <Text style={[styles.label, { color: colors.textMuted }]}>Morning roll cutoff</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {ROLL_CUTOFFS.map((opt) => {
                  const active = draft.rollCutoff === opt.key;
                  return (
                    <Pressable
                      key={opt.key}
                      onPress={() => setDraft((prev) => ({ ...prev, rollCutoff: opt.key }))}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? colors.primary : colors.cardLow,
                          borderColor: active ? colors.primary : colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: 12.5,
                          fontWeight: '600',
                          color: active ? colors.onPrimary || '#FFFFFF' : colors.text,
                        }}
                      >
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
            <View style={{ gap: 6 }}>
              <Text style={[styles.label, { color: colors.textMuted }]}>Grading scale</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {GRADING_SCALES.map((opt) => {
                  const active = draft.gradingScale === opt.key;
                  return (
                    <Pressable
                      key={opt.key}
                      onPress={() => setDraft((prev) => ({ ...prev, gradingScale: opt.key }))}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? colors.primary : colors.cardLow,
                          borderColor: active ? colors.primary : colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: 12.5,
                          fontWeight: '600',
                          color: active ? colors.onPrimary || '#FFFFFF' : colors.text,
                        }}
                      >
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </Card>

          {/* Care & Attendance Policies */}
          <Card colors={colors} style={{ gap: 10 }}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>
              Care &amp; attendance policies
            </Text>
            {[
              {
                key: 'autoNudgeRolls',
                title: 'Auto-nudge open homerooms',
                desc: 'Send reminder 15 min past roll cutoff',
              },
              {
                key: 'busDelayAlerts',
                title: 'Winter fog & bus delay alerts',
                desc: 'Notify guardians when route is > 10 min behind',
              },
              {
                key: 'digitalGatePass',
                title: 'Digital gate release pass',
                desc: 'Require code for early winter dismissal',
              },
            ].map((item, idx) => (
              <View
                key={item.key}
                style={[
                  styles.toggleRow,
                  idx > 0 && { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10 },
                ]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[styles.itemTitle, { color: colors.text }]}>{item.title}</Text>
                  <Text style={[styles.metaText, { color: colors.textMuted }]}>{item.desc}</Text>
                </View>
                <Switch
                  value={Boolean(draft[item.key])}
                  onValueChange={(val) => setDraft((prev) => ({ ...prev, [item.key]: val }))}
                  trackColor={{ false: colors.border, true: colors.primary }}
                  thumbColor="#FFFFFF"
                />
              </View>
            ))}
            <View
              style={[
                styles.toggleRow,
                { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10 },
              ]}
            >
              <View style={{ flex: 1 }}>
                <Text style={[styles.itemTitle, { color: colors.text }]}>Dark appearance</Text>
                <Text style={[styles.metaText, { color: colors.textMuted }]}>
                  Switch app surface between light and dark theme
                </Text>
              </View>
              <Switch
                value={darkMode}
                onValueChange={toggleDarkMode}
                trackColor={{ false: colors.border, true: colors.primary }}
                thumbColor="#FFFFFF"
              />
            </View>
          </Card>

          {/* Modules & GST Profile */}
          <Card colors={colors} style={{ gap: 10 }}>
            <View style={styles.between}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>
                Modules &amp; GST profile
              </Text>
              <Text style={[styles.metaText, { color: colors.textMuted }]}>
                SAC {draft.gstProfile.defaultEduSac}
              </Text>
            </View>
            {MOBILE_MODULE_CATALOG.map((meta, idx) => {
              const ent = activeSchool?.moduleEntitlements?.[meta.id];
              const licensed = Boolean(ent?.licensed);
              const priceINR = Math.max(
                0,
                Math.round(Number(ent?.priceINR ?? meta.defaultPriceINR) || 0)
              );
              const suffix = formatAddonCycleSuffix(ent?.billingCycle || meta.defaultCycle);
              const toggleKey = `${meta.id}Enabled`;
              const enabled = licensed && draft.modules?.[toggleKey] !== false;
              return (
                <View
                  key={meta.id}
                  style={[
                    styles.toggleRow,
                    idx > 0 && { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10 },
                  ]}
                >
                  <View style={{ flex: 1, gap: 3 }}>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
                      <Text style={[styles.itemTitle, { color: colors.text }]}>{meta.name}</Text>
                      <Badge
                        label={
                          licensed
                            ? priceINR > 0
                              ? `Licensed · ${formatINR(priceINR)}${suffix}`
                              : 'Licensed · Included'
                            : `Add-On · ${formatINR(priceINR)}${suffix}`
                        }
                        tone={licensed ? 'success' : 'warning'}
                        colors={colors}
                      />
                    </View>
                    <Text style={[styles.metaText, { color: colors.textMuted }]}>
                      {licensed
                        ? meta.description
                        : `${meta.description} Contact SkoolDesk SaaS Admin to activate.`}
                    </Text>
                  </View>
                  <Switch
                    value={enabled}
                    disabled={!licensed}
                    onValueChange={(val) =>
                      setDraft((prev) => ({
                        ...prev,
                        modules: { ...prev.modules, [toggleKey]: val },
                      }))
                    }
                    trackColor={{ false: colors.border, true: colors.primary }}
                    thumbColor="#FFFFFF"
                  />
                </View>
              );
            })}
            <View style={{ gap: 4, paddingTop: 6, borderTopWidth: 1, borderTopColor: colors.border }}>
              <Text style={[styles.label, { color: colors.textMuted }]}>School GSTIN (optional)</Text>
              <TextInput
                value={draft.gstProfile.gstin}
                autoCapitalize="characters"
                maxLength={15}
                placeholder="01AABCS1234D1Z5"
                placeholderTextColor={colors.textMuted}
                onChangeText={(val) =>
                  setDraft((prev) => ({
                    ...prev,
                    gstProfile: { ...prev.gstProfile, gstin: val.toUpperCase() },
                  }))
                }
                style={[
                  styles.input,
                  { backgroundColor: colors.cardLow, borderColor: colors.border, color: colors.text },
                ]}
              />
            </View>
          </Card>

          {/* User Accounts Status */}
          <Card colors={colors} style={{ gap: 10 }}>
            <View style={styles.between}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>
                User accounts status
              </Text>
              <Pressable onPress={() => router.push('/(tabs)/students')}>
                <Text style={[styles.linkText, { color: colors.primary }]}>Manage directory</Text>
              </Pressable>
            </View>
            <Text style={[styles.metaText, { color: colors.textMuted }]}>
              {configuredUsers} of {schoolUsers.length} school accounts have passwords set.
            </Text>
            {schoolUsers.slice(0, 8).map((u, idx) => (
              <View
                key={u.id}
                style={[
                  styles.between,
                  idx > 0 && { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 8 },
                ]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[styles.itemTitle, { color: colors.text }]} numberOfLines={1}>
                    {u.name} · {String(u.role || '').replace('_', ' ')}
                  </Text>
                  <Text style={[styles.metaText, { color: colors.textMuted }]} numberOfLines={1}>
                    {u.email}
                  </Text>
                </View>
                <Badge
                  label={u.hasPassword ? 'Password Set' : 'Pending Setup'}
                  tone={u.hasPassword ? 'success' : 'warning'}
                  colors={colors}
                />
              </View>
            ))}
          </Card>

          <ActionButton
            label={busy ? 'Saving settings…' : 'Save settings'}
            icon="checkmark-circle-outline"
            disabled={busy}
            colors={colors}
            onPress={handleSave}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    gap: 10,
  },
  headerEyebrow: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  headerTitle: {
    fontSize: 19,
    fontWeight: '700',
  },
  heroEyebrow: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.7,
  },
  heroTitle: {
    color: '#FFFFFF',
    fontSize: 19,
    fontWeight: '700',
  },
  heroMeta: {
    borderTopWidth: 1,
    paddingTop: 10,
    gap: 3,
  },
  heroMetaLine: {
    color: '#FFFFFF',
    fontSize: 12.5,
  },
  swatch: {
    width: 14,
    height: 14,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.55)',
  },
  between: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  sectionTitle: {
    fontSize: 15.5,
    fontWeight: '700',
  },
  itemTitle: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  metaText: {
    fontSize: 12,
    lineHeight: 17,
  },
  label: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  input: {
    minHeight: 44,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  linkText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
});

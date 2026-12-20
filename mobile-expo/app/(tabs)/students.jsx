import React, { useMemo, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Redirect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useMobileCampus } from '../../src/context/MobileCampusContext';
import { Badge, Card, EmptyState, HeroCard } from '../../src/components/UI';
import { getInitials } from '../../src/lib/format';
import { shareCsvFile } from '../../src/lib/exports';

function statusTone(status) {
  const s = String(status || '').toLowerCase();
  if (s === 'paid' || s === 'present' || s === 'active') return 'success';
  if (s === 'overdue' || s === 'absent' || s === 'disabled') return 'error';
  if (s === 'late' || s === 'due' || s === 'excused') return 'warning';
  return 'neutral';
}

export default function StudentsDirectoryScreen() {
  const {
    role,
    colors,
    refreshing,
    showToast,
    refreshWorkspace,
    students,
    schoolUsers,
    staffDirectory,
  } = useMobileCampus();

  const canView =
    role === 'admin' || role === 'school_admin' || role === 'faculty' || role === 'finance';
  const canViewStaff = role === 'admin' || role === 'school_admin';
  const isFinance = role === 'finance';

  const [mode, setMode] = useState('students');
  const [query, setQuery] = useState('');

  const staffList = role === 'school_admin' ? schoolUsers : staffDirectory;

  const filteredStudents = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) =>
        String(s.name || '').toLowerCase().includes(q) ||
        String(s.id || '').toLowerCase().includes(q) ||
        String(s.grade || '').toLowerCase().includes(q) ||
        String(s.guardianSummary || '').toLowerCase().includes(q)
    );
  }, [query, students]);

  const filteredStaff = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return staffList;
    return staffList.filter(
      (u) =>
        String(u.name || '').toLowerCase().includes(q) ||
        String(u.email || '').toLowerCase().includes(q) ||
        String(u.role || '').toLowerCase().includes(q)
    );
  }, [query, staffList]);

  const handleExportCsv = async () => {
    try {
      const headers = isFinance
        ? ['Student ID', 'Name', 'Class', 'Fee Status', 'Guardian']
        : ['Student ID', 'Name', 'Class', 'Status Today', 'Attendance', 'Fee Status', 'Guardian'];
      const rows = filteredStudents.map((s) =>
        isFinance
          ? [s.id, s.name, s.grade, s.feeStatus || '', s.guardianSummary || '']
          : [
              s.id,
              s.name,
              s.grade,
              s.statusToday || '',
              s.termAttendance || '',
              s.feeStatus || '',
              s.guardianSummary || '',
            ]
      );
      await shareCsvFile('campuscare-students.csv', headers, rows);
    } catch (err) {
      showToast(err?.message || 'Unable to export directory CSV.');
    }
  };

  if (!canView) {
    return <Redirect href="/(tabs)" />;
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top']}>
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.headerTitle, { color: colors.text }]}>
            {mode === 'staff' ? 'School Accounts' : 'Students Directory'}
          </Text>
          <Text style={[styles.headerSub, { color: colors.textMuted }]}>
            {isFinance
              ? 'Billing-safe student lookup only'
              : role === 'faculty'
                ? 'Assigned sections & advisees only'
                : 'Tenant-scoped directory & contacts'}
          </Text>
        </View>
        {mode === 'students' ? (
          <Pressable
            onPress={handleExportCsv}
            style={[styles.iconBtn, { backgroundColor: colors.card, borderColor: colors.border }]}
            accessibilityLabel="Export directory CSV"
          >
            <Ionicons name="share-outline" size={20} color={colors.text} />
          </Pressable>
        ) : null}
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 32 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refreshWorkspace}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
      >
        <HeroCard colors={colors}>
          <Text style={[styles.heroEyebrow, { color: colors.onPrimaryContainer }]}>
            {mode === 'staff' ? 'STAFF & USER ACCOUNTS' : 'SCOPED ROSTER'}
          </Text>
          <Text style={styles.heroTitle}>
            {mode === 'staff'
              ? `${staffList.length} Account(s)`
              : `${students.length} Scholar(s)`}
          </Text>
          {canViewStaff ? (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pressable
                onPress={() => setMode('students')}
                style={[
                  styles.modeChip,
                  {
                    backgroundColor: mode === 'students' ? '#FFFFFF' : colors.primaryContainer,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.modeChipText,
                    { color: mode === 'students' ? colors.primary : '#FFFFFF' },
                  ]}
                >
                  Students ({students.length})
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setMode('staff')}
                style={[
                  styles.modeChip,
                  {
                    backgroundColor: mode === 'staff' ? '#FFFFFF' : colors.primaryContainer,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.modeChipText,
                    { color: mode === 'staff' ? colors.primary : '#FFFFFF' },
                  ]}
                >
                  {role === 'school_admin' ? 'Users' : 'Staff'} ({staffList.length})
                </Text>
              </Pressable>
            </View>
          ) : null}
        </HeroCard>

        <View
          style={[
            styles.searchBox,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <Ionicons name="search-outline" size={18} color={colors.textMuted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={
              mode === 'staff' ? 'Search name, email or role…' : 'Search scholar, ID or class…'
            }
            placeholderTextColor={colors.textMuted}
            style={[styles.searchInput, { color: colors.text }]}
          />
          {query ? (
            <Pressable onPress={() => setQuery('')}>
              <Ionicons name="close-circle" size={18} color={colors.textMuted} />
            </Pressable>
          ) : null}
        </View>

        {mode === 'students' ? (
          filteredStudents.length === 0 ? (
            <Card colors={colors}>
              <EmptyState
                icon="people-outline"
                title="No matching scholars"
                subtitle="Try a different search term or pull down to refresh."
                colors={colors}
              />
            </Card>
          ) : (
            filteredStudents.map((s) => (
              <Card key={s.id} colors={colors}>
                <View style={styles.row}>
                  <View style={[styles.avatar, { backgroundColor: colors.cardLow }]}>
                    <Text style={[styles.avatarText, { color: colors.primary }]}>
                      {s.initials || getInitials(s.name)}
                    </Text>
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={[styles.itemTitle, { color: colors.text }]}>{s.name}</Text>
                    <Text style={[styles.metaText, { color: colors.textMuted }]}>
                      {s.id} · Class {s.grade}
                    </Text>
                  </View>
                  <Badge
                    label={isFinance ? s.feeStatus || 'Due' : s.statusToday || 'Present'}
                    tone={statusTone(isFinance ? s.feeStatus : s.statusToday)}
                    colors={colors}
                  />
                </View>

                <View style={[styles.divider, { backgroundColor: colors.border }]} />

                {isFinance ? (
                  <View style={styles.between}>
                    <Text style={[styles.metaText, { color: colors.textMuted, flex: 1 }]} numberOfLines={1}>
                      {s.guardianSummary || 'Billing record only'}
                    </Text>
                    <Badge label="Billing view" colors={colors} />
                  </View>
                ) : (
                  <View style={{ gap: 4 }}>
                    <View style={styles.between}>
                      <Text style={[styles.metaText, { color: colors.textMuted }]}>
                        Attendance: {s.termAttendance || '—'} · {s.gpa || '—'}
                      </Text>
                      <Badge
                        label={`Fee: ${s.feeStatus || '—'}`}
                        tone={statusTone(s.feeStatus)}
                        colors={colors}
                      />
                    </View>
                    <Text style={[styles.metaText, { color: colors.textMuted }]} numberOfLines={1}>
                      Bus: {s.busRoute || 'Self'} · {s.guardianSummary || ''}
                    </Text>
                  </View>
                )}
              </Card>
            ))
          )
        ) : filteredStaff.length === 0 ? (
          <Card colors={colors}>
            <EmptyState
              icon="person-outline"
              title="No matching accounts"
              colors={colors}
            />
          </Card>
        ) : (
          filteredStaff.map((u) => (
            <Card key={u.id} colors={colors}>
              <View style={styles.row}>
                <View style={[styles.avatar, { backgroundColor: colors.cardLow }]}>
                  <Text style={[styles.avatarText, { color: colors.primary }]}>
                    {getInitials(u.name)}
                  </Text>
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[styles.itemTitle, { color: colors.text }]}>{u.name}</Text>
                  <Text style={[styles.metaText, { color: colors.textMuted }]} numberOfLines={1}>
                    {u.email}
                  </Text>
                </View>
                <Badge
                  label={String(u.role || '').replace('_', ' ').toUpperCase()}
                  tone={u.status === 'Disabled' ? 'error' : 'success'}
                  colors={colors}
                />
              </View>
              {Array.isArray(u.assignedSections) && u.assignedSections.length > 0 ? (
                <Text style={[styles.metaText, { color: colors.textMuted }]}>
                  Sections: {u.assignedSections.map((s) => s.toUpperCase()).join(', ')}
                </Text>
              ) : null}
            </Card>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    gap: 10,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '700',
  },
  headerSub: {
    fontSize: 12.5,
  },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroEyebrow: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  heroTitle: {
    color: '#FFFFFF',
    fontSize: 24,
    fontWeight: '700',
  },
  modeChip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
  },
  modeChipText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderRadius: 14,
    minHeight: 46,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 10,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  between: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 13,
    fontWeight: '700',
  },
  itemTitle: {
    fontSize: 14.5,
    fontWeight: '700',
  },
  metaText: {
    fontSize: 12.5,
  },
  divider: {
    height: 1,
    opacity: 0.7,
  },
});

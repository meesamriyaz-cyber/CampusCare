import React, { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useMobileCampus } from '../../src/context/MobileCampusContext';
import {
  ActionButton,
  Badge,
  Card,
  ConfirmModal,
  EmptyState,
  HeroCard,
} from '../../src/components/UI';
import { getInitials } from '../../src/lib/format';
import { shareCsvFile } from '../../src/lib/exports';

const VIEWER_LEAVE_CATEGORIES = ['Sick Leave', 'Early Pickup', 'Family Leave'];
const STAFF_LEAVE_CATEGORIES = ['Duty Leave', 'Sick Leave', 'Family Leave'];

function leaveTone(status) {
  const s = String(status || '').toLowerCase();
  if (s === 'approved') return 'success';
  if (s === 'declined') return 'error';
  return 'warning';
}

export default function RollOrLeaveScreen() {
  const {
    role,
    currentUser,
    colors,
    refreshing,
    busy,
    showToast,
    refreshWorkspace,
    todayIso,
    students,
    rollStudents,
    rollSubmissions,
    leaveRequests,
    setRollStatus,
    markAllPresent,
    submitRoll,
    createLeaveRequest,
    withdrawLeaveRequest,
  } = useMobileCampus();

  const isStaffRollRole = role === 'admin' || role === 'faculty';

  const allowedSections = useMemo(() => {
    if (role === 'faculty') {
      return Array.isArray(currentUser?.assignedSections)
        ? currentUser.assignedSections.filter((sec) => sec === '10b' || sec === '11a')
        : [];
    }
    return ['10b', '11a'];
  }, [currentUser?.assignedSections, role]);

  const isFaculty = role === 'faculty';
  const [selectedSection, setSelectedSection] = useState(
    allowedSections.length > 1 ? 'all' : allowedSections[0] || ''
  );
  const activeSection =
    allowedSections.length === 0
      ? ''
      : selectedSection === 'all' && allowedSections.length > 1
        ? 'all'
        : allowedSections.includes(selectedSection)
          ? selectedSection
          : allowedSections[0];
  const isSpecificSection = activeSection === '10b' || activeSection === '11a';

  const sectionStudents = useMemo(() => {
    if (!activeSection) return [];
    return rollStudents.filter((r) => {
      if (isFaculty && (!r.section || !allowedSections.includes(r.section))) return false;
      if (isSpecificSection && r.section !== activeSection) return false;
      return true;
    });
  }, [activeSection, allowedSections, isFaculty, isSpecificSection, rollStudents]);

  const counts = useMemo(
    () =>
      sectionStudents.reduce(
        (acc, r) => {
          const st = String(r.status || 'present').toLowerCase();
          if (st === 'late') acc.late += 1;
          else if (st === 'absent') acc.absent += 1;
          else acc.present += 1;
          return acc;
        },
        { present: 0, late: 0, absent: 0 }
      ),
    [sectionStudents]
  );

  const sectionMeta = useMemo(() => {
    if (isSpecificSection) {
      return rollSubmissions?.[activeSection] || {};
    }
    const submittedAll =
      allowedSections.length > 0 &&
      allowedSections.every((sec) => Boolean(rollSubmissions?.[sec]?.submitted));
    const submittedAt =
      allowedSections.map((sec) => rollSubmissions?.[sec]?.submittedAt).find(Boolean) || '';
    return { submitted: submittedAll, submittedAt };
  }, [activeSection, allowedSections, isSpecificSection, rollSubmissions]);

  const allScopedCount = useMemo(
    () =>
      rollStudents.filter((r) => !isFaculty || (r.section && allowedSections.includes(r.section)))
        .length,
    [allowedSections, isFaculty, rollStudents]
  );

  // Leave request form state (for non-roll roles)
  const leaveCategories =
    role === 'parent' || role === 'student' ? VIEWER_LEAVE_CATEGORIES : STAFF_LEAVE_CATEGORIES;
  const [selectedChildId, setSelectedChildId] = useState(students[0]?.id || '');
  const [category, setCategory] = useState(
    role === 'parent' || role === 'student' ? 'Early Pickup' : 'Duty Leave'
  );
  const [dateRange, setDateRange] = useState('');
  const [reason, setReason] = useState('');
  const [withdrawTarget, setWithdrawTarget] = useState(null);

  const handleExportCsv = async () => {
    try {
      const headers = ['Student ID', 'Name', 'Section', 'Status', 'Gate Detail', 'Date'];
      const rows = sectionStudents.map((r) => [
        r.id,
        r.name,
        r.section || (isSpecificSection ? activeSection : 'Unassigned'),
        r.status,
        r.gateDetail || '',
        todayIso,
      ]);
      await shareCsvFile(`attendance-roll-${activeSection || 'all'}-${todayIso}.csv`, headers, rows);
    } catch (err) {
      showToast(err?.message || 'Unable to share CSV.');
    }
  };

  const handleSubmitLeave = async () => {
    if (!dateRange.trim() || reason.trim().length < 4) {
      showToast('Enter a date/time window and a short reason (4+ characters).');
      return;
    }
    const payload = {
      category,
      dateRange: dateRange.trim(),
      reason: reason.trim(),
    };
    if (role === 'parent') {
      payload.studentId = selectedChildId || students[0]?.id || '';
    }
    try {
      await createLeaveRequest(payload);
      setDateRange('');
      setReason('');
    } catch {
      // toast already handled in context
    }
  };

  if (isStaffRollRole) {
    if (allowedSections.length === 0) {
      return (
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top']}>
          <View style={[styles.header, { borderBottomColor: colors.border }]}>
            <View>
              <Text style={[styles.headerTitle, { color: colors.text }]}>Morning Roll</Text>
              <Text style={[styles.headerSub, { color: colors.textMuted }]}>
                {todayIso} · Homeroom attendance
              </Text>
            </View>
          </View>
          <View style={{ padding: 16 }}>
            <Card colors={colors}>
              <EmptyState
                icon="people-outline"
                title="No class sections assigned"
                subtitle="Ask School Admin to assign your homeroom section."
                colors={colors}
              />
            </Card>
          </View>
        </SafeAreaView>
      );
    }

    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top']}>
        <View style={[styles.header, { borderBottomColor: colors.border }]}>
          <View>
            <Text style={[styles.headerTitle, { color: colors.text }]}>Morning Roll</Text>
            <Text style={[styles.headerSub, { color: colors.textMuted }]}>
              {todayIso} · Homeroom attendance
            </Text>
          </View>
          <Pressable
            onPress={handleExportCsv}
            style={[styles.iconBtn, { backgroundColor: colors.card, borderColor: colors.border }]}
            accessibilityLabel="Export attendance CSV"
          >
            <Ionicons name="share-outline" size={20} color={colors.text} />
          </Pressable>
        </View>

        <ScrollView
          contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 110 }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={refreshWorkspace}
              tintColor={colors.primary}
              colors={[colors.primary]}
            />
          }
        >
          {allowedSections.length > 1 ? (
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              <Pressable
                onPress={() => setSelectedSection('all')}
                style={[
                  styles.chip,
                  {
                    backgroundColor: activeSection === 'all' ? colors.primary : colors.card,
                    borderColor: activeSection === 'all' ? colors.primary : colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    { color: activeSection === 'all' ? '#FFFFFF' : colors.text },
                  ]}
                >
                  {isFaculty ? 'All assigned' : 'All classes'} ({allScopedCount})
                </Text>
              </Pressable>
              {allowedSections.map((sec) => {
                const active = sec === activeSection;
                const secCount = rollStudents.filter((r) => r.section === sec).length;
                const secSubmitted = Boolean(rollSubmissions?.[sec]?.submitted);
                return (
                  <Pressable
                    key={sec}
                    onPress={() => setSelectedSection(sec)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? colors.primary : colors.card,
                        borderColor: active ? colors.primary : colors.border,
                      },
                    ]}
                  >
                    <Text style={[styles.chipText, { color: active ? '#FFFFFF' : colors.text }]}>
                      Section {sec.toUpperCase()} ({secCount}){secSubmitted ? ' · ✓' : ''}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}

          <HeroCard colors={colors}>
            <View style={styles.between}>
              <Text style={[styles.heroEyebrow, { color: colors.onPrimaryContainer }]}>
                LIVE ROLL · {isSpecificSection ? activeSection.toUpperCase() : 'ALL CLASSES'}
              </Text>
              <Badge
                label={
                  sectionMeta.submitted
                    ? `Submitted ${sectionMeta.submittedAt || ''}`.trim()
                    : 'Not submitted'
                }
                tone={sectionMeta.submitted ? 'success' : 'warning'}
                colors={colors}
              />
            </View>
            <View style={styles.kpiRow}>
              <View style={[styles.kpiBox, { backgroundColor: colors.primaryContainer }]}>
                <Text style={styles.kpiVal}>{counts.present}</Text>
                <Text style={[styles.kpiLbl, { color: colors.onPrimaryContainer }]}>Present</Text>
              </View>
              <View style={[styles.kpiBox, { backgroundColor: colors.primaryContainer }]}>
                <Text style={styles.kpiVal}>{counts.late}</Text>
                <Text style={[styles.kpiLbl, { color: colors.onPrimaryContainer }]}>Late</Text>
              </View>
              <View style={[styles.kpiBox, { backgroundColor: colors.primaryContainer }]}>
                <Text style={styles.kpiVal}>{counts.absent}</Text>
                <Text style={[styles.kpiLbl, { color: colors.onPrimaryContainer }]}>Absent</Text>
              </View>
            </View>
          </HeroCard>

          {sectionStudents.length === 0 ? (
            <Card colors={colors}>
              <EmptyState
                icon="people-outline"
                title="No scholars in this section"
                subtitle="Pull down to refresh the roster."
                colors={colors}
              />
            </Card>
          ) : (
            sectionStudents.map((scholar) => {
              const currentStatus = String(scholar.status || 'present').toLowerCase();
              const choices = [
                { key: 'present', short: 'P', activeBg: colors.success, label: 'Present' },
                { key: 'late', short: 'L', activeBg: colors.warning, label: 'Late' },
                { key: 'absent', short: 'A', activeBg: colors.error, label: 'Absent' },
              ];
              return (
                <Card key={scholar.id} colors={colors} style={{ padding: 14 }}>
                  <View style={styles.rollRow}>
                    <View style={[styles.avatar, { backgroundColor: colors.cardLow }]}>
                      <Text style={[styles.avatarText, { color: colors.primary }]}>
                        {scholar.initials || getInitials(scholar.name)}
                      </Text>
                    </View>
                    <View style={{ flex: 1, gap: 2 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <Text style={[styles.studentName, { color: colors.text }]} numberOfLines={1}>
                          {scholar.name}
                        </Text>
                        {!isSpecificSection ? (
                          <Text style={[styles.studentMeta, { color: colors.primary, fontWeight: '600' }]}>
                            {scholar.section ? scholar.section.toUpperCase() : 'Unassigned'}
                          </Text>
                        ) : null}
                      </View>
                      <Text style={[styles.studentMeta, { color: colors.textMuted }]} numberOfLines={1}>
                        {scholar.code || scholar.gateDetail || 'Assigned homeroom'}
                      </Text>
                    </View>
                    <View style={styles.segmented}>
                      {choices.map((opt) => {
                        const selected = currentStatus === opt.key;
                        return (
                          <Pressable
                            key={opt.key}
                            disabled={busy}
                            onPress={() =>
                              setRollStatus(
                                scholar.id,
                                opt.key,
                                todayIso,
                                scholar.section || (isSpecificSection ? activeSection : undefined)
                              )
                            }
                            accessibilityLabel={`Mark ${scholar.name} ${opt.label}`}
                            style={[
                              styles.segBtn,
                              {
                                backgroundColor: selected ? opt.activeBg : colors.cardLow,
                                borderColor: selected ? opt.activeBg : colors.border,
                              },
                            ]}
                          >
                            <Text
                              style={[
                                styles.segText,
                                { color: selected ? '#FFFFFF' : colors.text },
                              ]}
                            >
                              {opt.short}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                </Card>
              );
            })
          )}
        </ScrollView>

        <View
          style={[
            styles.stickyBar,
            { backgroundColor: colors.card, borderTopColor: colors.border },
          ]}
        >
          <ActionButton
            label="Mark present"
            icon="checkmark-done-outline"
            variant="outline"
            disabled={busy || sectionStudents.length === 0}
            colors={colors}
            style={{ flex: 1 }}
            onPress={() => markAllPresent(isSpecificSection ? activeSection : undefined, todayIso)}
          />
          <ActionButton
            label="Submit roll"
            icon="send-outline"
            disabled={busy || sectionStudents.length === 0}
            colors={colors}
            style={{ flex: 1 }}
            onPress={() => submitRoll(isSpecificSection ? activeSection : undefined, todayIso)}
          />
        </View>
      </SafeAreaView>
    );
  }

  // Non-roll roles: Leave & Early Pickup Request screen
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top']}>
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <View>
          <Text style={[styles.headerTitle, { color: colors.text }]}>Leave &amp; Pickup</Text>
          <Text style={[styles.headerSub, { color: colors.textMuted }]}>
            Submit and track requests
          </Text>
        </View>
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 32 }}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={refreshWorkspace}
              tintColor={colors.primary}
              colors={[colors.primary]}
            />
          }
        >
          <Card colors={colors}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>New request</Text>

            {role === 'parent' && students.length > 1 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 8 }}
              >
                {students.map((child) => {
                  const active = (selectedChildId || students[0]?.id) === child.id;
                  return (
                    <Pressable
                      key={child.id}
                      onPress={() => setSelectedChildId(child.id)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? colors.primary : colors.cardLow,
                          borderColor: active ? colors.primary : colors.border,
                        },
                      ]}
                    >
                      <Text style={[styles.chipText, { color: active ? '#FFFFFF' : colors.text }]}>
                        {child.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            ) : null}

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8 }}
            >
              {leaveCategories.map((cat) => {
                const active = category === cat;
                return (
                  <Pressable
                    key={cat}
                    onPress={() => setCategory(cat)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? colors.primary : colors.cardLow,
                        borderColor: active ? colors.primary : colors.border,
                      },
                    ]}
                  >
                    <Text style={[styles.chipText, { color: active ? '#FFFFFF' : colors.text }]}>
                      {cat}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <TextInput
              value={dateRange}
              onChangeText={setDateRange}
              placeholder="Date / time window (e.g. Dec 22 · 1:30 PM)"
              placeholderTextColor={colors.textMuted}
              style={[
                styles.input,
                { backgroundColor: colors.cardLow, borderColor: colors.border, color: colors.text },
              ]}
            />
            <TextInput
              value={reason}
              onChangeText={setReason}
              placeholder="Short reason for request"
              placeholderTextColor={colors.textMuted}
              multiline
              style={[
                styles.input,
                styles.textArea,
                { backgroundColor: colors.cardLow, borderColor: colors.border, color: colors.text },
              ]}
            />
            <ActionButton
              label={busy ? 'Submitting…' : 'Submit request'}
              icon="paper-plane-outline"
              disabled={busy}
              colors={colors}
              onPress={handleSubmitLeave}
            />
          </Card>

          <Text style={[styles.sectionTitle, { color: colors.text, marginTop: 4 }]}>
            Your requests ({leaveRequests.length})
          </Text>
          {leaveRequests.length === 0 ? (
            <Card colors={colors}>
              <EmptyState
                icon="document-text-outline"
                title="No leave requests yet"
                subtitle="Submitted requests and approval notes appear here."
                colors={colors}
              />
            </Card>
          ) : (
            leaveRequests.map((lv) => {
              const isPending = String(lv.status || '').toLowerCase() === 'pending';
              const canWithdraw = isPending && (lv.applicantId === currentUser?.id || role === 'parent' || role === 'student');
              return (
                <Card key={lv.id} colors={colors}>
                  <View style={styles.between}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={[styles.studentName, { color: colors.text }]}>
                        {lv.applicantName} · {lv.category}
                      </Text>
                      <Text style={[styles.studentMeta, { color: colors.textMuted }]}>
                        {lv.dateRange}
                      </Text>
                    </View>
                    <Badge label={lv.status || 'Pending'} tone={leaveTone(lv.status)} colors={colors} />
                  </View>
                  <Text style={[styles.reasonText, { color: colors.textMuted }]}>{lv.reason}</Text>
                  {lv.decisionNote ? (
                    <Text style={[styles.studentMeta, { color: colors.primary, fontWeight: '600' }]}>
                      Note: {lv.decisionNote}
                    </Text>
                  ) : null}
                  {canWithdraw ? (
                    <ActionButton
                      label="Withdraw request"
                      icon="trash-outline"
                      variant="outline"
                      disabled={busy}
                      colors={colors}
                      onPress={() => setWithdrawTarget(lv)}
                      style={{ minHeight: 40, alignSelf: 'flex-start' }}
                    />
                  ) : null}
                </Card>
              );
            })
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      <ConfirmModal
        visible={Boolean(withdrawTarget)}
        title="Withdraw leave request?"
        message={`Remove the ${withdrawTarget?.category || ''} request for ${withdrawTarget?.dateRange || ''}?`}
        confirmLabel="Withdraw"
        colors={colors}
        onCancel={() => setWithdrawTarget(null)}
        onConfirm={async () => {
          const target = withdrawTarget;
          setWithdrawTarget(null);
          if (target?.id) {
            await withdrawLeaveRequest(target.id).catch(() => {});
          }
        }}
      />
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
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 999,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '600',
  },
  between: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  heroEyebrow: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  kpiRow: {
    flexDirection: 'row',
    gap: 8,
  },
  kpiBox: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
    gap: 2,
  },
  kpiVal: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '700',
  },
  kpiLbl: {
    fontSize: 11,
    fontWeight: '600',
  },
  rollRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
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
  studentName: {
    fontSize: 14.5,
    fontWeight: '700',
  },
  studentMeta: {
    fontSize: 12,
  },
  segmented: {
    flexDirection: 'row',
    gap: 6,
  },
  segBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segText: {
    fontSize: 14,
    fontWeight: '700',
  },
  stickyBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
  },
  textArea: {
    minHeight: 84,
    textAlignVertical: 'top',
  },
  reasonText: {
    fontSize: 13,
    lineHeight: 19,
  },
});

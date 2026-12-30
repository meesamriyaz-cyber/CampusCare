import React, { useMemo, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useMobileCampus } from '../../src/context/MobileCampusContext';
import {
  ActionButton,
  AttendanceRing,
  Badge,
  Card,
  EmptyState,
  HeroCard,
} from '../../src/components/UI';
import { SchoolLogo } from '../../src/components/SchoolLogo';
import {
  computeFeeSummary,
  formatINR,
  getCurrentTimetableDay,
  getInitials,
  invoiceStatusTone,
  parseAttendancePercent,
  studentSectionOf,
} from '../../src/lib/format';
import { shareCsvFile } from '../../src/lib/exports';
import {
  computeBillingBreakdown,
  getBillingCycleLabel,
  getPlanDisplayName,
} from '../../src/lib/billing';

function statusTone(status) {
  const s = String(status || '').toLowerCase();
  if (
    s === 'paid' ||
    s === 'present' ||
    s === 'approved' ||
    s === 'verified' ||
    s === 'on schedule' ||
    s === 'active'
  ) {
    return 'success';
  }
  if (s === 'overdue' || s === 'absent' || s === 'declined' || s === 'cancelled' || s === 'suspended') {
    return 'error';
  }
  if (
    s === 'late' ||
    s === 'pending' ||
    s === 'pending verification' ||
    s === 'sub' ||
    s === 'cover' ||
    s === 'trial'
  ) {
    return 'warning';
  }
  return 'neutral';
}

export default function DashboardScreen() {
  const {
    role,
    currentUser,
    activeSchool,
    colors,
    darkMode,
    toggleDarkMode,
    refreshing,
    busy,
    showToast,
    refreshWorkspace,
    refreshConversations,
    todayIso,
    students,
    schoolUsers,
    triageItems,
    careItems,
    rollStudents,
    rollSubmissions,
    invoices,
    leaveRequests,
    notices,
    timetable,
    notifications,
    unreadMessagesCount,
    transportEnabled,
    markAllPresent,
    decideLeaveRequest,
    payLabFee,
    signExcursionSlip,
  } = useMobileCampus();

  const isParentOrStudent = role === 'parent' || role === 'student';
  const isFinance = role === 'finance';
  const isSchoolAdmin = role === 'school_admin';
  const isPrincipal = role === 'admin';
  const isFaculty = role === 'faculty';
  const canRoll = isPrincipal || isFaculty;

  const allowedSections = useMemo(() => {
    if (isFaculty) {
      return Array.isArray(currentUser?.assignedSections)
        ? currentUser.assignedSections.filter((sec) => sec === '10b' || sec === '11a')
        : [];
    }
    return ['10b', '11a'];
  }, [currentUser?.assignedSections, isFaculty]);

  const [selectedChildId, setSelectedChildId] = useState('');
  const [selectedSection, setSelectedSection] = useState(allowedSections[0] || '');

  const activeSection = allowedSections.includes(selectedSection)
    ? selectedSection
    : allowedSections[0] || '';

  const activeChild = useMemo(() => {
    if (!students.length) return null;
    return students.find((s) => s.id === selectedChildId) || students[0];
  }, [selectedChildId, students]);

  const sectionRollStudents = useMemo(() => {
    if (!activeSection) return [];
    return rollStudents.filter((r) => r.section === activeSection);
  }, [activeSection, rollStudents]);

  const rollCounts = useMemo(() => {
    return sectionRollStudents.reduce(
      (acc, r) => {
        const s = String(r.status || 'present').toLowerCase();
        if (s === 'late') acc.late += 1;
        else if (s === 'absent') acc.absent += 1;
        else acc.present += 1;
        return acc;
      },
      { present: 0, late: 0, absent: 0 }
    );
  }, [sectionRollStudents]);

  const rollMeta = activeSection ? rollSubmissions?.[activeSection] || {} : {};
  const todayDay = getCurrentTimetableDay();
  const todaySlots = Array.isArray(timetable?.[todayDay]) ? timetable[todayDay] : [];

  const feeSummary = useMemo(
    () => computeFeeSummary(activeSchool, invoices),
    [activeSchool, invoices]
  );

  const childInvoices = useMemo(() => {
    if (!activeChild) return [];
    return invoices.filter((inv) => inv.studentId === activeChild.id);
  }, [activeChild, invoices]);

  const childDueTotal = useMemo(
    () =>
      childInvoices.reduce(
        (sum, inv) =>
          String(inv.status || '').toLowerCase() === 'paid'
            ? sum
            : sum + (Number(inv.amount) || 0),
        0
      ),
    [childInvoices]
  );

  const canDecideLeave = (lv) => {
    if (!lv || String(lv.status || '').toLowerCase() !== 'pending') return false;
    if (lv.applicantId && lv.applicantId === currentUser?.id) return false;
    if (isPrincipal || isSchoolAdmin) return true;
    if (isFaculty) {
      return lv.type === 'student' && Boolean(lv.section && allowedSections.includes(lv.section));
    }
    return false;
  };

  const actionablePendingLeaves = useMemo(
    () => leaveRequests.filter((lv) => canDecideLeave(lv)),
    [allowedSections, currentUser?.id, isFaculty, isPrincipal, isSchoolAdmin, leaveRequests]
  );

  const openTriageCount = useMemo(
    () => triageItems.filter((t) => !t.nudged).length,
    [triageItems]
  );

  const openCareCount = useMemo(
    () => careItems.filter((c) => String(c.status || '').toLowerCase() === 'open').length,
    [careItems]
  );

  const handleRefresh = async () => {
    await Promise.all([refreshWorkspace(), refreshConversations()]);
  };

  const handleExportRollCsv = async () => {
    if (!activeSection) return;
    try {
      const headers = ['Student ID', 'Name', 'Section', 'Status', 'Gate Detail', 'Date'];
      const rows = sectionRollStudents.map((r) => [
        r.id,
        r.name,
        r.section || activeSection,
        r.status,
        r.gateDetail || '',
        todayIso,
      ]);
      await shareCsvFile(`roll-${activeSection}-${todayIso}.csv`, headers, rows);
    } catch (err) {
      showToast(err?.message || 'Unable to export roll CSV.');
    }
  };

  const renderTimetablePreview = () => (
    <Card colors={colors}>
      <View style={styles.sectionHeaderRow}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>Today · {todayDay}</Text>
        <Pressable onPress={() => router.push('/(tabs)/schedule')}>
          <Text style={[styles.linkText, { color: colors.primary }]}>Full schedule</Text>
        </Pressable>
      </View>
      {todaySlots.length === 0 ? (
        <EmptyState
          icon="calendar-outline"
          title="No periods scheduled"
          subtitle="Check the Schedule tab for the weekly timetable."
          colors={colors}
        />
      ) : (
        todaySlots.slice(0, 3).map((slot, idx) => {
          const primaryClass = Array.isArray(slot.classes) ? slot.classes[0] : null;
          if (!primaryClass) return null;
          const isCancelled = primaryClass.badge === 'Cancelled';
          return (
            <View
              key={`${slot.period}-${idx}`}
              style={[
                styles.slotRow,
                idx > 0 && { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10 },
              ]}
            >
              <View style={{ width: 78 }}>
                <Text style={[styles.slotPeriod, { color: colors.primary }]}>{slot.period}</Text>
                <Text style={[styles.slotTime, { color: colors.textMuted }]}>{slot.time}</Text>
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text
                  style={[
                    styles.slotTitle,
                    { color: colors.text },
                    isCancelled && { textDecorationLine: 'line-through', opacity: 0.6 },
                  ]}
                  numberOfLines={1}
                >
                  {primaryClass.title}
                </Text>
                <Text style={[styles.slotDetail, { color: colors.textMuted }]} numberOfLines={1}>
                  {primaryClass.detail}
                </Text>
              </View>
              {primaryClass.badge ? (
                <Badge
                  label={primaryClass.badge}
                  tone={statusTone(primaryClass.badge)}
                  colors={colors}
                />
              ) : null}
            </View>
          );
        })
      )}
    </Card>
  );

  const renderPendingLeavesCard = () => (
    <Card colors={colors}>
      <View style={styles.sectionHeaderRow}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>
          Pending approvals ({actionablePendingLeaves.length})
        </Text>
        <Pressable onPress={() => router.push('/(tabs)/more?tab=leave')}>
          <Text style={[styles.linkText, { color: colors.primary }]}>View all</Text>
        </Pressable>
      </View>
      {actionablePendingLeaves.length === 0 ? (
        <EmptyState
          icon="checkmark-circle-outline"
          title="No pending approvals for you"
          colors={colors}
        />
      ) : (
        actionablePendingLeaves.slice(0, 3).map((lv, idx) => (
          <View
            key={lv.id}
            style={[
              { gap: 8 },
              idx > 0 && { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10 },
            ]}
          >
            <View style={styles.sectionHeaderRow}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.itemTitle, { color: colors.text }]}>
                  {lv.applicantName} · {lv.category}
                </Text>
                <Text style={[styles.metaText, { color: colors.textMuted }]}>{lv.dateRange}</Text>
              </View>
              <Badge label={lv.type === 'staff' ? 'Staff' : 'Student'} colors={colors} />
            </View>
            <Text style={[styles.metaText, { color: colors.textMuted }]} numberOfLines={2}>
              {lv.reason}
            </Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <ActionButton
                label="Approve"
                icon="checkmark-outline"
                disabled={busy}
                colors={colors}
                style={{ flex: 1, minHeight: 40 }}
                onPress={() => decideLeaveRequest(lv.id, 'Approved', 'Approved via mobile')}
              />
              <ActionButton
                label="Decline"
                variant="outline"
                disabled={busy}
                colors={colors}
                style={{ flex: 1, minHeight: 40 }}
                onPress={() => decideLeaveRequest(lv.id, 'Declined', 'Please contact office')}
              />
            </View>
          </View>
        ))
      )}
    </Card>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top']}>
      {/* Top App Bar */}
      <View style={[styles.topBar, { borderBottomColor: colors.border }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
          <SchoolLogo
            logoUrl={activeSchool?.branding?.logoUrl}
            primaryColor={activeSchool?.branding?.primaryColor || colors.primary}
            logoShape={activeSchool?.branding?.logoShape}
            logoFit={activeSchool?.branding?.logoFit}
            size={38}
            borderColor={colors.border}
          />
          <View style={{ flex: 1 }}>
            <Text style={[styles.schoolName, { color: colors.text }]} numberOfLines={1}>
              {activeSchool?.shortName || activeSchool?.name || 'SkoolDesk'}
            </Text>
            <Text style={[styles.schoolSub, { color: colors.textMuted }]} numberOfLines={1}>
              {activeSchool?.board || 'CBSE'} · {currentUser?.name || 'Account'}
            </Text>
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Pressable
            onPress={() => router.push('/notifications')}
            style={[styles.iconBtn, { backgroundColor: colors.card, borderColor: colors.border }]}
            accessibilityLabel="Notifications"
          >
            <Ionicons name="notifications-outline" size={20} color={colors.text} />
            {(() => {
              const bellCount =
                (Array.isArray(notifications) ? notifications.length : 0) +
                (unreadMessagesCount > 0 ? 1 : 0);
              return bellCount > 0 ? (
                <View style={[styles.bellDot, { backgroundColor: colors.secondary }]}>
                  <Text style={styles.bellCount}>{Math.min(bellCount, 9)}</Text>
                </View>
              ) : null;
            })()}
          </Pressable>
          <Pressable
            onPress={toggleDarkMode}
            style={[styles.iconBtn, { backgroundColor: colors.card, borderColor: colors.border }]}
            accessibilityLabel="Toggle dark mode"
          >
            <Ionicons
              name={darkMode ? 'sunny-outline' : 'moon-outline'}
              size={20}
              color={colors.text}
            />
          </Pressable>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 28 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
      >
        {/* Parent & Student View */}
        {isParentOrStudent ? (
          <>
            {students.length > 1 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 8 }}
              >
                {students.map((child) => {
                  const active = child.id === activeChild?.id;
                  return (
                    <Pressable
                      key={child.id}
                      onPress={() => setSelectedChildId(child.id)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? colors.primary : colors.card,
                          borderColor: active ? colors.primary : colors.border,
                        },
                      ]}
                    >
                      <Text style={[styles.chipText, { color: active ? '#FFFFFF' : colors.text }]}>
                        {child.name} ({child.grade})
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            ) : null}

            {activeChild ? (
              <Card colors={colors}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                  <AttendanceRing
                    percent={parseAttendancePercent(activeChild.termAttendance)}
                    colors={colors}
                    size={84}
                  />
                  <View style={{ flex: 1, gap: 4 }}>
                    <Badge
                      label={activeChild.statusToday || 'Present'}
                      tone={statusTone(activeChild.statusToday)}
                      colors={colors}
                    />
                    <Text style={[styles.childName, { color: colors.text }]}>
                      {activeChild.name}
                    </Text>
                    <Text style={[styles.metaText, { color: colors.textMuted }]}>
                      Class {activeChild.grade} · {activeChild.gpa || '—'}
                    </Text>
                    <Text style={[styles.metaText, { color: colors.textMuted }]}>
                      Advisor: {activeChild.advisor || 'Assigned faculty'}
                    </Text>
                  </View>
                </View>
                <View style={[styles.divider, { backgroundColor: colors.border }]} />
                <View style={styles.sectionHeaderRow}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={[styles.metaText, { color: colors.textMuted }]} numberOfLines={1}>
                      Bus: {activeChild.busRoute || 'Self commute'}
                    </Text>
                    {role === 'parent' && transportEnabled ? (
                      <Pressable onPress={() => router.push('/(tabs)/transport')}>
                        <Text style={[styles.linkText, { color: colors.primary }]}>
                          Track live GPS →
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>
                  <Badge
                    label={`Term II · Sec ${studentSectionOf(activeChild.grade).toUpperCase()}`}
                    colors={colors}
                  />
                </View>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <ActionButton
                    label="Report & tasks"
                    icon="school-outline"
                    variant="outline"
                    colors={colors}
                    style={{ flex: 1, minHeight: 40 }}
                    onPress={() => router.push('/(tabs)/grades')}
                  />
                  <ActionButton
                    label="Leave / Pickup"
                    icon="document-text-outline"
                    variant="outline"
                    colors={colors}
                    style={{ flex: 1, minHeight: 40 }}
                    onPress={() => router.push('/(tabs)/more?tab=leave')}
                  />
                </View>
              </Card>
            ) : null}

            <HeroCard colors={colors}>
              <View style={styles.sectionHeaderRow}>
                <View style={{ gap: 2 }}>
                  <Text style={[styles.heroEyebrow, { color: colors.onPrimaryContainer }]}>
                    FEE BALANCE DUE
                  </Text>
                  <Text style={styles.heroAmount}>{formatINR(childDueTotal)}</Text>
                </View>
                <Badge
                  label={childDueTotal > 0 ? 'Action needed' : 'All clear'}
                  tone={childDueTotal > 0 ? 'warning' : 'success'}
                  colors={colors}
                />
              </View>
              <ActionButton
                label="Open Fees & Receipts"
                icon="wallet-outline"
                variant="light"
                colors={colors}
                onPress={() => router.push('/(tabs)/fees')}
              />
            </HeroCard>

            {role === 'parent' && activeChild ? (
              <Card colors={colors}>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>Parent actions</Text>
                <View style={styles.actionRow}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={[styles.itemTitle, { color: colors.text }]}>
                      Botanical excursion slip
                    </Text>
                    <Text style={[styles.metaText, { color: colors.textMuted }]}>
                      {activeChild.excursionSlipSigned
                        ? `Signed ${activeChild.excursionSlipSignedAt || ''}`
                        : 'Pending digital signature'}
                    </Text>
                  </View>
                  {activeChild.excursionSlipSigned ? (
                    <Badge label="Signed" tone="success" colors={colors} />
                  ) : (
                    <ActionButton
                      label="Sign slip"
                      icon="create-outline"
                      disabled={busy}
                      colors={colors}
                      onPress={() => signExcursionSlip(activeChild.id)}
                      style={{ minHeight: 40, paddingHorizontal: 14 }}
                    />
                  )}
                </View>
                <View style={[styles.divider, { backgroundColor: colors.border }]} />
                {(() => {
                  const excursionInv = (invoices || []).find(
                    (i) =>
                      i.studentId === activeChild.id &&
                      /excursion|science practical/i.test(String(i.feeHead || ''))
                  );
                  const isExcPaid =
                    excursionInv?.status === 'Paid' ||
                    (!excursionInv && Boolean(activeChild.excursionFeePaid));
                  const isExcPending = excursionInv?.status === 'Pending Verification';
                  return (
                    <View style={styles.actionRow}>
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text style={[styles.itemTitle, { color: colors.text }]}>
                          Science lab &amp; excursion fee
                        </Text>
                        <Text style={[styles.metaText, { color: colors.textMuted }]}>
                          {isExcPaid
                            ? `Verified Paid ${activeChild.excursionFeePaidAt || ''}`
                            : isExcPending
                              ? 'Under review · awaiting Accounts'
                              : excursionInv
                                ? `Challan ${excursionInv.invoiceCode} Due · Open Fees tab to pay`
                                : '₹1,450 · Request challan to pay'}
                        </Text>
                      </View>
                      {isExcPaid ? (
                        <Badge label="Paid" tone="success" colors={colors} />
                      ) : isExcPending ? (
                        <Badge label="Under review" tone="warning" colors={colors} />
                      ) : excursionInv ? (
                        <ActionButton
                          label="Open Fees"
                          icon="card-outline"
                          disabled={busy}
                          colors={colors}
                          onPress={() => router.push('/(tabs)/fees')}
                          style={{ minHeight: 40, paddingHorizontal: 14 }}
                        />
                      ) : (
                        <ActionButton
                          label="Request challan"
                          icon="document-text-outline"
                          disabled={busy}
                          colors={colors}
                          onPress={() => payLabFee(activeChild.id)}
                          style={{ minHeight: 40, paddingHorizontal: 14 }}
                        />
                      )}
                    </View>
                  );
                })()}
              </Card>
            ) : null}

            {renderTimetablePreview()}
          </>
        ) : null}

        {/* School Admin Setup Dashboard (no Homeroom Roll / no Fees ledger / no Timetable) */}
        {isSchoolAdmin ? (
          (() => {
            const adminBilling = activeSchool?.billing || {
              planType: 'subscription',
              billingCycle: 'annual',
              planTier: 'Growth',
              amountINR: 96000,
              status: 'Active',
              seatLimit: 1500,
            };
            const adminBreakdown = computeBillingBreakdown(
              adminBilling,
              activeSchool?.moduleEntitlements || {}
            );
            const configuredCount = schoolUsers.filter((u) => u.hasPassword).length;
            const totalFeeLine =
              adminBreakdown.planType === 'one_time'
                ? `${formatINR(adminBreakdown.oneTimeIncGstINR)} upfront${
                    adminBreakdown.recurringMonthlyExGstINR > 0
                      ? ` + ${formatINR(adminBreakdown.recurringMonthlyIncGstINR)}/mo`
                      : ''
                  }`
                : `${formatINR(adminBreakdown.recurringMonthlyIncGstINR)}/mo${
                    adminBreakdown.oneTimeExGstINR > 0
                      ? ` + ${formatINR(adminBreakdown.oneTimeIncGstINR)} upfront`
                      : ''
                  }`;
            return (
              <>
                <HeroCard colors={colors}>
                  <View style={styles.sectionHeaderRow}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={[styles.heroEyebrow, { color: colors.onPrimaryContainer }]}>
                        SCHOOL ADMIN · LICENSE &amp; SETUP
                      </Text>
                      <Text style={styles.heroTitle} numberOfLines={1}>
                        {getPlanDisplayName(adminBilling)} ({getBillingCycleLabel(adminBilling)})
                      </Text>
                      <Text style={{ fontSize: 12.5, color: colors.onPrimaryContainer, fontWeight: '600' }}>
                        Total {totalFeeLine}
                        {adminBreakdown.licensedAddonCount > 0
                          ? ` · incl. ${adminBreakdown.licensedAddonCount} add-on${
                              adminBreakdown.licensedAddonCount > 1 ? 's' : ''
                            }`
                          : ''}
                        {adminBreakdown.gstRate > 0 ? ` · incl. ${adminBreakdown.gstRate}% GST` : ''}
                      </Text>
                    </View>
                    <Badge
                      label={activeSchool?.status || adminBilling.status || 'Active'}
                      tone={statusTone(activeSchool?.status || adminBilling.status || 'Active')}
                      colors={colors}
                    />
                  </View>
                  <View style={styles.kpiRow}>
                    <View style={[styles.kpiBox, { backgroundColor: colors.primaryContainer }]}>
                      <Text style={styles.kpiVal}>
                        {configuredCount}/{schoolUsers.length}
                      </Text>
                      <Text style={[styles.kpiLbl, { color: colors.onPrimaryContainer }]}>
                        Passwords Set
                      </Text>
                    </View>
                    <View style={[styles.kpiBox, { backgroundColor: colors.primaryContainer }]}>
                      <Text style={styles.kpiVal}>{students.length}</Text>
                      <Text style={[styles.kpiLbl, { color: colors.onPrimaryContainer }]}>
                        Scholars
                      </Text>
                    </View>
                    <View style={[styles.kpiBox, { backgroundColor: colors.primaryContainer }]}>
                      <Text style={styles.kpiVal}>{openCareCount}</Text>
                      <Text style={[styles.kpiLbl, { color: colors.onPrimaryContainer }]}>
                        Open Gate
                      </Text>
                    </View>
                  </View>
                  <View style={{ flexDirection: 'row', gap: 10 }}>
                    <ActionButton
                      label="School Setup"
                      icon="settings-outline"
                      variant="light"
                      colors={colors}
                      style={{ flex: 1 }}
                      onPress={() => router.push('/(tabs)/setup')}
                    />
                    <ActionButton
                      label="Directory"
                      icon="people-outline"
                      variant="light"
                      colors={colors}
                      style={{ flex: 1 }}
                      onPress={() => router.push('/(tabs)/students')}
                    />
                  </View>
                </HeroCard>

                {renderPendingLeavesCard()}
              </>
            );
          })()
        ) : null}

        {/* Finance View */}
        {isFinance ? (
          <>
            <HeroCard colors={colors}>
              <View style={styles.sectionHeaderRow}>
                <Text style={[styles.heroEyebrow, { color: colors.onPrimaryContainer }]}>
                  TERM II COLLECTIONS
                </Text>
                <Badge
                  label={`${feeSummary.feesPct}% of ${formatINR(feeSummary.targetAmount)}`}
                  tone="success"
                  colors={colors}
                />
              </View>
              <Text style={styles.heroAmount}>{formatINR(feeSummary.collectedAmount)}</Text>
              <View style={styles.kpiRow}>
                <View style={[styles.kpiBox, { backgroundColor: colors.primaryContainer }]}>
                  <Text style={styles.kpiVal}>{formatINR(feeSummary.outstandingAmount)}</Text>
                  <Text style={[styles.kpiLbl, { color: colors.onPrimaryContainer }]}>
                    Outstanding
                  </Text>
                </View>
                <View style={[styles.kpiBox, { backgroundColor: colors.primaryContainer }]}>
                  <Text style={styles.kpiVal}>{feeSummary.pendingUtrCount}</Text>
                  <Text style={[styles.kpiLbl, { color: colors.onPrimaryContainer }]}>UTR review</Text>
                </View>
                <View style={[styles.kpiBox, { backgroundColor: colors.primaryContainer }]}>
                  <Text style={styles.kpiVal}>{feeSummary.overdueCount}</Text>
                  <Text style={[styles.kpiLbl, { color: colors.onPrimaryContainer }]}>Overdue</Text>
                </View>
              </View>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <ActionButton
                  label="Fee ledger"
                  icon="wallet-outline"
                  variant="light"
                  colors={colors}
                  style={{ flex: 1 }}
                  onPress={() => router.push('/(tabs)/fees')}
                />
                <ActionButton
                  label="Students"
                  icon="people-outline"
                  variant="light"
                  colors={colors}
                  style={{ flex: 1 }}
                  onPress={() => router.push('/(tabs)/students')}
                />
              </View>
            </HeroCard>

            <Card colors={colors}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>Recent open challans</Text>
              {invoices.filter((i) => String(i.status || '').toLowerCase() !== 'paid').slice(0, 4)
                .length === 0 ? (
                <EmptyState
                  icon="checkmark-circle-outline"
                  title="All challans settled"
                  colors={colors}
                />
              ) : (
                invoices
                  .filter((i) => String(i.status || '').toLowerCase() !== 'paid')
                  .slice(0, 4)
                  .map((inv, idx) => (
                    <View
                      key={inv.id}
                      style={[
                        styles.actionRow,
                        idx > 0 && {
                          borderTopWidth: 1,
                          borderTopColor: colors.border,
                          paddingTop: 10,
                        },
                      ]}
                    >
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text style={[styles.itemTitle, { color: colors.text }]}>
                          {inv.studentName}
                        </Text>
                        <Text
                          style={[styles.metaText, { color: colors.textMuted }]}
                          numberOfLines={1}
                        >
                          {inv.feeHead} · {formatINR(inv.amount)}
                        </Text>
                      </View>
                      <Badge label={inv.status} tone={invoiceStatusTone(inv.status)} colors={colors} />
                    </View>
                  ))
              )}
            </Card>
          </>
        ) : null}

        {/* Principal & Teacher Views */}
        {isPrincipal || isFaculty ? (
          <>
            {isPrincipal ? (
              <Card colors={colors}>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>School pulse</Text>
                <View style={styles.summaryRow}>
                  <View style={[styles.summaryBox, { backgroundColor: colors.cardLow }]}>
                    <Text style={[styles.summaryVal, { color: colors.primary }]}>
                      {activeSchool?.metrics?.studentCount ?? students.length}
                    </Text>
                    <Text style={[styles.summaryLbl, { color: colors.textMuted }]}>Scholars</Text>
                  </View>
                  <View style={[styles.summaryBox, { backgroundColor: colors.cardLow }]}>
                    <Text style={[styles.summaryVal, { color: colors.success }]}>
                      {formatINR(feeSummary.collectedAmount)}
                    </Text>
                    <Text style={[styles.summaryLbl, { color: colors.textMuted }]}>Collected</Text>
                  </View>
                  <View style={[styles.summaryBox, { backgroundColor: colors.cardLow }]}>
                    <Text style={[styles.summaryVal, { color: colors.secondary }]}>
                      {openTriageCount}
                    </Text>
                    <Text style={[styles.summaryLbl, { color: colors.textMuted }]}>Triage</Text>
                  </View>
                </View>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <ActionButton
                    label="Schedule"
                    icon="calendar-outline"
                    variant="outline"
                    colors={colors}
                    style={{ flex: 1, minHeight: 40 }}
                    onPress={() => router.push('/(tabs)/schedule')}
                  />
                  <ActionButton
                    label="Gradebook"
                    icon="school-outline"
                    variant="outline"
                    colors={colors}
                    style={{ flex: 1, minHeight: 40 }}
                    onPress={() => router.push('/(tabs)/grades')}
                  />
                </View>
              </Card>
            ) : null}

            {allowedSections.length === 0 ? (
              <Card colors={colors}>
                <EmptyState
                  icon="people-outline"
                  title="No class sections assigned"
                  subtitle="Contact School Admin to assign your teaching sections."
                  colors={colors}
                />
              </Card>
            ) : (
              <>
                {allowedSections.length > 1 ? (
                  <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                    {allowedSections.map((sec) => {
                      const active = sec === activeSection;
                      const secCount = rollStudents.filter((r) => r.section === sec).length;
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
                          <Text
                            style={[styles.chipText, { color: active ? '#FFFFFF' : colors.text }]}
                          >
                            Section {sec.toUpperCase()} ({secCount})
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                ) : null}

                <HeroCard colors={colors}>
                  <View style={styles.sectionHeaderRow}>
                    <View style={{ gap: 2 }}>
                      <Text style={[styles.heroEyebrow, { color: colors.onPrimaryContainer }]}>
                        HOMEROOM ROLL · SEC {activeSection.toUpperCase()}
                      </Text>
                      <Text style={styles.heroTitle}>{todayIso}</Text>
                    </View>
                    <Badge
                      label={rollMeta.submitted ? 'Submitted' : 'Open'}
                      tone={rollMeta.submitted ? 'success' : 'warning'}
                      colors={colors}
                    />
                  </View>

                  <View style={styles.kpiRow}>
                    <View style={[styles.kpiBox, { backgroundColor: colors.primaryContainer }]}>
                      <Text style={styles.kpiVal}>{rollCounts.present}</Text>
                      <Text style={[styles.kpiLbl, { color: colors.onPrimaryContainer }]}>
                        Present
                      </Text>
                    </View>
                    <View style={[styles.kpiBox, { backgroundColor: colors.primaryContainer }]}>
                      <Text style={styles.kpiVal}>{rollCounts.late}</Text>
                      <Text style={[styles.kpiLbl, { color: colors.onPrimaryContainer }]}>Late</Text>
                    </View>
                    <View style={[styles.kpiBox, { backgroundColor: colors.primaryContainer }]}>
                      <Text style={styles.kpiVal}>{rollCounts.absent}</Text>
                      <Text style={[styles.kpiLbl, { color: colors.onPrimaryContainer }]}>
                        Absent
                      </Text>
                    </View>
                  </View>

                  <View style={{ flexDirection: 'row', gap: 10 }}>
                    {canRoll ? (
                      <ActionButton
                        label="Mark all present"
                        icon="checkmark-done-outline"
                        variant="light"
                        disabled={busy || sectionRollStudents.length === 0}
                        colors={colors}
                        style={{ flex: 1 }}
                        onPress={() => markAllPresent(activeSection, todayIso)}
                      />
                    ) : null}
                    <ActionButton
                      label="Open Roll"
                      icon="checkbox-outline"
                      variant="light"
                      colors={colors}
                      style={{ flex: 1 }}
                      onPress={() => router.push('/(tabs)/roll')}
                    />
                  </View>
                  <Pressable
                    onPress={handleExportRollCsv}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 6,
                      paddingTop: 2,
                    }}
                  >
                    <Ionicons name="share-outline" size={16} color={colors.onPrimaryContainer} />
                    <Text
                      style={{
                        fontSize: 12.5,
                        fontWeight: '600',
                        color: colors.onPrimaryContainer,
                      }}
                    >
                      Export Section {activeSection.toUpperCase()} CSV
                    </Text>
                  </Pressable>
                </HeroCard>
              </>
            )}

            {isFaculty ? (
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <ActionButton
                  label="Gradebook"
                  icon="school-outline"
                  variant="outline"
                  colors={colors}
                  style={{ flex: 1, minHeight: 42 }}
                  onPress={() => router.push('/(tabs)/grades')}
                />
                <ActionButton
                  label="My Students"
                  icon="people-outline"
                  variant="outline"
                  colors={colors}
                  style={{ flex: 1, minHeight: 42 }}
                  onPress={() => router.push('/(tabs)/students')}
                />
              </View>
            ) : null}

            {renderPendingLeavesCard()}
            {renderTimetablePreview()}
          </>
        ) : null}

        {/* Shared School Notices */}
        {notices.length > 0 ? (
          <Card colors={colors}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Campus notices</Text>
            {notices.slice(0, 2).map((n, idx) => (
              <View
                key={n.id || idx}
                style={[
                  { gap: 2 },
                  idx > 0 && { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10 },
                ]}
              >
                <Text style={[styles.itemTitle, { color: colors.text }]}>{n.title}</Text>
                <Text style={[styles.metaText, { color: colors.textMuted }]} numberOfLines={2}>
                  {n.body || n.detail || n.summary || ''}
                </Text>
              </View>
            ))}
          </Card>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    gap: 10,
  },
  brandBadge: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 15,
  },
  schoolName: {
    fontSize: 16,
    fontWeight: '700',
  },
  schoolSub: {
    fontSize: 12,
  },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bellDot: {
    position: 'absolute',
    top: 4,
    right: 4,
    minWidth: 17,
    height: 17,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  bellCount: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '700',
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
  heroEyebrow: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  heroAmount: {
    color: '#FFFFFF',
    fontSize: 30,
    fontWeight: '700',
  },
  heroTitle: {
    color: '#FFFFFF',
    fontSize: 21,
    fontWeight: '700',
  },
  kpiRow: {
    flexDirection: 'row',
    gap: 8,
  },
  kpiBox: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 8,
    alignItems: 'center',
    gap: 2,
  },
  kpiVal: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  kpiLbl: {
    fontSize: 11,
    fontWeight: '600',
  },
  summaryRow: {
    flexDirection: 'row',
    gap: 8,
  },
  summaryBox: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 6,
    alignItems: 'center',
    gap: 2,
  },
  summaryVal: {
    fontSize: 15,
    fontWeight: '700',
  },
  summaryLbl: {
    fontSize: 11,
    fontWeight: '600',
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  sectionTitle: {
    fontSize: 15.5,
    fontWeight: '700',
  },
  linkText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  childName: {
    fontSize: 19,
    fontWeight: '700',
  },
  itemTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  metaText: {
    fontSize: 12.5,
    lineHeight: 18,
  },
  divider: {
    height: 1,
    opacity: 0.7,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  slotRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  slotPeriod: {
    fontSize: 12,
    fontWeight: '700',
  },
  slotTime: {
    fontSize: 11,
  },
  slotTitle: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  slotDetail: {
    fontSize: 12,
  },
});

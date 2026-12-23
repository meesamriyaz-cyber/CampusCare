import React, { useMemo, useState } from 'react';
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
import { Redirect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useMobileCampus } from '../../src/context/MobileCampusContext';
import { isMobileModuleActive } from '../../src/lib/modules';
import {
  ActionButton,
  Badge,
  Card,
  ConfirmModal,
  EmptyState,
  HeroCard,
} from '../../src/components/UI';
import {
  computeFeeSummary,
  formatINR,
  INVOICE_STATUS_FILTERS,
  invoiceStatusTone,
  matchesInvoiceFilter,
  PAYMENT_MODES,
} from '../../src/lib/format';
import { shareCsvFile, shareFeeReceiptPdf } from '../../src/lib/exports';

export default function FeesScreen() {
  const {
    role,
    activeSchool,
    colors,
    refreshing,
    busy,
    showToast,
    refreshWorkspace,
    students,
    invoices,
    paymentsEnabled,
    paymentsServerEnabled,
    submitInvoiceUtr,
    payInvoiceOnline,
    markInvoicePaid,
    createInvoice,
    createBulkInvoices,
    sendInvoiceReminder,
    remindAllInvoices,
    rejectInvoiceUtr,
    deleteInvoice,
  } = useMobileCampus();

  const canViewFees =
    role === 'admin' || role === 'finance' || role === 'parent' || role === 'student';
  const isStaffFinance = role === 'admin' || role === 'finance';
  const isViewer = role === 'parent' || role === 'student';
  const isParentPayer = role === 'parent';

  const [filter, setFilter] = useState('All');
  const [utrInputs, setUtrInputs] = useState({});
  const [rejectDrafts, setRejectDrafts] = useState({});
  const [rejectOpenId, setRejectOpenId] = useState('');
  const [modeDrafts, setModeDrafts] = useState({});
  const [deleteTarget, setDeleteTarget] = useState(null);

  // Single challan composer state
  const [activeComposer, setActiveComposer] = useState(''); // '' | 'single' | 'bulk'
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [studentName, setStudentName] = useState('');
  const [feeHead, setFeeHead] = useState('Term II Tuition & Lab Fee');
  const [amount, setAmount] = useState('14500');
  const [dueDate, setDueDate] = useState('Jan 15, 2027');
  const [newStatus, setNewStatus] = useState('Due');

  // Bulk challans state
  const [bulkSection, setBulkSection] = useState('all');
  const [bulkFeeHead, setBulkFeeHead] = useState('Term II Tuition Fee');
  const [bulkAmount, setBulkAmount] = useState('14500');
  const [bulkDueDate, setBulkDueDate] = useState('Jan 15, 2027');
  const [skipExisting, setSkipExisting] = useState(true);

  const feeSummary = useMemo(
    () => computeFeeSummary(activeSchool, invoices),
    [activeSchool, invoices]
  );

  const filteredInvoices = useMemo(
    () => invoices.filter((inv) => matchesInvoiceFilter(inv, filter)),
    [filter, invoices]
  );

  const handleExportCsv = async () => {
    try {
      const headers = [
        'Invoice Code',
        'Student ID',
        'Student',
        'Fee Head',
        'Amount',
        'Status',
        'Due Date',
        'Payment Mode',
        'UTR / Ref',
        'Receipt No',
      ];
      const rows = filteredInvoices.map((inv) => [
        inv.invoiceCode || inv.id,
        inv.studentId || '',
        inv.studentName || '',
        inv.feeHead || '',
        inv.amount || 0,
        inv.status || '',
        inv.dueDate || '',
        inv.paymentMode || '',
        inv.paymentRef || '',
        inv.receiptNo || '',
      ]);
      await shareCsvFile(`${activeSchool?.id || 'school'}-fees.csv`, headers, rows);
    } catch (err) {
      showToast(err?.message || 'Unable to share fees CSV.');
    }
  };

  const handleShareReceipt = async (inv) => {
    try {
      await shareFeeReceiptPdf(inv, activeSchool);
    } catch (err) {
      showToast(err?.message || 'Unable to generate receipt PDF.');
    }
  };

  const handleSubmitUtr = async (invoiceId) => {
    const ref = String(utrInputs[invoiceId] || '').trim();
    if (ref.length < 6) {
      showToast('Enter a valid UPI / bank UTR reference (at least 6 characters).');
      return;
    }
    try {
      await submitInvoiceUtr(invoiceId, ref);
      setUtrInputs((prev) => ({ ...prev, [invoiceId]: '' }));
    } catch {
      // handled in context
    }
  };

  const handleCreateSingle = async () => {
    const picked = students.find((s) => s.id === selectedStudentId);
    const resolvedName = picked ? picked.name : studentName.trim();
    const amountNum = Number(amount);
    if (!resolvedName || !feeHead.trim() || !Number.isFinite(amountNum) || amountNum <= 0) {
      showToast('Choose or enter a student, fee head, and positive INR amount.');
      return;
    }
    try {
      await createInvoice({
        studentId: picked?.id || '',
        studentName: resolvedName,
        feeHead: feeHead.trim(),
        dueDate: dueDate.trim() || 'Jan 15, 2027',
        amount: amountNum,
        status: newStatus,
      });
      setSelectedStudentId('');
      setStudentName('');
      setActiveComposer('');
    } catch {
      // handled in context
    }
  };

  const handleCreateBulk = async () => {
    const amountNum = Number(bulkAmount);
    if (!bulkFeeHead.trim() || !Number.isFinite(amountNum) || amountNum <= 0) {
      showToast('Enter a valid fee head and positive INR amount.');
      return;
    }
    try {
      await createBulkInvoices({
        section: bulkSection,
        feeHead: bulkFeeHead.trim(),
        amount: amountNum,
        dueDate: bulkDueDate.trim() || 'Jan 15, 2027',
        skipExisting,
      });
      setActiveComposer('');
    } catch {
      // handled in context
    }
  };

  const handleRejectUtr = async (invoiceId) => {
    const reason = String(rejectDrafts[invoiceId] || '').trim();
    try {
      await rejectInvoiceUtr(invoiceId, reason);
      setRejectOpenId('');
      setRejectDrafts((prev) => ({ ...prev, [invoiceId]: '' }));
    } catch {
      // handled in context
    }
  };

  if (!canViewFees) {
    return <Redirect href="/(tabs)" />;
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top']}>
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.headerTitle, { color: colors.text }]}>Fees &amp; Receipts</Text>
          <Text style={[styles.headerSub, { color: colors.textMuted }]}>
            {isStaffFinance
              ? 'Synced with Term II school metrics & ledger'
              : 'Pay dues, submit UTR & share PDF receipts'}
          </Text>
        </View>
        {isStaffFinance ? (
          <Pressable
            onPress={handleExportCsv}
            style={[styles.iconBtn, { backgroundColor: colors.card, borderColor: colors.border }]}
            accessibilityLabel="Export fees CSV"
          >
            <Ionicons name="share-outline" size={20} color={colors.text} />
          </Pressable>
        ) : null}
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 32 }}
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
          {/* Single Source of Truth Hero Card */}
          <HeroCard colors={colors}>
            <View style={styles.between}>
              <Text style={[styles.heroEyebrow, { color: colors.onPrimaryContainer }]}>
                {isStaffFinance ? 'COLLECTED TOTAL (TERM II)' : 'BALANCE DUE'}
              </Text>
              {isStaffFinance ? (
                <Badge
                  label={`${feeSummary.feesPct}% of ${formatINR(feeSummary.targetAmount)}`}
                  tone="success"
                  colors={colors}
                />
              ) : null}
            </View>
            <Text style={styles.heroAmount}>
              {formatINR(isStaffFinance ? feeSummary.collectedAmount : feeSummary.ledgerDueTotal)}
            </Text>

            <View style={styles.kpiRow}>
              <View style={[styles.kpiBox, { backgroundColor: colors.primaryContainer }]}>
                <Text style={styles.kpiVal}>
                  {formatINR(
                    isStaffFinance ? feeSummary.outstandingAmount : feeSummary.ledgerPaidTotal
                  )}
                </Text>
                <Text style={[styles.kpiLbl, { color: colors.onPrimaryContainer }]}>
                  {isStaffFinance ? 'Outstanding' : 'Total paid'}
                </Text>
              </View>
              {isStaffFinance ? (
                <>
                  <View style={[styles.kpiBox, { backgroundColor: colors.primaryContainer }]}>
                    <Text style={styles.kpiVal}>{feeSummary.pendingUtrCount}</Text>
                    <Text style={[styles.kpiLbl, { color: colors.onPrimaryContainer }]}>
                      UTR review
                    </Text>
                  </View>
                  <View style={[styles.kpiBox, { backgroundColor: colors.primaryContainer }]}>
                    <Text style={styles.kpiVal}>{feeSummary.overdueCount}</Text>
                    <Text style={[styles.kpiLbl, { color: colors.onPrimaryContainer }]}>
                      Overdue
                    </Text>
                  </View>
                </>
              ) : null}
            </View>

            {isStaffFinance ? (
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <ActionButton
                  label={activeComposer === 'single' ? 'Close' : 'New challan'}
                  icon={activeComposer === 'single' ? 'close-outline' : 'add-outline'}
                  variant="light"
                  colors={colors}
                  style={{ flex: 1, minHeight: 42 }}
                  onPress={() =>
                    setActiveComposer((cur) => (cur === 'single' ? '' : 'single'))
                  }
                />
                <ActionButton
                  label={activeComposer === 'bulk' ? 'Close' : 'Bulk challans'}
                  icon={activeComposer === 'bulk' ? 'close-outline' : 'layers-outline'}
                  variant="light"
                  colors={colors}
                  style={{ flex: 1, minHeight: 42 }}
                  onPress={() =>
                    setActiveComposer((cur) => (cur === 'bulk' ? '' : 'bulk'))
                  }
                />
              </View>
            ) : null}
          </HeroCard>

          {/* Staff Metrics Breakdown (Scholarships + Payment Mode Ledger Totals + Remind All) */}
          {isStaffFinance ? (
            <Card colors={colors}>
              <View style={styles.between}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.metaText, { color: colors.textMuted }]}>
                    Scholarships &amp; RTE aid
                  </Text>
                  <Text style={[styles.itemTitle, { color: colors.text }]}>
                    {formatINR(feeSummary.scholarshipsAmount)} · {feeSummary.scholarshipsFamilies}{' '}
                    families
                  </Text>
                </View>
                <ActionButton
                  label={
                    feeSummary.openRemindersCount > 0
                      ? `Remind all (${feeSummary.openRemindersCount})`
                      : 'All reminded'
                  }
                  icon="notifications-outline"
                  variant="outline"
                  disabled={busy || feeSummary.openRemindersCount === 0}
                  colors={colors}
                  style={{ minHeight: 38, paddingHorizontal: 12 }}
                  onPress={() => remindAllInvoices()}
                />
              </View>
              <View style={[styles.divider, { backgroundColor: colors.border }]} />
              <Text style={[styles.metaText, { color: colors.textMuted, fontWeight: '600' }]}>
                Ledger receipts by mode ({formatINR(feeSummary.ledgerPaidTotal)} across paid
                challans)
              </Text>
              <View style={styles.modeGrid}>
                {PAYMENT_MODES.map((mode) => (
                  <View
                    key={mode}
                    style={[
                      styles.modeTile,
                      { backgroundColor: colors.cardLow, borderColor: colors.border },
                    ]}
                  >
                    <Text style={[styles.modeLbl, { color: colors.textMuted }]}>{mode}</Text>
                    <Text style={[styles.modeVal, { color: colors.text }]}>
                      {formatINR(feeSummary.modeTotals[mode] || 0)}
                    </Text>
                  </View>
                ))}
              </View>
            </Card>
          ) : null}

          {/* Single Challan Composer */}
          {isStaffFinance && activeComposer === 'single' ? (
            <Card colors={colors}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>New fee challan</Text>
              {students.length > 0 ? (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: 8 }}
                >
                  {students.map((st) => {
                    const active = selectedStudentId === st.id;
                    return (
                      <Pressable
                        key={st.id}
                        onPress={() => {
                          setSelectedStudentId(active ? '' : st.id);
                          setStudentName(active ? '' : st.name);
                        }}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: active ? colors.primary : colors.cardLow,
                            borderColor: active ? colors.primary : colors.border,
                          },
                        ]}
                      >
                        <Text style={[styles.chipText, { color: active ? '#FFFFFF' : colors.text }]}>
                          {st.name} ({st.grade})
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              ) : null}
              <TextInput
                value={studentName}
                onChangeText={(txt) => {
                  setStudentName(txt);
                  if (selectedStudentId) setSelectedStudentId('');
                }}
                placeholder="Student name"
                placeholderTextColor={colors.textMuted}
                style={[
                  styles.input,
                  { backgroundColor: colors.cardLow, borderColor: colors.border, color: colors.text },
                ]}
              />
              <TextInput
                value={feeHead}
                onChangeText={setFeeHead}
                placeholder="Fee head"
                placeholderTextColor={colors.textMuted}
                style={[
                  styles.input,
                  { backgroundColor: colors.cardLow, borderColor: colors.border, color: colors.text },
                ]}
              />
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <TextInput
                  value={amount}
                  onChangeText={setAmount}
                  placeholder="Amount (₹)"
                  keyboardType="numeric"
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
                <TextInput
                  value={dueDate}
                  onChangeText={setDueDate}
                  placeholder="Due date"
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
              </View>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {['Due', 'Overdue'].map((st) => {
                  const active = newStatus === st;
                  return (
                    <Pressable
                      key={st}
                      onPress={() => setNewStatus(st)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? colors.primary : colors.cardLow,
                          borderColor: active ? colors.primary : colors.border,
                        },
                      ]}
                    >
                      <Text style={[styles.chipText, { color: active ? '#FFFFFF' : colors.text }]}>
                        {st}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              <ActionButton
                label={busy ? 'Creating…' : 'Create challan'}
                icon="add-circle-outline"
                disabled={busy}
                colors={colors}
                onPress={handleCreateSingle}
              />
            </Card>
          ) : null}

          {/* Bulk Challan Composer */}
          {isStaffFinance && activeComposer === 'bulk' ? (
            <Card colors={colors}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>Bulk class challans</Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {['all', '10b', '11a'].map((sec) => {
                  const active = bulkSection === sec;
                  return (
                    <Pressable
                      key={sec}
                      onPress={() => setBulkSection(sec)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? colors.primary : colors.cardLow,
                          borderColor: active ? colors.primary : colors.border,
                        },
                      ]}
                    >
                      <Text style={[styles.chipText, { color: active ? '#FFFFFF' : colors.text }]}>
                        {sec === 'all' ? 'All classes' : `Sec ${sec.toUpperCase()}`}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              <TextInput
                value={bulkFeeHead}
                onChangeText={setBulkFeeHead}
                placeholder="Fee head (e.g. Term II Tuition Fee)"
                placeholderTextColor={colors.textMuted}
                style={[
                  styles.input,
                  { backgroundColor: colors.cardLow, borderColor: colors.border, color: colors.text },
                ]}
              />
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <TextInput
                  value={bulkAmount}
                  onChangeText={setBulkAmount}
                  placeholder="Amount (₹)"
                  keyboardType="numeric"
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
                <TextInput
                  value={bulkDueDate}
                  onChangeText={setBulkDueDate}
                  placeholder="Due date"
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
              </View>
              <View style={styles.between}>
                <Text style={[styles.metaText, { color: colors.textMuted, flex: 1 }]}>
                  Skip students with existing same fee head
                </Text>
                <Switch
                  value={skipExisting}
                  onValueChange={setSkipExisting}
                  trackColor={{ false: colors.border, true: colors.success }}
                />
              </View>
              <ActionButton
                label={busy ? 'Issuing…' : 'Issue challans'}
                icon="layers-outline"
                disabled={busy}
                colors={colors}
                onPress={handleCreateBulk}
              />
            </Card>
          ) : null}

          {/* Status Filter Chips */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 8 }}
          >
            {INVOICE_STATUS_FILTERS.map((f) => {
              const active = filter === f;
              return (
                <Pressable
                  key={f}
                  onPress={() => setFilter(f)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active ? colors.primary : colors.card,
                      borderColor: active ? colors.primary : colors.border,
                    },
                  ]}
                >
                  <Text style={[styles.chipText, { color: active ? '#FFFFFF' : colors.text }]}>
                    {f}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {filteredInvoices.length === 0 ? (
            <Card colors={colors}>
              <EmptyState
                icon="wallet-outline"
                title="No matching challans"
                subtitle="Try another filter or pull down to refresh."
                colors={colors}
              />
            </Card>
          ) : (
            filteredInvoices.map((inv) => {
              const st = String(inv.status || '').toLowerCase();
              const isPaid = st === 'paid';
              const isPendingUtr = st === 'pending verification';
              const chosenMode = modeDrafts[inv.id] || inv.paymentMode || 'UPI';

              return (
                <Card key={inv.id} colors={colors}>
                  <View style={styles.between}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={[styles.studentName, { color: colors.text }]}>
                        {inv.studentName}
                      </Text>
                      <Text style={[styles.metaText, { color: colors.textMuted }]}>
                        {inv.feeHead} · Due {inv.dueDate || '—'}
                      </Text>
                    </View>
                    <Badge
                      label={inv.status || 'Due'}
                      tone={invoiceStatusTone(inv.status)}
                      colors={colors}
                    />
                  </View>

                  <View style={styles.between}>
                    <Text style={[styles.amountText, { color: colors.primary }]}>
                      {formatINR(inv.amount)}
                    </Text>
                    <Text style={[styles.metaText, { color: colors.textMuted }]}>
                      {inv.invoiceCode || inv.id}
                      {inv.receiptNo ? ` · ${inv.receiptNo}` : ''}
                    </Text>
                  </View>

                  {inv.paymentMode || inv.paymentRef ? (
                    <Text style={[styles.metaText, { color: colors.textMuted }]}>
                      {inv.paymentMode ? `Mode: ${inv.paymentMode}` : ''}
                      {inv.paymentMode && inv.paymentRef ? ' · ' : ''}
                      {inv.paymentRef ? `Ref: ${inv.paymentRef}` : ''}
                    </Text>
                  ) : null}

                  {/* Parent Online Razorpay + UTR Submit (Students are read-only) */}
                  {isViewer && !isPaid ? (
                    inv.status === 'Pending Verification' ? (
                      <Text style={[styles.metaText, { color: colors.primary }]}>
                        Under review · awaiting Accounts verification
                      </Text>
                    ) : !isParentPayer ? (
                      <Text style={[styles.metaText, { color: colors.textMuted }]}>
                        Fee payments are completed by your parent/guardian.
                      </Text>
                    ) : (
                      <View style={{ gap: 8 }}>
                        {paymentsEnabled && typeof payInvoiceOnline === 'function' ? (
                          <ActionButton
                            label="Pay online (Razorpay)"
                            icon="card-outline"
                            disabled={busy}
                            colors={colors}
                            onPress={() =>
                              payInvoiceOnline(inv.id).catch((err) => {
                                showToast(err?.message || 'Online payment link unavailable.');
                              })
                            }
                            style={{ minHeight: 44 }}
                          />
                        ) : isMobileModuleActive(activeSchool, 'payments') && !paymentsServerEnabled ? (
                          <Text style={[styles.metaText, { color: colors.textMuted }]}>
                            Online card/UPI gateway is currently turned off on the server. Use UTR submission below.
                          </Text>
                        ) : null}
                        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                          <TextInput
                            value={utrInputs[inv.id] || ''}
                            onChangeText={(txt) =>
                              setUtrInputs((prev) => ({ ...prev, [inv.id]: txt }))
                            }
                            placeholder="Enter UPI / UTR ref (6+ chars)"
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
                          <ActionButton
                            label="Submit UTR"
                            disabled={busy}
                            colors={colors}
                            onPress={() => handleSubmitUtr(inv.id)}
                            style={{ minHeight: 46, paddingHorizontal: 14 }}
                          />
                        </View>
                      </View>
                    )
                  ) : null}

                  {/* Staff Payment Mode Picker + Remind + Reject UTR */}
                  {isStaffFinance && !isPaid ? (
                    <>
                      {!(isPendingUtr && inv.paymentMode === 'Razorpay') ? (
                        <ScrollView
                          horizontal
                          showsHorizontalScrollIndicator={false}
                          contentContainerStyle={{ gap: 6 }}
                        >
                          {PAYMENT_MODES.map((mode) => {
                            const active = chosenMode === mode;
                            return (
                              <Pressable
                                key={mode}
                                onPress={() =>
                                  setModeDrafts((prev) => ({ ...prev, [inv.id]: mode }))
                                }
                                style={[
                                  styles.miniChip,
                                  {
                                    backgroundColor: active ? colors.primary : colors.cardLow,
                                    borderColor: active ? colors.primary : colors.border,
                                  },
                                ]}
                              >
                                <Text
                                  style={[
                                    styles.miniChipText,
                                    { color: active ? '#FFFFFF' : colors.text },
                                  ]}
                                >
                                  {mode}
                                </Text>
                              </Pressable>
                            );
                          })}
                        </ScrollView>
                      ) : null}

                      <View style={{ flexDirection: 'row', gap: 8 }}>
                        <ActionButton
                          label={
                            isPendingUtr
                              ? `Approve & Post (${inv.paymentMode === 'Razorpay' ? 'Razorpay' : chosenMode})`
                              : `Mark Paid (${chosenMode})`
                          }
                          icon="checkmark-circle-outline"
                          disabled={busy}
                          colors={colors}
                          style={{ flex: 1, minHeight: 42 }}
                          onPress={() =>
                            markInvoicePaid(
                              inv.id,
                              isPendingUtr && inv.paymentMode === 'Razorpay'
                                ? 'Razorpay'
                                : chosenMode
                            )
                          }
                        />
                        {!isPendingUtr ? (
                          <ActionButton
                            label={inv.reminded ? 'Sent' : 'Remind'}
                            icon={inv.reminded ? 'checkmark-done-outline' : 'notifications-outline'}
                            variant="outline"
                            disabled={busy || Boolean(inv.reminded)}
                            colors={colors}
                            style={{ minHeight: 42, paddingHorizontal: 14 }}
                            onPress={() => sendInvoiceReminder(inv.id)}
                          />
                        ) : null}
                      </View>

                      {isPendingUtr ? (
                        rejectOpenId === inv.id ? (
                          <View style={{ gap: 8 }}>
                            <TextInput
                              value={rejectDrafts[inv.id] || ''}
                              onChangeText={(txt) =>
                                setRejectDrafts((prev) => ({ ...prev, [inv.id]: txt }))
                              }
                              placeholder="Reason for rejecting submission (optional)"
                              placeholderTextColor={colors.textMuted}
                              style={[
                                styles.input,
                                {
                                  backgroundColor: colors.cardLow,
                                  borderColor: colors.border,
                                  color: colors.text,
                                },
                              ]}
                            />
                            <View style={{ flexDirection: 'row', gap: 8 }}>
                              <ActionButton
                                label="Cancel"
                                variant="outline"
                                colors={colors}
                                style={{ flex: 1, minHeight: 40 }}
                                onPress={() => setRejectOpenId('')}
                              />
                              <ActionButton
                                label="Confirm reject"
                                variant="danger"
                                disabled={busy}
                                colors={colors}
                                style={{ flex: 1, minHeight: 40 }}
                                onPress={() => handleRejectUtr(inv.id)}
                              />
                            </View>
                          </View>
                        ) : (
                          <ActionButton
                            label="Reject submission"
                            icon="close-circle-outline"
                            variant="outline"
                            disabled={busy}
                            colors={colors}
                            style={{ minHeight: 40 }}
                            onPress={() => setRejectOpenId(inv.id)}
                          />
                        )
                      ) : null}
                    </>
                  ) : null}

                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <ActionButton
                      label={isPendingUtr ? 'Share Acknowledgment PDF' : 'Share PDF Receipt'}
                      icon="document-outline"
                      variant="outline"
                      colors={colors}
                      style={{ flex: 1, minHeight: 42 }}
                      onPress={() => handleShareReceipt(inv)}
                    />
                    {isStaffFinance ? (
                      <Pressable
                        onPress={() => setDeleteTarget(inv)}
                        disabled={busy}
                        accessibilityLabel={`Delete ${inv.invoiceCode || 'challan'}`}
                        style={[
                          styles.deleteBtn,
                          { backgroundColor: colors.errorBg, borderColor: colors.border },
                        ]}
                      >
                        <Ionicons name="trash-outline" size={18} color={colors.errorText} />
                      </Pressable>
                    ) : null}
                  </View>
                </Card>
              );
            })
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      <ConfirmModal
        visible={Boolean(deleteTarget)}
        title="Delete fee challan?"
        message={`Remove ${deleteTarget?.invoiceCode || 'challan'} for ${deleteTarget?.studentName || ''} (${formatINR(deleteTarget?.amount)})?`}
        confirmLabel="Delete"
        colors={colors}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          const target = deleteTarget;
          setDeleteTarget(null);
          if (target?.id) {
            await deleteInvoice(target.id).catch(() => {});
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
  heroAmount: {
    color: '#FFFFFF',
    fontSize: 28,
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
    paddingHorizontal: 6,
    alignItems: 'center',
    gap: 2,
  },
  kpiVal: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  kpiLbl: {
    fontSize: 11,
    fontWeight: '600',
  },
  sectionTitle: {
    fontSize: 15.5,
    fontWeight: '700',
  },
  itemTitle: {
    fontSize: 14.5,
    fontWeight: '700',
  },
  divider: {
    height: 1,
    opacity: 0.7,
  },
  modeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  modeTile: {
    width: '48%',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 2,
  },
  modeLbl: {
    fontSize: 11,
    fontWeight: '600',
  },
  modeVal: {
    fontSize: 14,
    fontWeight: '700',
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  miniChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  miniChipText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  between: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  studentName: {
    fontSize: 15,
    fontWeight: '700',
  },
  metaText: {
    fontSize: 12.5,
  },
  amountText: {
    fontSize: 19,
    fontWeight: '700',
  },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14,
  },
  deleteBtn: {
    width: 44,
    height: 42,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

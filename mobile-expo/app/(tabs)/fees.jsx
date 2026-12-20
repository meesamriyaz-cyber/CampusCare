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
import {
  ActionButton,
  Badge,
  Card,
  EmptyState,
  HeroCard,
} from '../../src/components/UI';
import { formatINR } from '../../src/lib/format';
import { shareCsvFile, shareFeeReceiptPdf } from '../../src/lib/exports';

const FILTERS = ['All', 'Due', 'Overdue', 'Pending Verification', 'Paid'];

function invoiceTone(status) {
  const s = String(status || '').toLowerCase();
  if (s === 'paid') return 'success';
  if (s === 'overdue') return 'error';
  if (s === 'pending verification' || s === 'due') return 'warning';
  return 'neutral';
}

export default function FeesScreen() {
  const {
    role,
    activeSchool,
    colors,
    refreshing,
    busy,
    showToast,
    refreshWorkspace,
    invoices,
    submitInvoiceUtr,
    markInvoicePaid,
    createBulkInvoices,
  } = useMobileCampus();

  const canViewFees =
    role === 'admin' || role === 'finance' || role === 'parent' || role === 'student';
  const isStaffFinance = role === 'admin' || role === 'finance';
  const isViewer = role === 'parent' || role === 'student';

  const [filter, setFilter] = useState('All');
  const [utrInputs, setUtrInputs] = useState({});
  const [showBulk, setShowBulk] = useState(false);
  const [bulkSection, setBulkSection] = useState('all');
  const [bulkFeeHead, setBulkFeeHead] = useState('Term II Tuition Fee');
  const [bulkAmount, setBulkAmount] = useState('');
  const [bulkDueDate, setBulkDueDate] = useState('Jan 15, 2027');
  const [skipExisting, setSkipExisting] = useState(true);

  const stats = useMemo(
    () =>
      invoices.reduce(
        (acc, inv) => {
          const amt = Number(inv.amount) || 0;
          const st = String(inv.status || '').toLowerCase();
          if (st === 'paid') acc.paid += amt;
          else {
            acc.due += amt;
            if (st === 'pending verification') acc.pendingUtr += 1;
          }
          return acc;
        },
        { paid: 0, due: 0, pendingUtr: 0 }
      ),
    [invoices]
  );

  const filteredInvoices = useMemo(() => {
    if (filter === 'All') return invoices;
    return invoices.filter(
      (inv) => String(inv.status || '').toLowerCase() === filter.toLowerCase()
    );
  }, [filter, invoices]);

  const handleExportCsv = async () => {
    try {
      const headers = ['Invoice Code', 'Student ID', 'Student', 'Fee Head', 'Amount', 'Status', 'Due Date', 'UTR'];
      const rows = filteredInvoices.map((inv) => [
        inv.invoiceCode || inv.id,
        inv.studentId || '',
        inv.studentName || '',
        inv.feeHead || '',
        inv.amount || 0,
        inv.status || '',
        inv.dueDate || '',
        inv.paymentRef || '',
      ]);
      await shareCsvFile('campuscare-fees.csv', headers, rows);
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
    if (ref.length < 4) {
      showToast('Enter a valid UTR / transaction reference (4+ characters).');
      return;
    }
    try {
      await submitInvoiceUtr(invoiceId, ref);
      setUtrInputs((prev) => ({ ...prev, [invoiceId]: '' }));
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
      setBulkAmount('');
      setShowBulk(false);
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
        <View>
          <Text style={[styles.headerTitle, { color: colors.text }]}>Fees &amp; Receipts</Text>
          <Text style={[styles.headerSub, { color: colors.textMuted }]}>
            {isStaffFinance ? 'Ledger, UTR review & bulk challans' : 'Pay dues & download receipts'}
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
          <HeroCard colors={colors}>
            <Text style={[styles.heroEyebrow, { color: colors.onPrimaryContainer }]}>
              {isStaffFinance ? 'COLLECTED TOTAL' : 'BALANCE DUE'}
            </Text>
            <Text style={styles.heroAmount}>
              {formatINR(isStaffFinance ? stats.paid : stats.due)}
            </Text>
            <View style={styles.kpiRow}>
              <View style={[styles.kpiBox, { backgroundColor: colors.primaryContainer }]}>
                <Text style={styles.kpiVal}>
                  {formatINR(isStaffFinance ? stats.due : stats.paid)}
                </Text>
                <Text style={[styles.kpiLbl, { color: colors.onPrimaryContainer }]}>
                  {isStaffFinance ? 'Outstanding' : 'Total paid'}
                </Text>
              </View>
              {isStaffFinance ? (
                <View style={[styles.kpiBox, { backgroundColor: colors.primaryContainer }]}>
                  <Text style={styles.kpiVal}>{stats.pendingUtr}</Text>
                  <Text style={[styles.kpiLbl, { color: colors.onPrimaryContainer }]}>
                    Pending UTR
                  </Text>
                </View>
              ) : null}
            </View>
            {isStaffFinance ? (
              <ActionButton
                label={showBulk ? 'Hide bulk challans' : 'Issue bulk class challans'}
                icon={showBulk ? 'chevron-up-outline' : 'add-circle-outline'}
                variant="light"
                colors={colors}
                onPress={() => setShowBulk((v) => !v)}
              />
            ) : null}
          </HeroCard>

          {isStaffFinance && showBulk ? (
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
                    { flex: 1, backgroundColor: colors.cardLow, borderColor: colors.border, color: colors.text },
                  ]}
                />
                <TextInput
                  value={bulkDueDate}
                  onChangeText={setBulkDueDate}
                  placeholder="Due date"
                  placeholderTextColor={colors.textMuted}
                  style={[
                    styles.input,
                    { flex: 1, backgroundColor: colors.cardLow, borderColor: colors.border, color: colors.text },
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

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 8 }}
          >
            {FILTERS.map((f) => {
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
                    <Badge label={inv.status || 'Due'} tone={invoiceTone(inv.status)} colors={colors} />
                  </View>

                  <View style={styles.between}>
                    <Text style={[styles.amountText, { color: colors.primary }]}>
                      {formatINR(inv.amount)}
                    </Text>
                    <Text style={[styles.metaText, { color: colors.textMuted }]}>
                      {inv.invoiceCode || inv.id}
                    </Text>
                  </View>

                  {inv.paymentRef ? (
                    <Text style={[styles.metaText, { color: colors.textMuted }]}>
                      UTR / Ref: {inv.paymentRef}
                    </Text>
                  ) : null}

                  {isViewer && !isPaid ? (
                    <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                      <TextInput
                        value={utrInputs[inv.id] || ''}
                        onChangeText={(txt) =>
                          setUtrInputs((prev) => ({ ...prev, [inv.id]: txt }))
                        }
                        placeholder="Enter UPI / UTR reference"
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
                  ) : null}

                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    {isStaffFinance && !isPaid ? (
                      <ActionButton
                        label="Mark Paid"
                        icon="checkmark-circle-outline"
                        disabled={busy}
                        colors={colors}
                        style={{ flex: 1, minHeight: 42 }}
                        onPress={() => markInvoicePaid(inv.id, inv.paymentRef ? 'UPI' : 'Office')}
                      />
                    ) : null}
                    <ActionButton
                      label="Share PDF Receipt"
                      icon="document-outline"
                      variant="outline"
                      colors={colors}
                      style={{ flex: 1, minHeight: 42 }}
                      onPress={() => handleShareReceipt(inv)}
                    />
                  </View>
                </Card>
              );
            })
          )}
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
  sectionTitle: {
    fontSize: 15.5,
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
});

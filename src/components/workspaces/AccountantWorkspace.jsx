import React, { useState } from 'react';
import { formatINR, getSchoolRoleProfiles } from '../../data/campusData';
import { useCampus } from '../../context/CampusContext';
import { downloadSafeCsv } from '../../utils/csv';
import { formatIsoDateForDisplay, getFutureIsoDate } from '../../utils/dates';
import { InvoiceStatusBadge, NoticesFeed, ReceiptModal } from './SharedWorkflowPanels';

const ACCOUNTANT_TABS = [
  { key: 'queue', label: 'Collections & Queue' },
  { key: 'issue', label: 'Issue Challan' },
  { key: 'receipts', label: 'Receipts & Notices' },
];

const PAYMENT_MODES = ['UPI', 'Cash', 'Bank Transfer', 'Cheque'];
const RECONCILIATION_MODES = ['Razorpay', 'UPI', 'Cash', 'Bank Transfer', 'Cheque'];
const FEE_HEADS = [
  'Term II Tuition & Lab Fee',
  'Term II Tuition & Bus Fee',
  'Winter Heating & Practical Kit',
  'Annual Exam & CBSE Registration',
  'Transport Fee (Monthly)',
];

export function AccountantWorkspace() {
  const {
    activeSchool,
    currentUser,
    students,
    invoices,
    notices,
    settings,
    isMutating,
    createInvoice,
    markInvoicePaid,
    approveInvoicePayment,
    rejectInvoiceUtr,
    deleteInvoice,
    sendInvoiceReminder,
    remindAllInvoices,
    createNotice,
    deleteNotice,
    setView,
    showToast,
  } = useCampus();

  const [activeTab, setActiveTab] = useState('queue');
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [customStudentName, setCustomStudentName] = useState('');
  const [feeHead, setFeeHead] = useState(FEE_HEADS[0]);
  const [dueDate, setDueDate] = useState(getFutureIsoDate(10));
  const [amount, setAmount] = useState('14500');
  const [status, setStatus] = useState('Due');
  const [paymentModeDrafts, setPaymentModeDrafts] = useState({});
  const [rejectReasonDrafts, setRejectReasonDrafts] = useState({});
  const [receiptInvoice, setReceiptInvoice] = useState(null);

  const financeProfile = getSchoolRoleProfiles(activeSchool).finance;
  const financeGreeting = currentUser?.name
    ? `Good morning, ${currentUser.name}`
    : financeProfile.greetingName;
  const metrics = activeSchool?.metrics || {
    collectedAmount: 0,
    targetAmount: 250000,
    outstandingAmount: 0,
    feesPct: 0,
    overdueCount: 0,
    scholarshipsAmount: 0,
    scholarshipsFamilies: 0,
  };

  const pendingVerificationInvoices = invoices.filter((inv) => inv.status === 'Pending Verification');
  const pendingApprovalAmount = pendingVerificationInvoices.reduce(
    (sum, inv) => sum + Number(inv.amount || 0),
    0
  );
  const openInvoices = invoices.filter((inv) => inv.status !== 'Paid');
  const paidInvoices = invoices.filter((inv) => inv.status === 'Paid');
  const unremindedCount = openInvoices.filter((inv) => !inv.reminded).length;

  const modeTotals = RECONCILIATION_MODES.reduce((acc, mode) => {
    acc[mode] = paidInvoices
      .filter((inv) => (inv.paymentMode || 'UPI') === mode)
      .reduce((sum, inv) => sum + Number(inv.amount || 0), 0);
    return acc;
  }, {});

  const handleExportFeesCsv = () => {
    const headers = ['Invoice Code', 'Student ID', 'Student Name', 'Fee Head', 'Amount INR', 'Due Date', 'Status', 'Payment Mode', 'UTR / Ref', 'Receipt No'];
    const rows = invoices.map((inv) => [
      inv.invoiceCode,
      inv.studentId || '',
      inv.studentName,
      inv.feeHead || 'Tuition Fee',
      inv.amount,
      inv.dueDate || '',
      inv.status,
      inv.paymentMode || '',
      inv.paymentRef || '',
      inv.receiptNo || '',
    ]);
    downloadSafeCsv(`${activeSchool?.id || 'school'}-fee-ledger.csv`, headers, rows);
    showToast(`Exported ${rows.length} fee challan(s) to CSV.`);
  };

  const selectedStudent = students.find((s) => s.id === selectedStudentId) || null;

  const handleIssueChallan = (e) => {
    e.preventDefault();
    const resolvedName = selectedStudent ? selectedStudent.name : customStudentName.trim();
    if (!resolvedName || !Number(amount)) return;
    createInvoice({
      studentId: selectedStudent?.id || '',
      studentName: resolvedName,
      feeHead,
      dueDate: formatIsoDateForDisplay(dueDate) || dueDate.trim(),
      amount: Number(amount),
      status,
      paymentMode: status === 'Paid' ? 'UPI' : '',
    });
    setCustomStudentName('');
    setSelectedStudentId('');
    setActiveTab('queue');
  };

  return (
    <main className="flex-1 max-w-[1240px] w-full mx-auto px-gutter-md md:px-gutter-xl py-gutter-md md:py-gutter-xl flex flex-col gap-gutter-lg">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            ACCOUNTS &amp; CHALLAN DESK · {activeSchool?.shortName?.toUpperCase()} ·{' '}
            {settings?.termName?.toUpperCase()}
          </span>
          <h1 className="font-display text-display-lg-mobile md:text-display-lg text-light-on-surface dark:text-dark-on-surface">
            {financeGreeting}
          </h1>
        </div>
        <div className="flex items-center gap-gutter-sm flex-wrap">
          <button
            type="button"
            onClick={() => setView('messages')}
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low cursor-pointer font-body text-label-lg whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              chat
            </span>
            <span>Messages</span>
          </button>
          <button
            type="button"
            onClick={handleExportFeesCsv}
            disabled={invoices.length === 0}
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low cursor-pointer font-body text-label-lg whitespace-nowrap disabled:opacity-50"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              download
            </span>
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => setView('fees')}
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low cursor-pointer font-body text-label-lg whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              receipt_long
            </span>
            <span>Full fee ledger</span>
          </button>
          <button
            type="button"
            onClick={remindAllInvoices}
            disabled={unremindedCount === 0}
            className="inline-flex items-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container disabled:opacity-65 cursor-pointer font-body text-label-lg whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              send
            </span>
            <span>
              {unremindedCount === 0
                ? 'All UPI reminders sent'
                : `Send ${unremindedCount} UPI reminders`}
            </span>
          </button>
        </div>
      </div>

      {/* Financial Summary KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
        <article className="bg-light-primary text-light-on-primary rounded-lg p-gutter-lg flex flex-col gap-gutter-xs">
          <span className="font-body text-body-sm text-light-on-primary-container">
            Collected Term II fees
          </span>
          <p className="font-display text-display-lg-mobile text-light-on-primary tabular-nums">
            {formatINR(metrics.collectedAmount)}
          </p>
          <span className="font-mono text-mono-sm text-light-on-primary-container tabular-nums">
            {metrics.feesPct}% of {formatINR(metrics.targetAmount)} target
          </span>
        </article>

        <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-xs">
          <span className="font-body text-body-sm text-light-on-surface-variant">
            Open &amp; overdue balance
          </span>
          <p className="font-headline text-headline-lg text-light-secondary dark:text-dark-secondary tabular-nums">
            {formatINR(metrics.outstandingAmount)}
          </p>
          <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
            {openInvoices.length} unpaid challan{openInvoices.length === 1 ? '' : 's'}
          </span>
        </article>

        <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-xs">
          <span className="font-body text-body-sm text-light-on-surface-variant">
            Pending Accounts approval
          </span>
          <p className="font-headline text-headline-lg text-light-primary dark:text-dark-primary tabular-nums">
            {pendingVerificationInvoices.length}
          </p>
          <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
            {formatINR(pendingApprovalAmount)} held until approved
          </span>
        </article>

        <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-xs">
          <span className="font-body text-body-sm text-light-on-surface-variant">
            Concessions &amp; scholarships
          </span>
          <p className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface tabular-nums">
            {formatINR(metrics.scholarshipsAmount)}
          </p>
          <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
            {metrics.scholarshipsFamilies} supported families
          </span>
        </article>
      </div>

      {/* Tab Switcher */}
      <div role="tablist" aria-label="Accounts workspace sections" className="flex flex-wrap items-center gap-gutter-xs">
        {ACCOUNTANT_TABS.map((tab) => {
          const isActive = activeTab === tab.key;
          const badgeCount =
            tab.key === 'queue' && pendingVerificationInvoices.length > 0
              ? pendingVerificationInvoices.length
              : 0;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.key)}
              className={`px-gutter-lg py-gutter-xs rounded-full font-body text-label-md transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                isActive
                  ? 'bg-light-primary text-light-on-primary'
                  : 'bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-low'
              }`}
            >
              <span>{tab.label}</span>
              {badgeCount > 0 && (
                <span className="px-1.5 rounded-full bg-light-secondary text-light-on-primary text-[11px] tabular-nums">
                  {badgeCount}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* TAB 1: COLLECTIONS & UTR VERIFICATION QUEUE */}
      {activeTab === 'queue' && (
        <div className="flex flex-col gap-gutter-lg">
          {pendingVerificationInvoices.length > 0 && (
            <section
              aria-label="Payments pending Accounts Desk approval"
              className="bg-light-surface-container-lowest dark:bg-dark-surface-container border-2 border-light-primary rounded-lg p-gutter-lg flex flex-col gap-gutter-md"
            >
              <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                <div>
                  <h2 className="font-headline text-title-md text-light-primary dark:text-dark-primary">
                    Pending UTR &amp; challan verifications
                  </h2>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    Manual UTR references and excursion challans stay on hold until confirmed here. Verified Razorpay payments auto-issue receipts and post to Razorpay Clearing A/c (1030).
                  </p>
                </div>
                <span className="font-mono text-mono-sm text-light-primary tabular-nums">
                  {pendingVerificationInvoices.length} TO APPROVE · {formatINR(pendingApprovalAmount)}
                </span>
              </div>
              <div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                {pendingVerificationInvoices.map((inv) => {
                  const isRazorpayPending = inv.paymentMode === 'Razorpay';
                  const isExcursion = /excursion|science practical/i.test(String(inv.feeHead || ''));
                  const chosenMode = isRazorpayPending
                    ? 'Razorpay'
                    : paymentModeDrafts[inv.id] || inv.paymentMode || 'UPI';
                  const submittedTime = inv.submittedAt
                    ? new Date(inv.submittedAt).toLocaleString('en-IN', {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      })
                    : '';
                  return (
                    <div
                      key={inv.id}
                      className="py-gutter-sm flex flex-col gap-gutter-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface">
                              {inv.studentName} ·{' '}
                              <span className="font-mono text-mono-sm text-light-on-surface-variant">
                                {inv.invoiceCode}
                              </span>
                            </p>
                            <span className="px-2 py-0.5 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-primary dark:text-dark-primary font-mono text-[11px]">
                              {isRazorpayPending ? 'RAZORPAY ONLINE' : 'UTR / BANK'}
                            </span>
                            {isExcursion && (
                              <span className="px-2 py-0.5 rounded-full bg-warning-container text-on-warning-container font-mono text-[11px]">
                                EXCURSION CHALLAN
                              </span>
                            )}
                          </div>
                          <p className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                            {formatINR(inv.amount)} · {inv.feeHead || 'Tuition Fee'} · Ref:{' '}
                            <strong className="text-light-on-surface dark:text-dark-on-surface">
                              {inv.paymentRef || '—'}
                            </strong>
                          </p>
                          {(inv.submittedBy || submittedTime) && (
                            <p className="font-body text-body-sm text-light-on-surface-variant">
                              Submitted by {inv.submittedBy || 'Parent'}
                              {submittedTime ? ` · ${submittedTime}` : ''}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-gutter-xs shrink-0 flex-wrap">
                          {isRazorpayPending ? (
                            <span className="rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant px-gutter-sm py-1 font-mono text-mono-sm text-light-on-surface-variant">
                              Razorpay
                            </span>
                          ) : (
                            <select
                              aria-label={`Payment mode for ${inv.invoiceCode}`}
                              value={chosenMode}
                              onChange={(e) =>
                                setPaymentModeDrafts((p) => ({ ...p, [inv.id]: e.target.value }))
                              }
                              className="rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant px-gutter-sm py-1 font-body text-label-md"
                            >
                              {PAYMENT_MODES.map((m) => (
                                <option key={m} value={m}>
                                  {m}
                                </option>
                              ))}
                            </select>
                          )}
                          <button
                            type="button"
                            disabled={isMutating}
                            onClick={() => approveInvoicePayment(inv.id, chosenMode)}
                            className="px-gutter-md py-1 rounded-full bg-light-primary text-light-on-primary font-body text-label-md cursor-pointer disabled:opacity-50"
                          >
                            Approve &amp; post
                          </button>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-gutter-xs">
                        <input
                          type="text"
                          value={rejectReasonDrafts[inv.id] || ''}
                          onChange={(e) =>
                            setRejectReasonDrafts((p) => ({ ...p, [inv.id]: e.target.value }))
                          }
                          placeholder={
                            isRazorpayPending
                              ? 'Reason if online payment rejected (e.g. amount mismatch / disputed)'
                              : 'Reason if UTR invalid (e.g. reference not found in bank statement)'
                          }
                          aria-label={`Rejection reason for ${inv.invoiceCode}`}
                          className="flex-1 min-w-0 w-full sm:w-auto sm:min-w-[220px] rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant px-gutter-sm py-1.5 font-body text-body-sm"
                        />
                        <button
                          type="button"
                          disabled={isMutating}
                          onClick={async () => {
                            await rejectInvoiceUtr(
                              inv.id,
                              (rejectReasonDrafts[inv.id] || '').trim() ||
                                (isRazorpayPending
                                  ? 'Online payment could not be verified with gateway settlement. Please contact Accounts.'
                                  : 'UTR could not be matched with bank statement. Please resubmit.')
                            );
                            setRejectReasonDrafts((p) => ({ ...p, [inv.id]: '' }));
                          }}
                          className="px-gutter-md py-1 rounded-full border border-light-error-container text-light-error font-body text-label-md cursor-pointer disabled:opacity-50"
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Payment Mode Reconciliation Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-gutter-sm">
            {RECONCILIATION_MODES.map((mode) => (
              <div
                key={mode}
                className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-md"
              >
                <span className="font-mono text-mono-sm text-light-on-surface-variant">{mode.toUpperCase()} COLLECTED</span>
                <p className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface tabular-nums mt-0.5">
                  {formatINR(modeTotals[mode] || 0)}
                </p>
              </div>
            ))}
          </div>

          <section
            aria-label="Open challan collection queue"
            className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md"
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                  Open &amp; overdue challans
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Record offline/UPI receipts with payment mode or send parent reminders
                </p>
              </div>
              <span className="font-mono text-mono-sm text-light-secondary tabular-nums">
                {openInvoices.length} OPEN
              </span>
            </div>

            {openInvoices.length === 0 ? (
              <div className="p-gutter-lg rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-high text-center flex flex-col items-center gap-gutter-xs">
                <span className="material-symbols-outlined text-success text-[28px]" aria-hidden="true">
                  task_alt
                </span>
                <p className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface">
                  All issued challans settled for {activeSchool?.shortName}
                </p>
              </div>
            ) : (
              <div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                {openInvoices.map((inv) => {
                  const chosenMode = paymentModeDrafts[inv.id] || 'UPI';
                  return (
                    <div
                      key={inv.id}
                      className="py-gutter-sm flex flex-wrap items-center justify-between gap-gutter-sm"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-gutter-xs">
                          <p className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface">
                            {inv.studentName} ·{' '}
                            <span className="font-mono text-mono-sm text-light-on-surface-variant">
                              {inv.invoiceCode}
                            </span>
                          </p>
                          <InvoiceStatusBadge status={inv.status} />
                        </div>
                        <p className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                          {formatINR(inv.amount)} · {inv.feeHead || 'Tuition Fee'}
                          {inv.dueDate ? ` · Due ${inv.dueDate}` : ''}
                          {inv.paymentRef ? ` · Ref: ${inv.paymentRef}` : ''}
                          {inv.reminded ? ' · Reminder sent' : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-gutter-xs shrink-0 flex-wrap">
                        {inv.status === 'Pending Verification' && inv.paymentMode === 'Razorpay' ? (
                          <span className="rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant px-gutter-sm py-1 font-mono text-mono-sm text-light-on-surface-variant">
                            Razorpay
                          </span>
                        ) : (
                          <select
                            aria-label={`Payment mode for ${inv.invoiceCode}`}
                            value={chosenMode}
                            onChange={(e) =>
                              setPaymentModeDrafts((p) => ({ ...p, [inv.id]: e.target.value }))
                            }
                            className="rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant px-gutter-sm py-1 font-body text-label-md"
                          >
                            {PAYMENT_MODES.map((m) => (
                              <option key={m} value={m}>
                                {m}
                              </option>
                            ))}
                          </select>
                        )}
                        {!inv.reminded && inv.status !== 'Pending Verification' && (
                          <button
                            type="button"
                            onClick={() => sendInvoiceReminder(inv.id)}
                            className="px-gutter-md py-1 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface font-body text-label-md cursor-pointer"
                          >
                            Remind
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isMutating}
                          onClick={() =>
                            inv.status === 'Pending Verification'
                              ? approveInvoicePayment(
                                  inv.id,
                                  inv.paymentMode === 'Razorpay' ? 'Razorpay' : chosenMode
                                )
                              : markInvoicePaid(inv.id, chosenMode)
                          }
                          className="px-gutter-md py-1 rounded-full bg-light-primary text-light-on-primary font-body text-label-md cursor-pointer disabled:opacity-50"
                        >
                          {inv.status === 'Pending Verification' ? 'Approve & post' : 'Mark paid'}
                        </button>
                        <button
                          type="button"
                          disabled={isMutating}
                          onClick={() => deleteInvoice(inv.id)}
                          className="px-gutter-sm py-1 rounded-full border border-light-error-container text-light-error font-body text-label-md cursor-pointer disabled:opacity-50"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 2: ISSUE CHALLAN */}
      {activeTab === 'issue' && (
        <section
          aria-label="Issue new fee challan"
          className="max-w-2xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg md:p-gutter-xl flex flex-col gap-gutter-md"
        >
          <div>
            <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
              Issue new fee challan
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Select a student record to automatically deliver the challan to their family portal
            </p>
          </div>

          <form onSubmit={handleIssueChallan} className="flex flex-col gap-gutter-md">
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-body text-label-md text-light-on-surface-variant">
                Select scholar (recommended)
              </span>
              <select
                value={selectedStudentId}
                onChange={(e) => setSelectedStudentId(e.target.value)}
                className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant px-gutter-md py-gutter-sm font-body text-body-md"
              >
                <option value="">-- Choose from directory or type manually --</option>
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.id} · Class {s.grade})
                  </option>
                ))}
              </select>
            </label>

            {!selectedStudentId && (
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-body text-label-md text-light-on-surface-variant">
                  Or enter scholar full name
                </span>
                <input
                  type="text"
                  required={!selectedStudentId}
                  value={customStudentName}
                  onChange={(e) => setCustomStudentName(e.target.value)}
                  placeholder="e.g. Zoya Dar"
                  className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant px-gutter-md py-gutter-sm font-body text-body-md"
                />
              </label>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-body text-label-md text-light-on-surface-variant">
                  Fee head / category
                </span>
                <select
                  value={feeHead}
                  onChange={(e) => setFeeHead(e.target.value)}
                  className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant px-gutter-md py-gutter-sm font-body text-body-md"
                >
                  {FEE_HEADS.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-body text-label-md text-light-on-surface-variant">
                  Due date
                </span>
                <input
                  type="date"
                  required
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant px-gutter-md py-gutter-sm font-body text-body-md"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-body text-label-md text-light-on-surface-variant">
                  Amount (₹ INR)
                </span>
                <input
                  type="number"
                  required
                  min={100}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant px-gutter-md py-gutter-sm font-mono text-mono-sm"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-body text-label-md text-light-on-surface-variant">
                  Initial status
                </span>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                  className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant px-gutter-md py-gutter-sm font-body text-body-md"
                >
                  <option value="Due">Due</option>
                  <option value="Overdue">Overdue</option>
                  <option value="Paid">Paid (Issue Receipt)</option>
                </select>
              </label>
            </div>

            <button
              type="submit"
              disabled={isMutating}
              className="w-full py-gutter-sm rounded-full bg-light-primary text-light-on-primary hover:bg-light-primary-container font-body text-label-lg cursor-pointer disabled:opacity-60"
            >
              Generate fee challan
            </button>
          </form>
        </section>
      )}

      {/* TAB 3: RECEIPTS & FEE NOTICES */}
      {activeTab === 'receipts' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
          <section
            aria-label="Settled receipts archive"
            className="lg:col-span-6 bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md"
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                  Issued receipts
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Preview or print official settled receipts
                </p>
              </div>
              <span className="font-mono text-mono-sm text-success tabular-nums">
                {paidInvoices.length} SETTLED
              </span>
            </div>

            {paidInvoices.length === 0 ? (
              <p className="py-gutter-md text-center font-body text-body-sm text-light-on-surface-variant">
                No settled receipts yet.
              </p>
            ) : (
              <div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                {paidInvoices.map((inv) => (
                  <div
                    key={inv.id}
                    className="py-gutter-sm flex flex-wrap items-center justify-between gap-gutter-sm"
                  >
                    <div className="min-w-0">
                      <p className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface">
                        {inv.studentName}{' '}
                        <span className="font-mono text-mono-sm text-light-on-surface-variant">
                          {inv.receiptNo || inv.invoiceCode}
                        </span>
                      </p>
                      <p className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                        {formatINR(inv.amount)} · {inv.paymentMode || 'UPI'}
                        {inv.paidDate ? ` · ${inv.paidDate}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setReceiptInvoice(inv)}
                      className="px-gutter-md py-1 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface font-body text-label-md cursor-pointer"
                    >
                      Receipt
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          <div className="lg:col-span-6">
            <NoticesFeed
              title="Parent fee circulars"
              subtitle="Send fee deadline notices & UPI instructions directly to parents"
              notices={notices}
              canCompose
              allowedAudiences={['parents']}
              allowedSections={['all']}
              defaultAudience="parents"
              defaultSection="all"
              currentUserId={currentUser?.id || ''}
              isMutating={isMutating}
              onPublish={createNotice}
              onDelete={deleteNotice}
            />
          </div>
        </div>
      )}

      <ReceiptModal
        invoice={receiptInvoice}
        school={activeSchool}
        onClose={() => setReceiptInvoice(null)}
      />
    </main>
  );
}

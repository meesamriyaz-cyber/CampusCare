import React, { useState } from 'react';
import { formatINR } from '../data/campusData';
import { useCampus } from '../context/CampusContext';
import { downloadSafeCsv } from '../utils/csv';
import { formatIsoDateForDisplay, getFutureIsoDate } from '../utils/dates';
import { AcknowledgmentModal, InvoiceStatusBadge, ReceiptModal } from './workspaces/SharedWorkflowPanels';
import { RazorpayPayButton } from '../modules/payments'; // [PAYMENTS_MODULE]

const PAYMENT_MODES = ['UPI', 'Cash', 'Bank Transfer', 'Cheque'];
const STATUS_FILTERS = ['All', 'Pending Verification', 'Overdue', 'Due', 'Paid'];

export function FeesView() {
  const {
    activeSchool,
    role,
    students,
    invoices,
    isMutating,
    createInvoice,
    createBulkInvoices,
    sendInvoiceReminder,
    remindAllInvoices,
    markInvoicePaid,
    approveInvoicePayment,
    submitInvoiceUtr,
    rejectInvoiceUtr,
    deleteInvoice,
    showToast,
  } = useCampus();

  const isViewer = role === 'student' || role === 'parent';
  const isParentPayer = role === 'parent';
  const [composerOpen, setComposerOpen] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkSection, setBulkSection] = useState('all');
  const [bulkFeeHead, setBulkFeeHead] = useState('Term II Tuition Fee');
  const [bulkAmount, setBulkAmount] = useState('14500');
  const [bulkDueDate, setBulkDueDate] = useState(getFutureIsoDate(10));
  const [bulkStatus, setBulkStatus] = useState('Due');
  const [bulkSkipExisting, setBulkSkipExisting] = useState(true);
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [studentName, setStudentName] = useState('');
  const [feeHead, setFeeHead] = useState('Term II Tuition & Lab Fee');
  const [dueDate, setDueDate] = useState(getFutureIsoDate(10));
  const [amount, setAmount] = useState('14500');
  const [status, setStatus] = useState('Due');
  const [hsnSac, setHsnSac] = useState('9992');
  const [gstRate, setGstRate] = useState('0');
  const [paymentModeDrafts, setPaymentModeDrafts] = useState({});
  const [utrDrafts, setUtrDrafts] = useState({});
  const [rejectDrafts, setRejectDrafts] = useState({});
  const [statusFilter, setStatusFilter] = useState('All');
  const [receiptInvoice, setReceiptInvoice] = useState(null);
  const [ackInvoice, setAckInvoice] = useState(null);

  const metrics = activeSchool?.metrics || {
    collectedAmount: 0,
    targetAmount: 250000,
    outstandingAmount: 0,
    feesPct: 0,
    overdueCount: 0,
    scholarshipsAmount: 0,
    scholarshipsFamilies: 0,
  };

  const personalPaidTotal = invoices
    .filter((inv) => inv.status === 'Paid')
    .reduce((sum, inv) => sum + Number(inv.amount || 0), 0);
  const personalDueTotal = invoices
    .filter((inv) => inv.status !== 'Paid')
    .reduce((sum, inv) => sum + Number(inv.amount || 0), 0);
  const personalOpenCount = invoices.filter((inv) => inv.status !== 'Paid').length;

  const openRemindersCount = invoices.filter(
    (inv) => inv.status !== 'Paid' && !inv.reminded
  ).length;

  const filteredInvoices = invoices.filter((inv) => {
    if (statusFilter === 'All') return true;
    if (statusFilter === 'Due') return String(inv.status || '').startsWith('Due');
    return inv.status === statusFilter;
  });

  const paidInvoicesList = invoices.filter((inv) => inv.status === 'Paid');
  const modeTotals = PAYMENT_MODES.reduce((acc, mode) => {
    acc[mode] = paidInvoicesList
      .filter((inv) => (inv.paymentMode || 'UPI') === mode)
      .reduce((sum, inv) => sum + Number(inv.amount || 0), 0);
    return acc;
  }, {});

  const handleExportCsv = () => {
    const headers = ['Invoice Code', 'Student ID', 'Student Name', 'Fee Head', 'Amount INR', 'Due Date', 'Status', 'Payment Mode', 'UTR / Ref', 'Receipt No'];
    const rows = filteredInvoices.map((inv) => [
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
    downloadSafeCsv(`${activeSchool?.id || 'school'}-fees.csv`, headers, rows);
    showToast(`Exported ${rows.length} fee record(s) to CSV.`);
  };

  const handleCreateInvoice = (e) => {
    e.preventDefault();
    const picked = students.find((s) => s.id === selectedStudentId);
    const resolvedName = picked ? picked.name : studentName.trim();
    if (!resolvedName || !Number(amount)) return;
    createInvoice({
      studentId: picked?.id || '',
      studentName: resolvedName,
      feeHead,
      dueDate: formatIsoDateForDisplay(dueDate) || dueDate.trim(),
      amount: Number(amount),
      status,
      hsnSac: hsnSac.trim() || '9992',
      gstRate: Number(gstRate) || 0,
      taxExempt: Number(gstRate) === 0,
    });
    setSelectedStudentId('');
    setStudentName('');
    setHsnSac('9992');
    setGstRate('0');
    setComposerOpen(false);
  };

  const handleBulkCreateInvoices = async (e) => {
    e.preventDefault();
    const trimmedHead = bulkFeeHead.trim();
    const numericAmount = Number(bulkAmount);
    if (!trimmedHead || !Number.isFinite(numericAmount) || numericAmount <= 0) return;
    try {
      await createBulkInvoices({
        section: bulkSection,
        feeHead: trimmedHead,
        dueDate: formatIsoDateForDisplay(bulkDueDate) || bulkDueDate.trim(),
        amount: numericAmount,
        status: bulkStatus,
        skipExisting: bulkSkipExisting,
      });
      setBulkOpen(false);
    } catch {
      // toast handled by mutation
    }
  };

  const handleUtrSubmit = async (invoiceId) => {
    const ref = (utrDrafts[invoiceId] || '').trim();
    if (ref.length < 6) return;
    try {
      const nextSnap = await submitInvoiceUtr(invoiceId, ref);
      setUtrDrafts((prev) => ({ ...prev, [invoiceId]: '' }));
      const submittedInv = (nextSnap?.invoices || []).find((i) => i.id === invoiceId);
      if (submittedInv) setAckInvoice(submittedInv);
    } catch {
      // toast handled by mutation
    }
  };

  return (
    <main className="flex-1 max-w-[1240px] w-full mx-auto px-gutter-md md:px-gutter-xl py-gutter-md md:py-gutter-xl flex flex-col gap-gutter-lg">
      <div className="flex flex-wrap items-end justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {isViewer ? 'MY FEE RECEIPTS' : 'TERM II BILLING'} · {activeSchool?.name?.toUpperCase()}
          </span>
          <h1 className="font-display text-display-lg-mobile md:text-display-lg text-light-on-surface dark:text-dark-on-surface">
            {isViewer ? 'My fees & receipts' : 'Fees & tuition ledger'}
          </h1>
        </div>
        {!isViewer && (
          <div className="flex items-center gap-gutter-sm flex-wrap">
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filteredInvoices.length === 0}
              className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low cursor-pointer font-body text-label-lg disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                download
              </span>
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setBulkOpen(false);
                setComposerOpen((o) => !o);
              }}
              className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low cursor-pointer font-body text-label-lg"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                receipt_long
              </span>
              <span>New challan</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setComposerOpen(false);
                setBulkOpen((o) => !o);
              }}
              className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low cursor-pointer font-body text-label-lg"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                library_add
              </span>
              <span>Bulk class challans</span>
            </button>

            <button
              type="button"
              onClick={remindAllInvoices}
              className="inline-flex items-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container transition-colors duration-state-change cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                send
              </span>
              <span className="font-body text-label-lg">
                {openRemindersCount === 0
                  ? 'All reminders sent'
                  : `Send ${openRemindersCount} reminders`}
              </span>
            </button>
          </div>
        )}
      </div>

      {!isViewer && composerOpen && (
        <form
          onSubmit={handleCreateInvoice}
          className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md"
        >
          <div className="grid grid-cols-1 md:grid-cols-4 gap-gutter-md">
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-body text-label-md text-light-on-surface-variant">
                Student
              </span>
              <select
                value={selectedStudentId}
                onChange={(e) => setSelectedStudentId(e.target.value)}
                className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-gutter-md py-gutter-sm font-body text-body-md"
              >
                <option value="">Manual entry</option>
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.id})
                  </option>
                ))}
              </select>
            </label>
            {!selectedStudentId && (
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-body text-label-md text-light-on-surface-variant">
                  Student name
                </span>
                <input
                  type="text"
                  required
                  value={studentName}
                  onChange={(e) => setStudentName(e.target.value)}
                  placeholder="e.g. Ayaan Mir"
                  className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-gutter-md py-gutter-sm font-body text-body-md"
                />
              </label>
            )}
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-body text-label-md text-light-on-surface-variant">
                Fee head
              </span>
              <input
                type="text"
                required
                value={feeHead}
                onChange={(e) => setFeeHead(e.target.value)}
                className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-gutter-md py-gutter-sm font-body text-body-md"
              />
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-body text-label-md text-light-on-surface-variant">
                Amount (INR)
              </span>
              <input
                type="number"
                required
                min={100}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-gutter-md py-gutter-sm font-mono text-mono-sm"
              />
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-body text-label-md text-light-on-surface-variant">Due date</span>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-gutter-md py-gutter-sm font-body text-body-md"
              />
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-body text-label-md text-light-on-surface-variant">Status</span>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-gutter-md py-gutter-sm font-body text-body-md"
              >
                <option value="Due">Due</option>
                <option value="Overdue">Overdue</option>
                <option value="Paid">Paid</option>
              </select>
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-body text-label-md text-light-on-surface-variant">HSN / SAC</span>
              <input
                type="text"
                maxLength={10}
                value={hsnSac}
                onChange={(e) => setHsnSac(e.target.value)}
                placeholder="9992"
                className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-gutter-md py-gutter-sm font-mono text-mono-sm"
              />
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-body text-label-md text-light-on-surface-variant">GST Rule</span>
              <select
                value={gstRate}
                onChange={(e) => setGstRate(e.target.value)}
                className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-gutter-md py-gutter-sm font-body text-body-md"
              >
                <option value="0">0% Exempt (Tuition SAC 9992)</option>
                <option value="5">5% GST</option>
                <option value="12">12% GST</option>
                <option value="18">18% GST</option>
                <option value="28">28% GST</option>
              </select>
            </label>
          </div>
          <div className="flex justify-end gap-gutter-sm">
            <button
              type="button"
              onClick={() => setComposerOpen(false)}
              className="px-gutter-md py-gutter-xs rounded-full font-body text-label-md text-light-on-surface-variant cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-gutter-lg py-gutter-xs rounded-full bg-light-primary text-light-on-primary font-body text-label-md cursor-pointer"
            >
              Issue challan
            </button>
          </div>
        </form>
      )}

      {!isViewer && bulkOpen && (
        <form
          onSubmit={handleBulkCreateInvoices}
          className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md"
        >
          <div className="flex flex-wrap items-center justify-between gap-gutter-xs">
            <div>
              <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                Bulk class fee challans
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Generate the same Term II challan for an entire class section in one step
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-5 gap-gutter-md">
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-body text-label-md text-light-on-surface-variant">
                Target class
              </span>
              <select
                value={bulkSection}
                onChange={(e) => setBulkSection(e.target.value)}
                className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-gutter-md py-gutter-sm font-body text-body-md"
              >
                <option value="all">All classes ({students.length})</option>
                <option value="10b">Class X-B</option>
                <option value="11a">Class XI-A</option>
              </select>
            </label>
            <label className="flex flex-col gap-gutter-xs md:col-span-2">
              <span className="font-body text-label-md text-light-on-surface-variant">
                Fee head
              </span>
              <input
                type="text"
                required
                value={bulkFeeHead}
                onChange={(e) => setBulkFeeHead(e.target.value)}
                className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-gutter-md py-gutter-sm font-body text-body-md"
              />
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-body text-label-md text-light-on-surface-variant">
                Amount (INR)
              </span>
              <input
                type="number"
                required
                min={100}
                value={bulkAmount}
                onChange={(e) => setBulkAmount(e.target.value)}
                className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-gutter-md py-gutter-sm font-mono text-mono-sm"
              />
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-body text-label-md text-light-on-surface-variant">
                Due date
              </span>
              <input
                type="date"
                value={bulkDueDate}
                onChange={(e) => setBulkDueDate(e.target.value)}
                className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-gutter-md py-gutter-sm font-body text-body-md"
              />
            </label>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-gutter-md">
            <div className="flex flex-wrap items-center gap-gutter-md">
              <label className="inline-flex items-center gap-gutter-xs font-body text-body-sm text-light-on-surface dark:text-dark-on-surface cursor-pointer">
                <input
                  type="checkbox"
                  checked={bulkSkipExisting}
                  onChange={(e) => setBulkSkipExisting(e.target.checked)}
                  className="rounded border-light-outline-variant accent-light-primary"
                />
                <span>Skip students who already have this fee head</span>
              </label>
              <label className="inline-flex items-center gap-gutter-xs font-body text-label-md text-light-on-surface-variant">
                <span>Status:</span>
                <select
                  value={bulkStatus}
                  onChange={(e) => setBulkStatus(e.target.value)}
                  className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant px-gutter-sm py-1 font-body text-body-sm"
                >
                  <option value="Due">Due</option>
                  <option value="Overdue">Overdue</option>
                  <option value="Paid">Paid</option>
                </select>
              </label>
            </div>
            <div className="flex items-center gap-gutter-sm">
              <button
                type="button"
                onClick={() => setBulkOpen(false)}
                className="px-gutter-md py-gutter-xs rounded-full font-body text-label-md text-light-on-surface-variant cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isMutating}
                className="px-gutter-lg py-gutter-xs rounded-full bg-light-primary text-light-on-primary font-body text-label-md cursor-pointer disabled:opacity-60"
              >
                Generate challans
              </button>
            </div>
          </div>
        </form>
      )}

      {/* 3-Card Collection Summary */}
      {isViewer ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md items-stretch">
          <article className="bg-light-primary text-light-on-primary rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-sm">
            <span className="font-body text-label-md text-light-on-primary-container">
              Total paid
            </span>
            <p className="font-display text-display-lg text-light-on-primary tabular-nums">
              {formatINR(personalPaidTotal)}
            </p>
            <span className="font-body text-body-sm text-light-on-primary-container">
              Verified Term II receipts
            </span>
          </article>

          <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-sm">
            <span className="font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Balance due
            </span>
            <p className="font-display text-display-lg text-light-secondary dark:text-dark-secondary tabular-nums">
              {formatINR(personalDueTotal)}
            </p>
            <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              {personalOpenCount} open challan{personalOpenCount === 1 ? '' : 's'}
            </span>
          </article>

          <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-sm">
            <span className="font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Challans issued
            </span>
            <p className="font-display text-display-lg text-light-on-surface dark:text-dark-on-surface tabular-nums">
              {invoices.length}
            </p>
            <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {activeSchool?.shortName} · Term II
            </span>
          </article>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md items-stretch">
          <article className="bg-light-primary text-light-on-primary rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-sm">
            <span className="font-body text-label-md text-light-on-primary-container">
              Collected this term
            </span>
            <p className="font-display text-display-lg text-light-on-primary tabular-nums">
              {formatINR(metrics.collectedAmount)}
            </p>
            <span className="font-body text-body-sm text-light-on-primary-container tabular-nums">
              {metrics.feesPct}% of {formatINR(metrics.targetAmount)} target
            </span>
          </article>

          <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-sm">
            <span className="font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Outstanding balance
            </span>
            <p className="font-display text-display-lg text-light-secondary dark:text-dark-secondary tabular-nums">
              {formatINR(metrics.outstandingAmount)}
            </p>
            <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              {metrics.overdueCount} open fee challan{metrics.overdueCount === 1 ? '' : 's'}
            </span>
          </article>

          <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-sm">
            <span className="font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Scholarships &amp; RTE aid
            </span>
            <p className="font-display text-display-lg text-light-on-surface dark:text-dark-on-surface tabular-nums">
              {formatINR(metrics.scholarshipsAmount)}
            </p>
            <span className="font-body text-body-sm text-success">
              Applied across {metrics.scholarshipsFamilies} families
            </span>
          </article>
        </div>
      )}

      {/* Payment Mode Reconciliation (Staff Only) */}
      {!isViewer && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-gutter-sm">
          {PAYMENT_MODES.map((mode) => (
            <div
              key={mode}
              className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-md"
            >
              <span className="font-mono text-mono-sm text-light-on-surface-variant">
                {mode.toUpperCase()}
              </span>
              <p className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface tabular-nums">
                {formatINR(modeTotals[mode] || 0)}
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Status Filter Tabs */}
      <div className="flex flex-wrap items-center gap-gutter-xs" role="tablist" aria-label="Filter invoices by status">
        {STATUS_FILTERS.map((tab) => (
          <button
            key={tab}
            type="button"
            role="tab"
            aria-selected={statusFilter === tab}
            onClick={() => setStatusFilter(tab)}
            className={`px-gutter-md py-1 rounded-full font-body text-label-md cursor-pointer transition-colors ${
              statusFilter === tab
                ? 'bg-light-primary text-light-on-primary'
                : 'bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant text-light-on-surface-variant'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* Invoices Table */}
      <section
        aria-label="Term II invoices"
        className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg overflow-hidden"
      >
        {filteredInvoices.length === 0 ? (
          <div className="p-gutter-xl text-center">
            <p className="font-body text-body-md text-light-on-surface-variant">
              {statusFilter !== 'All'
                ? `No invoices matching "${statusFilter}".`
                : isViewer
                  ? 'No fee challans or receipts recorded for your account this term.'
                  : `No fee challans issued yet for ${activeSchool?.name}. Click “New challan” to create one.`}
            </p>
          </div>
        ) : (
          <>
          <div className="md:hidden divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
            {filteredInvoices.map((inv) => (
              <article key={inv.id} className="p-gutter-md flex flex-col gap-gutter-sm">
                <div className="flex items-start justify-between gap-gutter-sm">
                  <div className="min-w-0">
                    <p className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface break-words">
                      {inv.studentName} · {inv.invoiceCode}
                    </p>
                    <p className="font-mono text-mono-sm text-light-on-surface-variant">
                      {inv.feeHead || 'Tuition Fee'}
                      {inv.dueDate ? ` · Due ${inv.dueDate}` : ''}
                    </p>
                    <p className="font-body text-body-sm text-light-on-surface-variant mt-0.5 break-all">
                      {inv.paymentRef ? `Ref: ${inv.paymentRef}` : inv.campusName}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface tabular-nums">
                      {formatINR(inv.amount)}.00
                    </span>
                    <InvoiceStatusBadge status={inv.status} />
                  </div>
                </div>
                {inv.rejectionReason && inv.status !== 'Paid' && (
                  <p className="font-body text-body-sm text-light-error">
                    Payment rejected: {inv.rejectionReason}
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-gutter-xs pt-1">
                  {inv.status === 'Paid' ? (
                    <button
                      type="button"
                      onClick={() => setReceiptInvoice(inv)}
                      className="px-gutter-md py-gutter-xs rounded-full bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface font-body text-label-md cursor-pointer"
                    >
                      {inv.receiptNo || 'Receipt'}
                    </button>
                  ) : isViewer ? (
                    inv.status === 'Pending Verification' ? (
                      <div className="flex flex-wrap items-center gap-gutter-xs">
                        <span className="font-mono text-mono-sm text-light-primary">
                          Under review · awaiting Accounts
                        </span>
                        <button
                          type="button"
                          onClick={() => setAckInvoice(inv)}
                          className="px-gutter-sm py-0.5 rounded-full bg-warning-container text-on-warning-container font-body text-label-md cursor-pointer shrink-0"
                        >
                          Acknowledgment
                        </button>
                      </div>
                    ) : !isParentPayer ? (
                      <span className="font-body text-body-sm text-light-on-surface-variant">
                        Paid by parent/guardian
                      </span>
                    ) : (
                      <div className="flex flex-wrap items-center gap-gutter-xs w-full">
                        <RazorpayPayButton
                          invoice={inv}
                          onPaid={(paidInv) => setReceiptInvoice(paidInv)}
                        /> {/* [PAYMENTS_MODULE] */}
                        <input
                          type="text"
                          value={utrDrafts[inv.id] || ''}
                          onChange={(e) =>
                            setUtrDrafts((prev) => ({ ...prev, [inv.id]: e.target.value }))
                          }
                          placeholder="UTR Ref #"
                          className="flex-1 min-w-0 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant px-2 py-1 font-mono text-mono-sm"
                        />
                        <button
                          type="button"
                          disabled={isMutating}
                          onClick={() => handleUtrSubmit(inv.id)}
                          className="px-gutter-md py-1 rounded-full bg-light-primary text-light-on-primary font-body text-label-md cursor-pointer shrink-0 disabled:opacity-60"
                        >
                          Submit
                        </button>
                      </div>
                    )
                  ) : (
                    <>
                      {inv.status === 'Pending Verification' && inv.paymentMode === 'Razorpay' ? (
                        <span className="rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant px-2 py-1 font-mono text-mono-sm text-light-on-surface-variant">
                          Razorpay
                        </span>
                      ) : (
                        <select
                          aria-label={`Payment mode for ${inv.invoiceCode}`}
                          value={paymentModeDrafts[inv.id] || 'UPI'}
                          onChange={(e) =>
                            setPaymentModeDrafts((prev) => ({
                              ...prev,
                              [inv.id]: e.target.value,
                            }))
                          }
                          className="rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant px-2 py-1 font-body text-label-md"
                        >
                          {PAYMENT_MODES.map((m) => (
                            <option key={m} value={m}>
                              {m}
                            </option>
                          ))}
                        </select>
                      )}
                      {inv.status !== 'Pending Verification' &&
                        (inv.reminded ? (
                          <span className="px-gutter-sm py-gutter-xs rounded-full bg-success-container text-on-success-container font-body text-label-md">
                            Sent
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => sendInvoiceReminder(inv.id)}
                            className="px-gutter-md py-gutter-xs rounded-full bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface font-body text-label-md cursor-pointer"
                          >
                            Remind
                          </button>
                        ))}
                      <button
                        type="button"
                        disabled={isMutating}
                        onClick={() =>
                          inv.status === 'Pending Verification'
                            ? approveInvoicePayment(
                                inv.id,
                                inv.paymentMode === 'Razorpay'
                                  ? 'Razorpay'
                                  : paymentModeDrafts[inv.id] || 'UPI'
                              )
                            : markInvoicePaid(inv.id, paymentModeDrafts[inv.id] || 'UPI')
                        }
                        className="px-gutter-sm py-gutter-xs rounded-full bg-light-primary text-light-on-primary font-body text-label-md cursor-pointer disabled:opacity-50"
                      >
                        {inv.status === 'Pending Verification' ? 'Approve & post' : 'Mark paid'}
                      </button>
                      {inv.status === 'Pending Verification' && (
                        <div className="flex items-center gap-gutter-xs w-full mt-1">
                          <input
                            type="text"
                            value={rejectDrafts[inv.id] || ''}
                            onChange={(e) =>
                              setRejectDrafts((p) => ({ ...p, [inv.id]: e.target.value }))
                            }
                            placeholder="Reject reason"
                            aria-label={`Rejection reason for ${inv.invoiceCode}`}
                            className="flex-1 min-w-0 rounded-md bg-light-surface-container-low border border-light-outline-variant px-2 py-1 font-body text-body-sm"
                          />
                          <button
                            type="button"
                            disabled={isMutating}
                            onClick={async () => {
                              await rejectInvoiceUtr(
                                inv.id,
                                (rejectDrafts[inv.id] || '').trim() ||
                                  'UTR could not be matched with bank statement.'
                              );
                              setRejectDrafts((p) => ({ ...p, [inv.id]: '' }));
                            }}
                            className="px-gutter-sm py-gutter-xs rounded-full border border-light-error-container text-light-error font-body text-label-md cursor-pointer shrink-0"
                          >
                            Reject
                          </button>
                        </div>
                      )}
                      <button
                        type="button"
                        disabled={isMutating}
                        onClick={() => deleteInvoice(inv.id)}
                        className="px-gutter-sm py-gutter-xs rounded-full border border-light-error-container text-light-error font-body text-label-md cursor-pointer disabled:opacity-50"
                      >
                        Delete
                      </button>
                    </>
                  )}
                </div>
              </article>
            ))}
          </div>
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-high">
                  <th
                    scope="col"
                    className="px-gutter-lg py-gutter-sm text-light-on-surface-variant dark:text-dark-on-surface-variant font-body text-label-md"
                  >
                    Student &amp; invoice
                  </th>
                  <th
                    scope="col"
                    className="px-gutter-lg py-gutter-sm text-light-on-surface-variant dark:text-dark-on-surface-variant font-body text-label-md"
                  >
                    School
                  </th>
                  <th
                    scope="col"
                    className="px-gutter-lg py-gutter-sm text-light-on-surface-variant dark:text-dark-on-surface-variant font-body text-label-md"
                  >
                    Amount
                  </th>
                  <th
                    scope="col"
                    className="px-gutter-lg py-gutter-sm text-light-on-surface-variant dark:text-dark-on-surface-variant font-body text-label-md"
                  >
                    Status
                  </th>
                  <th
                    scope="col"
                    className="px-gutter-lg py-gutter-sm text-light-on-surface-variant dark:text-dark-on-surface-variant font-body text-label-md text-right"
                  >
                    {isViewer ? 'Receipt' : 'Action'}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                {filteredInvoices.map((inv) => (
                  <tr key={inv.id}>
                    <td className="px-gutter-lg py-gutter-md whitespace-nowrap">
                      <span className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface block">
                        {inv.studentName} · {inv.invoiceCode}
                      </span>
                      <span className="font-mono text-mono-sm text-light-on-surface-variant">
                        {inv.feeHead || 'Tuition Fee'}
                        {inv.dueDate ? ` · Due ${inv.dueDate}` : ''}
                      </span>
                      {inv.rejectionReason && inv.status !== 'Paid' && (
                        <span className="block font-body text-body-sm text-light-error mt-0.5 max-w-[260px] whitespace-normal">
                          Payment rejected: {inv.rejectionReason}
                        </span>
                      )}
                    </td>
                    <td className="px-gutter-lg py-gutter-md whitespace-nowrap">
                      <span className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {inv.paymentRef ? `Ref: ${inv.paymentRef}` : inv.campusName}
                      </span>
                    </td>
                    <td className="px-gutter-lg py-gutter-md whitespace-nowrap">
                      <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface tabular-nums">
                        {formatINR(inv.amount)}.00
                      </span>
                    </td>
                    <td className="px-gutter-lg py-gutter-md whitespace-nowrap">
                      <InvoiceStatusBadge status={inv.status} />
                    </td>
                    <td className="px-gutter-lg py-gutter-md text-right whitespace-nowrap">
                      {inv.status === 'Paid' ? (
                        <button
                          type="button"
                          onClick={() => setReceiptInvoice(inv)}
                          className="px-gutter-md py-gutter-xs rounded-full bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface font-body text-label-md cursor-pointer"
                        >
                          {inv.receiptNo || 'Receipt'}
                        </button>
                      ) : isViewer ? (
                        inv.status === 'Pending Verification' ? (
                          <button
                            type="button"
                            onClick={() => setAckInvoice(inv)}
                            className="px-gutter-md py-1 rounded-full bg-warning-container text-on-warning-container font-body text-label-md cursor-pointer"
                          >
                            Acknowledgment
                          </button>
                        ) : !isParentPayer ? (
                          <span className="font-body text-body-sm text-light-on-surface-variant">
                            Paid by parent/guardian
                          </span>
                        ) : (
                          <div className="inline-flex items-center gap-gutter-xs">
                            <RazorpayPayButton
                              invoice={inv}
                              onPaid={(paidInv) => setReceiptInvoice(paidInv)}
                            /> {/* [PAYMENTS_MODULE] */}
                            <input
                              type="text"
                              value={utrDrafts[inv.id] || ''}
                              onChange={(e) =>
                                setUtrDrafts((prev) => ({ ...prev, [inv.id]: e.target.value }))
                              }
                              placeholder="UTR Ref #"
                              className="w-28 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant px-2 py-1 font-mono text-mono-sm"
                            />
                            <button
                              type="button"
                              disabled={isMutating}
                              onClick={() => handleUtrSubmit(inv.id)}
                              className="px-gutter-sm py-1 rounded-full bg-light-primary text-light-on-primary font-body text-label-md cursor-pointer disabled:opacity-60"
                            >
                              Submit
                            </button>
                          </div>
                        )
                      ) : (
                        <div className="inline-flex items-center gap-gutter-xs">
                          {inv.status === 'Pending Verification' && inv.paymentMode === 'Razorpay' ? (
                            <span className="rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant px-2 py-1 font-mono text-mono-sm text-light-on-surface-variant">
                              Razorpay
                            </span>
                          ) : (
                            <select
                              aria-label={`Payment mode for ${inv.invoiceCode}`}
                              value={paymentModeDrafts[inv.id] || 'UPI'}
                              onChange={(e) =>
                                setPaymentModeDrafts((prev) => ({
                                  ...prev,
                                  [inv.id]: e.target.value,
                                }))
                              }
                              className="rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant px-2 py-1 font-body text-label-md"
                            >
                              {PAYMENT_MODES.map((m) => (
                                <option key={m} value={m}>
                                  {m}
                                </option>
                              ))}
                            </select>
                          )}
                          {inv.status !== 'Pending Verification' &&
                            (inv.reminded ? (
                              <span className="px-gutter-sm py-gutter-xs rounded-full bg-success-container text-on-success-container font-body text-label-md">
                                Sent
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => sendInvoiceReminder(inv.id)}
                                className="px-gutter-md py-gutter-xs rounded-full bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface font-body text-label-md cursor-pointer hover:bg-light-surface-variant transition-colors"
                              >
                                Remind
                              </button>
                            ))}
                          <button
                            type="button"
                            disabled={isMutating}
                            onClick={() =>
                              inv.status === 'Pending Verification'
                                ? approveInvoicePayment(
                                    inv.id,
                                    inv.paymentMode === 'Razorpay'
                                      ? 'Razorpay'
                                      : paymentModeDrafts[inv.id] || 'UPI'
                                  )
                                : markInvoicePaid(inv.id, paymentModeDrafts[inv.id] || 'UPI')
                            }
                            className="px-gutter-sm py-gutter-xs rounded-full bg-light-primary text-light-on-primary font-body text-label-md cursor-pointer hover:opacity-90 disabled:opacity-50"
                          >
                            {inv.status === 'Pending Verification' ? 'Approve & post' : 'Mark paid'}
                          </button>
                          {inv.status === 'Pending Verification' && (
                            <>
                              <input
                                type="text"
                                value={rejectDrafts[inv.id] || ''}
                                onChange={(e) =>
                                  setRejectDrafts((p) => ({ ...p, [inv.id]: e.target.value }))
                                }
                                placeholder="Reject reason"
                                aria-label={`Rejection reason for ${inv.invoiceCode}`}
                                className="w-28 rounded-md bg-light-surface-container-low border border-light-outline-variant px-2 py-1 font-body text-body-sm"
                              />
                              <button
                                type="button"
                                disabled={isMutating}
                                onClick={async () => {
                                  await rejectInvoiceUtr(
                                    inv.id,
                                    (rejectDrafts[inv.id] || '').trim() ||
                                      'UTR could not be matched with bank statement.'
                                  );
                                  setRejectDrafts((p) => ({ ...p, [inv.id]: '' }));
                                }}
                                className="px-gutter-sm py-gutter-xs rounded-full border border-light-error-container text-light-error font-body text-label-md cursor-pointer"
                              >
                                Reject
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            disabled={isMutating}
                            onClick={() => deleteInvoice(inv.id)}
                            className="px-gutter-sm py-gutter-xs rounded-full border border-light-error-container text-light-error font-body text-label-md cursor-pointer disabled:opacity-50"
                          >
                            Delete
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </section>

      <ReceiptModal
        invoice={receiptInvoice}
        school={activeSchool}
        onClose={() => setReceiptInvoice(null)}
      />
      <AcknowledgmentModal
        invoice={ackInvoice}
        school={activeSchool}
        onClose={() => setAckInvoice(null)}
      />
    </main>
  );
}

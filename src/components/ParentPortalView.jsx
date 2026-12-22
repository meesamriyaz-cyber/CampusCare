import React, { useState } from 'react';
import { formatINR, getSchoolRoleProfiles } from '../data/campusData';
import { useCampus } from '../context/CampusContext';
import {
  AcknowledgmentModal,
  InvoiceStatusBadge,
  LeaveStatusBadge,
  NoticesFeed,
  ReceiptModal,
} from './workspaces/SharedWorkflowPanels';
import { RazorpayPayButton } from '../modules/payments'; // [PAYMENTS_MODULE]

export function ParentPortalView() {
  const {
    activeSchool,
    currentUser,
    students,
    invoices,
    assignments,
    leaveRequests,
    notices,
    settings,
    parentLabFeePaid,
    parentSlipSigned,
    isMutating,
    payParentLabFee,
    signParentSlip,
    submitInvoiceUtr,
    createLeaveRequest,
    withdrawLeaveRequest,
    setView,
  } = useCampus();

  const [selectedIdx, setSelectedIdx] = useState(0);
  const [passOpen, setPassOpen] = useState(false);
  const [utrDrafts, setUtrDrafts] = useState({});
  const [receiptInvoice, setReceiptInvoice] = useState(null);
  const [ackInvoice, setAckInvoice] = useState(null);

  // Leave / early pickup form
  const [leaveCategory, setLeaveCategory] = useState('Early Pickup');
  const [leaveDateRange, setLeaveDateRange] = useState('');
  const [leaveReason, setLeaveReason] = useState('');

  const parentProfile = getSchoolRoleProfiles(activeSchool).parent;
  const parentName = currentUser?.name || parentProfile.name;
  const firstWord = parentName
    .replace(/^(Dr\.|Mr\.|Mrs\.|Ms\.|Prof\.)\s+/i, '')
    .split(/\s+/)[0];
  const greetingName = currentUser?.name
    ? `Assalam-o-Alaikum, ${parentName.match(/^(Dr\.|Mr\.|Mrs\.|Ms\.|Prof\.)\s+/i)?.[0] || ''}${firstWord}`
    : parentProfile.greetingName;
  const child = students[selectedIdx] || students[0];
  const childExcursionPaid = child
    ? Boolean(child.excursionFeePaid)
    : Boolean(parentLabFeePaid);
  const childExcursionPaidAt = child?.excursionFeePaidAt || '';
  const childSlipSigned = child
    ? Boolean(child.excursionSlipSigned)
    : Boolean(parentSlipSigned);
  const childSlipSignedAt = child?.excursionSlipSignedAt || '';

  const childInvoices = child
    ? invoices.filter(
        (inv) =>
          inv.studentId === child.id ||
          String(inv.studentName || '').toLowerCase() === child.name.toLowerCase()
      )
    : invoices;

  const excursionInvoice =
    childInvoices.find((inv) =>
      /excursion|science practical/i.test(String(inv.feeHead || ''))
    ) || null;
  const excursionPaidVerified =
    excursionInvoice?.status === 'Paid' ||
    (!excursionInvoice && Boolean(child ? child.excursionFeePaid : parentLabFeePaid));
  const excursionPendingVerify = excursionInvoice?.status === 'Pending Verification';

  const childLeaves = child
    ? leaveRequests.filter((lv) => lv.studentId === child.id)
    : leaveRequests;

  const openActionsCount =
    (excursionPaidVerified ? 0 : 1) +
    (childSlipSigned ? 0 : 1) +
    childInvoices.filter(
      (i) => i.status === 'Overdue' || String(i.status || '').startsWith('Due')
    ).length;

  const handleUtrSubmit = async (e, invoiceId) => {
    e.preventDefault();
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

  const handleSubmitLeave = async (e) => {
    e.preventDefault();
    if (!child || !leaveDateRange.trim() || !leaveReason.trim()) return;
    try {
      await createLeaveRequest({
        studentId: child.id,
        category: leaveCategory,
        dateRange: leaveDateRange.trim(),
        reason: leaveReason.trim(),
      });
      setLeaveDateRange('');
      setLeaveReason('');
    } catch {
      // toast handled by mutation
    }
  };

  const updates = child
    ? [
        {
          icon: 'check_circle',
          iconTone: 'success',
          title: `Check-in status: ${child.statusBadgeText}`,
          subtitle: `${activeSchool?.name} · ${child.attendanceHistory?.[0]?.detail || 'Verified at morning gate'}`,
        },
        {
          icon: 'directions_bus',
          iconTone: 'primary',
          title: `Transport: ${child.busRoute}`,
          subtitle: child.afternoonBus || 'Afternoon dispersal at 3:30 PM',
        },
        {
          icon: 'chat_bubble',
          iconTone: 'secondary',
          title: `${child.advisor} · Advisor note`,
          subtitle: child.advisorNotes?.[0] || child.careNote || 'All term progress indicators on track.',
        },
      ]
    : [
        {
          icon: 'school',
          iconTone: 'primary',
          title: `${activeSchool?.name} Parent Desk`,
          subtitle: 'Contact School Admin to link your child’s admission ID to this parent account.',
        },
      ];

  return (
    <main className="flex-1 max-w-[1040px] w-full mx-auto px-gutter-md md:px-gutter-xl py-gutter-md md:py-gutter-xl flex flex-col gap-gutter-md md:gap-gutter-lg">
      {/* Greeting (shows sibling tabs ONLY if this parent account has multiple linked children) */}
      <div className="flex flex-col gap-gutter-sm">
        <div className="flex items-center justify-between gap-gutter-sm flex-wrap">
          <h1 className="font-display text-display-lg-mobile md:text-display-lg text-light-on-surface dark:text-dark-on-surface">
            {greetingName}
          </h1>
          <div className="flex items-center gap-gutter-sm flex-wrap">
            <button
              type="button"
              onClick={() => setView('messages')}
              className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant text-light-on-surface dark:text-dark-on-surface font-body text-label-md cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                chat
              </span>
              <span>Message school</span>
            </button>
            <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0">
              {activeSchool?.shortName?.toUpperCase()} · PARENT PORTAL
            </span>
          </div>
        </div>

        {students.length > 1 && (
          <div role="tablist" aria-label="My children" className="flex items-center gap-gutter-xs overflow-x-auto">
            {students.map((s, idx) => {
              const active = selectedIdx === idx;
              return (
                <button
                  key={s.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedIdx(idx)}
                  className={`px-gutter-md py-gutter-xs rounded-full font-body text-label-md transition-colors duration-state-change cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-light-primary text-light-on-primary'
                      : 'bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant'
                  }`}
                >
                  {s.name.split(' ')[0]} · {s.grade}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Live Status & Pickup Hero Card */}
      <article className="bg-light-primary text-light-on-primary rounded-xl p-gutter-lg flex flex-col gap-gutter-md">
        <div className="flex items-start justify-between gap-gutter-sm">
          <div className="flex flex-col gap-gutter-xs">
            <span className="font-body text-label-md text-light-on-primary-container">
              {child ? `${child.statusBadgeText} · ${activeSchool?.name}` : activeSchool?.name}
            </span>
            <p className="font-headline text-headline-md text-light-on-primary">
              {child?.courses?.[0]?.course || 'Term II Homeroom Session'}
            </p>
            <p className="font-body text-body-sm text-light-on-primary-container tabular-nums">
              {child ? `${child.busRoute} · ${child.afternoonBus}` : `${activeSchool?.district} · ${activeSchool?.board}`}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setPassOpen((o) => !o)}
            className="px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-lowest text-light-primary shrink-0 font-body text-label-md cursor-pointer"
          >
            {passOpen ? 'Hide pass' : 'Pickup pass'}
          </button>
        </div>

        {passOpen && (
          settings?.digitalGatePass === false ? (
            <div className="bg-light-primary-container rounded-lg p-gutter-md flex items-center gap-gutter-sm">
              <span className="material-symbols-outlined text-[20px] text-light-on-primary-container" aria-hidden="true">
                pause_circle
              </span>
              <div className="flex flex-col">
                <span className="font-body text-label-md text-light-on-primary">
                  Digital QR Gate Passes paused by School Admin
                </span>
                <span className="font-body text-body-sm text-light-on-primary-container">
                  Use manual visitor sign-out at {activeSchool?.shortName} main gate or contact the office.
                </span>
              </div>
            </div>
          ) : (
            <div className="bg-light-primary-container rounded-lg p-gutter-md flex items-center justify-between gap-gutter-md">
              <div className="flex flex-col gap-gutter-xs">
                <span className="font-body text-label-md text-light-on-primary-container">
                  Gate release code ({activeSchool?.code || 'SC'})
                </span>
                <p className="font-mono text-headline-lg text-light-on-primary tabular-nums">
                  {child ? `${child.id}-482` : '482-910'}
                </p>
                <span className="font-body text-body-sm text-light-on-primary-container">
                  Valid today until 4:30 PM at {activeSchool?.shortName}
                </span>
              </div>
              <div
                className="w-16 h-16 rounded-md bg-light-surface-container-lowest p-1.5 flex items-center justify-center shrink-0"
                aria-hidden="true"
              >
                <svg viewBox="0 0 36 36" className="w-full h-full text-light-primary">
                  <rect x="2" y="2" width="10" height="10" rx="1.5" fill="currentColor" />
                  <rect x="5" y="5" width="4" height="4" fill="#FFFFFF" />
                  <rect x="24" y="2" width="10" height="10" rx="1.5" fill="currentColor" />
                  <rect x="27" y="5" width="4" height="4" fill="#FFFFFF" />
                  <rect x="2" y="24" width="10" height="10" rx="1.5" fill="currentColor" />
                  <rect x="5" y="27" width="4" height="4" fill="#FFFFFF" />
                  <rect x="16" y="4" width="4" height="4" fill="currentColor" />
                  <rect x="16" y="12" width="4" height="8" fill="currentColor" />
                  <rect x="4" y="16" width="8" height="4" fill="currentColor" />
                  <rect x="24" y="16" width="10" height="4" fill="currentColor" />
                  <rect x="16" y="24" width="4" height="10" fill="currentColor" />
                  <rect x="24" y="24" width="4" height="4" fill="currentColor" />
                  <rect x="30" y="28" width="4" height="6" fill="currentColor" />
                </svg>
              </div>
            </div>
          )
        )}
      </article>

      {/* Quick-Care Bento Strip */}
      <div className="grid grid-cols-3 gap-gutter-sm">
        <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-md flex flex-col gap-gutter-xs">
          <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Attendance
          </span>
          <p className="font-headline text-headline-md md:text-headline-lg text-success tabular-nums">
            {child?.termAttendance || '100%'}
          </p>
          <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {child?.statusToday || 'Active'}
          </span>
        </article>

        <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-md flex flex-col gap-gutter-xs">
          <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Excursion fee
          </span>
          <p
            className={`font-headline text-headline-md md:text-headline-lg tabular-nums ${
              excursionPaidVerified
                ? 'text-success'
                : excursionPendingVerify
                  ? 'text-light-primary dark:text-dark-primary'
                  : 'text-light-secondary dark:text-dark-secondary'
            }`}
          >
            {excursionPaidVerified ? '₹0' : '₹1,450'}
          </p>
          <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {excursionPaidVerified
              ? `Verified Paid${childExcursionPaidAt ? ` · ${childExcursionPaidAt}` : ''}`
              : excursionPendingVerify
                ? 'Under review · Accounts'
                : excursionInvoice
                  ? `Challan ${excursionInvoice.invoiceCode} · Due`
                  : 'Challan not issued yet'}
          </span>
        </article>

        <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-md flex flex-col gap-gutter-xs">
          <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            MI Room &amp; Care
          </span>
          <p className="font-headline text-headline-md md:text-headline-lg text-light-on-surface dark:text-dark-on-surface tabular-nums">
            {child?.clinicStatus || 'Clear'}
          </p>
          <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {child?.allergies || 'None reported'}
          </span>
        </article>
      </div>

      {/* Two-Column Action + Updates */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
        <section
          aria-label="Pending actions"
          className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-md md:p-gutter-lg flex flex-col gap-gutter-sm"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
              Action needed
            </h2>
            <span
              className={`font-mono text-mono-sm tabular-nums ${
                openActionsCount === 0
                  ? 'text-success'
                  : 'text-light-secondary dark:text-dark-secondary'
              }`}
            >
              {openActionsCount === 0 ? 'ALL CLEAR' : `${openActionsCount} OPEN`}
            </span>
          </div>

          <div className="flex flex-col divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
            <div className="py-gutter-sm flex items-center justify-between gap-gutter-sm flex-wrap">
              <div className="min-w-0">
                <p className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface">
                  Science practical &amp; excursion fee
                </p>
                <p className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                  {excursionPaidVerified
                    ? `Verified Paid${childExcursionPaidAt ? ` · ${childExcursionPaidAt}` : ''} · Receipt issued`
                    : excursionPendingVerify
                      ? `UTR submitted (${excursionInvoice?.paymentRef || ''}) · Awaiting Accounts verification`
                      : excursionInvoice
                        ? `Challan ${excursionInvoice.invoiceCode} issued · Pay online or submit UTR below`
                        : '₹1,450.00 · Request challan to pay via Razorpay or UTR'}
                </p>
              </div>
              {excursionPaidVerified ? (
                <button
                  type="button"
                  onClick={() => excursionInvoice && setReceiptInvoice(excursionInvoice)}
                  className="px-gutter-sm py-gutter-xs rounded-full bg-success-container text-on-success-container font-body text-label-md shrink-0 cursor-pointer"
                >
                  Paid
                </button>
              ) : excursionPendingVerify ? (
                <button
                  type="button"
                  onClick={() => excursionInvoice && setAckInvoice(excursionInvoice)}
                  className="px-gutter-sm py-gutter-xs rounded-full bg-warning-container text-on-warning-container font-body text-label-md shrink-0 cursor-pointer"
                >
                  Acknowledgment
                </button>
              ) : excursionInvoice ? (
                <div className="flex items-center gap-gutter-xs shrink-0">
                  <RazorpayPayButton
                    invoice={excursionInvoice}
                    onPaid={(paidInv) => setReceiptInvoice(paidInv)}
                  />
                  <button
                    type="button"
                    onClick={() => setView('fees')}
                    className="px-gutter-md py-gutter-xs rounded-full bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface font-body text-label-md cursor-pointer"
                  >
                    Open Fees
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={!child || isMutating}
                  onClick={() => payParentLabFee(child?.id)}
                  className="px-gutter-md py-gutter-xs rounded-full bg-light-primary text-light-on-primary shrink-0 font-body text-label-md cursor-pointer disabled:opacity-60"
                >
                  Request challan · ₹1,450
                </button>
              )}
            </div>

            <div className="pt-gutter-sm flex items-center justify-between gap-gutter-sm">
              <div className="min-w-0">
                <p className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface">
                  Dachigam botanical excursion slip
                </p>
                <p className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                  {childSlipSigned
                    ? `Signed${childSlipSignedAt ? ` · ${childSlipSignedAt}` : ''} · Cleared for boarding`
                    : `${activeSchool?.shortName} Bus · Parent consent`}
                </p>
              </div>
              {childSlipSigned ? (
                <span className="px-gutter-sm py-gutter-xs rounded-full bg-success-container text-on-success-container font-body text-label-md shrink-0">
                  Signed
                </span>
              ) : (
                <button
                  type="button"
                  disabled={!child || isMutating}
                  onClick={() => signParentSlip(child?.id)}
                  className="px-gutter-md py-gutter-xs rounded-full bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface shrink-0 font-body text-label-md cursor-pointer disabled:opacity-60"
                >
                  Sign slip
                </button>
              )}
            </div>
          </div>
        </section>

        <section
          aria-label="School updates"
          className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-md md:p-gutter-lg flex flex-col gap-gutter-sm"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
              Today&apos;s updates
            </h2>
            <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              LIVE
            </span>
          </div>

          <div className="flex flex-col divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
            {updates.map((u, idx) => (
              <div
                key={idx}
                className={`${idx === 0 ? 'pb-gutter-sm' : idx === updates.length - 1 ? 'pt-gutter-sm' : 'py-gutter-sm'} flex items-start gap-gutter-sm`}
              >
                <span
                  className={`material-symbols-outlined text-[18px] mt-0.5 shrink-0 ${
                    u.iconTone === 'success'
                      ? 'text-success'
                      : u.iconTone === 'primary'
                        ? 'text-light-primary dark:text-dark-primary'
                        : 'text-light-secondary dark:text-dark-secondary'
                  }`}
                  aria-hidden="true"
                >
                  {u.icon}
                </span>
                <div className="flex-1 min-w-0">
                  <p className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface">
                    {u.title}
                  </p>
                  <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                    {u.subtitle}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Child Academic Progress Strip & Gate Attendance History */}
      {child && (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-gutter-md items-start">
          <section
            aria-label="Subject progress summary"
            className="md:col-span-7 bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-sm"
          >
            <div className="flex items-center justify-between gap-gutter-sm">
              <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                {child.name.split(' ')[0]}&apos;s subjects &amp; grades
              </h2>
              <button
                type="button"
                onClick={() => setView('gradebook')}
                className="font-body text-label-md text-light-primary dark:text-dark-primary hover:underline cursor-pointer"
              >
                Full Report Card
              </button>
            </div>
            <div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
              {(child.courses || []).slice(0, 4).map((c) => (
                <div key={c.code} className="py-gutter-xs flex items-center justify-between gap-gutter-sm">
                  <div className="min-w-0">
                    <p className="font-body text-label-md text-light-on-surface dark:text-dark-on-surface truncate">
                      {c.course}
                    </p>
                    <p className="font-body text-body-sm text-light-on-surface-variant truncate">
                      {c.teacher} · {c.remark}
                    </p>
                  </div>
                  <div className="flex items-center gap-gutter-sm shrink-0">
                    <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                      {c.score}%
                    </span>
                    <span className="font-headline text-title-md text-light-primary dark:text-dark-primary">
                      {c.letter}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section
            aria-label="Recent gate attendance history"
            className="md:col-span-5 bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-sm"
          >
            <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
              Recent attendance log
            </h2>
            {(child.attendanceHistory || []).length === 0 ? (
              <p className="font-body text-body-sm text-light-on-surface-variant">
                No recent gate scans recorded.
              </p>
            ) : (
              <div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                {child.attendanceHistory.slice(0, 4).map((ev, idx) => (
                  <div key={idx} className="py-gutter-xs flex items-start justify-between gap-gutter-sm">
                    <div className="min-w-0">
                      <p className="font-body text-label-md text-light-on-surface dark:text-dark-on-surface truncate">
                        {ev.date}
                      </p>
                      <p className="font-body text-body-sm text-light-on-surface-variant truncate">
                        {ev.detail}
                      </p>
                    </div>
                    <span
                      className={`px-gutter-sm py-0.5 rounded-full font-body text-label-md shrink-0 ${
                        ev.status === 'Present'
                          ? 'bg-success-container text-on-success-container'
                          : 'bg-warning-container text-on-warning-container'
                      }`}
                    >
                      {ev.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Tuition Challans & UTR Submission */}
      <section
        aria-label="Tuition challans and fee receipts"
        className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md"
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
              Tuition challans &amp; receipts
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Submit your UPI / NEFT UTR reference after payment; accounts desk verifies and issues your official receipt
            </p>
          </div>
          <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums shrink-0">
            {childInvoices.length} CHALLAN{childInvoices.length === 1 ? '' : 'S'}
          </span>
        </div>

        {childInvoices.length === 0 ? (
          <p className="py-gutter-sm font-body text-body-sm text-light-on-surface-variant">
            No fee challans issued for {child?.name || 'your child'} yet.
          </p>
        ) : (
          <div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
            {childInvoices.map((inv) => (
              <div key={inv.id} className="py-gutter-sm flex flex-col gap-gutter-xs">
                <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-gutter-xs">
                      <p className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface">
                        {inv.feeHead || 'Tuition Fee'} · {inv.invoiceCode}
                      </p>
                      <InvoiceStatusBadge status={inv.status} />
                    </div>
                    <p className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                      {formatINR(inv.amount)}.00
                      {inv.dueDate ? ` · Due ${inv.dueDate}` : ''}
                      {inv.paymentRef ? ` · UTR: ${inv.paymentRef}` : ''}
                    </p>
                  </div>
                  {inv.status === 'Paid' && (
                    <button
                      type="button"
                      onClick={() => setReceiptInvoice(inv)}
                      className="px-gutter-md py-1 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface font-body text-label-md cursor-pointer shrink-0"
                    >
                      View receipt
                    </button>
                  )}
                </div>

                {inv.rejectionReason && inv.status !== 'Paid' && (
                  <div className="rounded-md bg-light-error-container px-gutter-md py-gutter-xs font-body text-body-sm text-light-on-error-container">
                    <strong>Previous UTR rejected:</strong> {inv.rejectionReason}
                  </div>
                )}

                {inv.status === 'Pending Verification' && (
                  <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                    <p className="font-mono text-mono-sm text-light-primary">
                      Under review · awaiting Accounts verification
                    </p>
                    <button
                      type="button"
                      onClick={() => setAckInvoice(inv)}
                      className="px-gutter-md py-1 rounded-full bg-warning-container text-on-warning-container font-body text-label-md cursor-pointer shrink-0"
                    >
                      View acknowledgment
                    </button>
                  </div>
                )}

                {inv.status !== 'Paid' && inv.status !== 'Pending Verification' && (
                  <form
                    onSubmit={(e) => handleUtrSubmit(e, inv.id)}
                    className="flex flex-wrap items-center gap-gutter-sm pt-1"
                  >
                    <RazorpayPayButton
                      invoice={inv}
                      onPaid={(paidInv) => setReceiptInvoice(paidInv)}
                    /> {/* [PAYMENTS_MODULE] */}
                    <input
                      type="text"
                      required
                      value={utrDrafts[inv.id] || ''}
                      onChange={(e) =>
                        setUtrDrafts((prev) => ({ ...prev, [inv.id]: e.target.value }))
                      }
                      placeholder="Enter 12-digit UPI / bank UTR reference"
                      className="flex-1 min-w-0 w-full sm:w-auto sm:min-w-[220px] rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant px-gutter-md py-1.5 font-mono text-mono-sm"
                    />
                    <button
                      type="submit"
                      disabled={isMutating}
                      className="px-gutter-md py-1 rounded-full bg-light-primary text-light-on-primary font-body text-label-md cursor-pointer shrink-0 disabled:opacity-60"
                    >
                      Submit UTR
                    </button>
                  </form>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Child's Homework (Read-Only) + Early Pickup / Leave Request */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-gutter-md items-start">
        <section
          aria-label="Child homework tracker"
          className="md:col-span-6 bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md"
        >
          <div>
            <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
              {child ? `${child.name.split(' ')[0]}’s homework` : 'Homework tracker'}
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Read-only view of class assignments, submission status, and teacher grades
            </p>
          </div>
          {assignments.length === 0 ? (
            <p className="font-body text-body-sm text-light-on-surface-variant">
              No homework posted for this section right now.
            </p>
          ) : (
            <div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
              {assignments.map((asg) => {
                const sub = child
                  ? (asg.submissions || []).find((s) => s.studentId === child.id)
                  : null;
                return (
                  <div key={asg.id} className="py-gutter-sm flex flex-col gap-0.5">
                    <div className="flex flex-wrap items-center justify-between gap-gutter-xs">
                      <p className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface">
                        {asg.title}
                      </p>
                      <span
                        className={`px-gutter-sm py-0.5 rounded-full font-body text-label-md ${
                          sub?.status === 'Graded'
                            ? 'bg-success-container text-on-success-container'
                            : sub
                              ? 'bg-warning-container text-on-warning-container'
                              : 'bg-light-surface-container text-light-on-surface-variant'
                        }`}
                      >
                        {sub?.status === 'Graded'
                          ? `${sub.marks}/${asg.maxMarks}`
                          : sub
                            ? 'Submitted'
                            : 'Pending'}
                      </span>
                    </div>
                    <p className="font-mono text-mono-sm text-light-on-surface-variant">
                      {asg.subject} · Due {asg.dueDate}
                    </p>
                    {sub?.feedback && (
                      <p className="font-body text-body-sm text-light-primary dark:text-dark-primary">
                        Feedback: {sub.feedback}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section
          aria-label="Request early pickup or leave"
          className="md:col-span-6 bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md"
        >
          <div>
            <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
              Leave &amp; early-pickup request
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Notify the class teacher &amp; gate desk directly
            </p>
          </div>
          {child ? (
            <form onSubmit={handleSubmitLeave} className="flex flex-col gap-gutter-sm">
              <div className="grid grid-cols-2 gap-gutter-sm">
                <select
                  aria-label="Request type"
                  value={leaveCategory}
                  onChange={(e) => setLeaveCategory(e.target.value)}
                  className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant px-gutter-sm py-gutter-xs font-body text-body-sm"
                >
                  <option value="Early Pickup">Early Pickup</option>
                  <option value="Sick Leave">Sick Leave</option>
                  <option value="Family Leave">Family Leave</option>
                </select>
                <input
                  type="text"
                  required
                  value={leaveDateRange}
                  onChange={(e) => setLeaveDateRange(e.target.value)}
                  placeholder="e.g. Dec 20 · 1:30 PM"
                  className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant px-gutter-sm py-gutter-xs font-body text-body-sm"
                />
              </div>
              <textarea
                required
                rows={2}
                value={leaveReason}
                onChange={(e) => setLeaveReason(e.target.value)}
                placeholder="Reason and who will pick up from the gate..."
                className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant px-gutter-sm py-gutter-xs font-body text-body-sm resize-none"
              />
              <button
                type="submit"
                disabled={isMutating}
                className="self-end px-gutter-lg py-gutter-xs rounded-full bg-light-primary text-light-on-primary font-body text-label-md cursor-pointer disabled:opacity-60"
              >
                Send request
              </button>
            </form>
          ) : (
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Link a student profile first to submit leave requests.
            </p>
          )}

          {childLeaves.length > 0 && (
            <div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant pt-1 border-t border-light-outline-variant">
              {childLeaves.map((lv) => (
                <div key={lv.id} className="py-gutter-xs flex items-center justify-between gap-gutter-sm">
                  <div className="min-w-0">
                    <p className="font-body text-label-md text-light-on-surface dark:text-dark-on-surface truncate">
                      {lv.category} · {lv.dateRange}
                    </p>
                    <p className="font-body text-body-sm text-light-on-surface-variant truncate">
                      {lv.decisionNote || lv.reason}
                    </p>
                  </div>
                  <div className="flex items-center gap-gutter-xs shrink-0">
                    <LeaveStatusBadge status={lv.status} />
                    {lv.status === 'Pending' && (
                      <button
                        type="button"
                        disabled={isMutating}
                        onClick={() => withdrawLeaveRequest(lv.id)}
                        className="px-2 py-0.5 rounded-full border border-light-outline-variant text-light-on-surface-variant hover:text-light-error hover:border-light-error/40 font-body text-body-sm cursor-pointer disabled:opacity-50"
                      >
                        Withdraw
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* School Circulars & Notices for Parents */}
      <NoticesFeed
        title="School circulars & bus updates"
        subtitle={`Announcements for families at ${activeSchool?.shortName}`}
        notices={notices}
        canCompose={false}
      />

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

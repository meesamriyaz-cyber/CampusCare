import React, { useState } from 'react';
import { formatINR } from '../../data/campusData';
import { SchoolLogo } from '../SchoolLogo';

const AUDIENCE_LABELS = {
  all: 'Whole School',
  staff: 'Staff Only',
  students: 'Students',
  parents: 'Parents',
};

const SECTION_LABELS = {
  all: 'All Classes',
  '10b': 'Class X-B',
  '11a': 'Class XI-A',
};

export function LeaveStatusBadge({ status }) {
  const tone =
    status === 'Approved'
      ? 'bg-success-container text-on-success-container'
      : status === 'Declined'
        ? 'bg-light-error-container text-light-on-error-container'
        : 'bg-warning-container text-on-warning-container';
  return (
    <span className={`px-gutter-sm py-0.5 rounded-full font-body text-label-md shrink-0 ${tone}`}>
      {status}
    </span>
  );
}

export function InvoiceStatusBadge({ status }) {
  if (status === 'Paid') {
    return (
      <span className="px-gutter-sm py-0.5 rounded-full bg-success-container text-on-success-container font-body text-label-md shrink-0">
        Paid
      </span>
    );
  }
  if (status === 'Pending Verification') {
    return (
      <span className="px-gutter-sm py-0.5 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-primary dark:text-dark-primary font-body text-label-md shrink-0">
        Pending Verification
      </span>
    );
  }
  if (status === 'Overdue') {
    return (
      <span className="px-gutter-sm py-0.5 rounded-full bg-light-error-container text-light-on-error-container font-body text-label-md shrink-0">
        Overdue
      </span>
    );
  }
  return (
    <span className="px-gutter-sm py-0.5 rounded-full bg-warning-container text-on-warning-container font-body text-label-md shrink-0">
      {status || 'Due'}
    </span>
  );
}

export function NoticePriorityBadge({ priority }) {
  const tone =
    priority === 'Urgent'
      ? 'bg-light-error-container text-light-on-error-container'
      : priority === 'Holiday'
        ? 'bg-success-container text-on-success-container'
        : 'bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant';
  return (
    <span className={`px-gutter-sm py-0.5 rounded-full font-body text-label-md shrink-0 ${tone}`}>
      {priority || 'Normal'}
    </span>
  );
}

export function NoticesFeed({
  title = 'School circulars & notices',
  subtitle = 'Latest announcements for your workspace',
  notices = [],
  canCompose = false,
  allowedAudiences = ['all', 'staff', 'students', 'parents'],
  allowedSections = ['all', '10b', '11a'],
  currentUserId = '',
  canDeleteAll = false,
  isMutating = false,
  onPublish,
  onDelete,
  defaultAudience = 'all',
  defaultSection = 'all',
  emptyText = 'No circulars posted for your workspace yet.',
}) {
  const [composerOpen, setComposerOpen] = useState(false);
  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeBody, setNoticeBody] = useState('');
  const [audience, setAudience] = useState(defaultAudience);
  const [section, setSection] = useState(defaultSection);
  const [priority, setPriority] = useState('Normal');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!noticeTitle.trim() || !noticeBody.trim() || !onPublish) return;
    try {
      await onPublish({
        title: noticeTitle.trim(),
        body: noticeBody.trim(),
        audience,
        section,
        priority,
      });
      setNoticeTitle('');
      setNoticeBody('');
      setPriority('Normal');
      setComposerOpen(false);
    } catch {
      // toast handled by mutation
    }
  };

  return (
    <section
      aria-label={title}
      className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md"
    >
      <div className="flex flex-wrap items-start justify-between gap-gutter-sm">
        <div>
          <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
            {title}
          </h2>
          <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {subtitle}
          </p>
        </div>
        {canCompose && (
          <button
            type="button"
            onClick={() => setComposerOpen((o) => !o)}
            className="inline-flex items-center gap-1 px-gutter-md py-gutter-xs rounded-full bg-light-primary text-light-on-primary font-body text-label-md cursor-pointer shrink-0"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              {composerOpen ? 'close' : 'campaign'}
            </span>
            <span>{composerOpen ? 'Close' : 'Post circular'}</span>
          </button>
        )}
      </div>

      {canCompose && composerOpen && (
        <form
          onSubmit={handleSubmit}
          className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-sm"
        >
          <input
            type="text"
            required
            value={noticeTitle}
            onChange={(e) => setNoticeTitle(e.target.value)}
            placeholder="Circular headline (e.g. Winter bus timing update)"
            className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant px-gutter-md py-gutter-xs font-body text-body-md"
          />
          <textarea
            required
            rows={3}
            value={noticeBody}
            onChange={(e) => setNoticeBody(e.target.value)}
            placeholder="Write the full announcement clearly for recipients..."
            className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant px-gutter-md py-gutter-xs font-body text-body-md resize-none"
          />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm">
            {allowedAudiences.length > 1 ? (
              <select
                aria-label="Audience"
                value={audience}
                onChange={(e) => setAudience(e.target.value)}
                className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant px-gutter-sm py-gutter-xs font-body text-body-sm"
              >
                {allowedAudiences.map((aud) => (
                  <option key={aud} value={aud}>
                    {AUDIENCE_LABELS[aud] || aud}
                  </option>
                ))}
              </select>
            ) : (
              <div className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant px-gutter-sm py-gutter-xs font-body text-body-sm text-light-on-surface-variant flex items-center">
                To: {AUDIENCE_LABELS[allowedAudiences[0]] || 'Parents'}
              </div>
            )}

            {allowedSections.length > 1 ? (
              <select
                aria-label="Class section"
                value={section}
                onChange={(e) => setSection(e.target.value)}
                className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant px-gutter-sm py-gutter-xs font-body text-body-sm"
              >
                {allowedSections.map((sec) => (
                  <option key={sec} value={sec}>
                    {SECTION_LABELS[sec] || sec}
                  </option>
                ))}
              </select>
            ) : (
              <div className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant px-gutter-sm py-gutter-xs font-body text-body-sm text-light-on-surface-variant flex items-center">
                Scope: {SECTION_LABELS[allowedSections[0]] || 'All Classes'}
              </div>
            )}

            <select
              aria-label="Priority"
              value={priority}
              onChange={(e) => setPriority(e.target.value)}
              className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant px-gutter-sm py-gutter-xs font-body text-body-sm"
            >
              <option value="Normal">Normal</option>
              <option value="Urgent">Urgent</option>
              <option value="Holiday">Holiday / Timing</option>
            </select>
          </div>
          <div className="flex justify-end gap-gutter-sm pt-1">
            <button
              type="button"
              onClick={() => setComposerOpen(false)}
              className="px-gutter-md py-gutter-xs rounded-full font-body text-label-md text-light-on-surface-variant cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isMutating}
              className="px-gutter-lg py-gutter-xs rounded-full bg-light-primary text-light-on-primary font-body text-label-md cursor-pointer disabled:opacity-60"
            >
              Publish circular
            </button>
          </div>
        </form>
      )}

      {notices.length === 0 ? (
        <p className="py-gutter-md text-center font-body text-body-sm text-light-on-surface-variant">
          {emptyText}
        </p>
      ) : (
        <div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
          {notices.map((nt) => {
            const allowRemove =
              Boolean(onDelete) && (canDeleteAll || (currentUserId && nt.authorId === currentUserId));
            return (
              <article key={nt.id} className="py-gutter-sm flex flex-col gap-1">
                <div className="flex flex-wrap items-start justify-between gap-gutter-sm">
                  <div className="flex flex-wrap items-center gap-gutter-xs min-w-0">
                    <h3 className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface">
                      {nt.title}
                    </h3>
                    <NoticePriorityBadge priority={nt.priority} />
                  </div>
                  <div className="flex items-center gap-gutter-xs shrink-0">
                    <span className="font-mono text-mono-sm text-light-on-surface-variant">
                      {nt.dateLabel}
                    </span>
                    {allowRemove && (
                      <button
                        type="button"
                        onClick={() => onDelete(nt.id)}
                        disabled={isMutating}
                        className="text-light-error hover:underline font-body text-label-md cursor-pointer disabled:opacity-50"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {nt.body}
                </p>
                <p className="font-mono text-mono-sm text-light-on-surface-variant">
                  {AUDIENCE_LABELS[nt.audience] || nt.audience} ·{' '}
                  {SECTION_LABELS[nt.section] || nt.section} · {nt.authorName}
                </p>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

export function ReceiptModal({ invoice, school, onClose }) {
  if (!invoice) return null;
  const branding = school?.branding || {};

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Fee receipt ${invoice.receiptNo || invoice.invoiceCode}`}
      className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-gutter-md"
      onClick={onClose}
    >
      <div
        className="print-surface w-full max-w-lg bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-gutter-xl flex flex-col gap-gutter-md shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-gutter-md border-b border-light-outline-variant dark:border-dark-outline-variant pb-gutter-md">
          <div className="flex items-center gap-gutter-sm min-w-0">
            <SchoolLogo
              logoUrl={branding.logoUrl}
              primaryColor={branding.primaryColor}
              logoShape={branding.logoShape}
              logoFit={branding.logoFit}
              schoolName={school?.name}
              size="md"
            />
            <div className="min-w-0">
              <p className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface truncate">
                {school?.name || invoice.campusName}
              </p>
              <p className="font-mono text-mono-sm text-light-on-surface-variant">
                {school?.district || 'Srinagar'} · {school?.board || 'CBSE'} · Official Fee Receipt
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close receipt preview"
            className="no-print w-8 h-8 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high flex items-center justify-center cursor-pointer shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-gutter-sm font-body text-body-sm">
          <div>
            <span className="text-light-on-surface-variant block">Receipt No.</span>
            <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">
              {invoice.receiptNo || `RCP-${invoice.invoiceCode?.replace('#INV-', '')}`}
            </span>
          </div>
          <div>
            <span className="text-light-on-surface-variant block">Challan Ref</span>
            <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">
              {invoice.invoiceCode}
            </span>
          </div>
          <div>
            <span className="text-light-on-surface-variant block">Student</span>
            <span className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface">
              {invoice.studentName}
              {invoice.studentId ? ` (${invoice.studentId})` : ''}
            </span>
          </div>
          <div>
            <span className="text-light-on-surface-variant block">Date Paid</span>
            <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">
              {invoice.paidDate || '—'}
            </span>
          </div>
          <div>
            <span className="text-light-on-surface-variant block">Fee Head</span>
            <span className="text-light-on-surface dark:text-dark-on-surface">
              {invoice.feeHead || 'Tuition Fee'}
            </span>
          </div>
          <div>
            <span className="text-light-on-surface-variant block">Payment Mode</span>
            <span className="text-light-on-surface dark:text-dark-on-surface">
              {invoice.paymentMode || 'UPI'}
            </span>
          </div>
          {invoice.paymentRef && (
            <div className="col-span-2">
              <span className="text-light-on-surface-variant block">UTR / Reference</span>
              <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">
                {invoice.paymentRef}
              </span>
            </div>
          )}
        </div>

        <div className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-high p-gutter-md flex items-center justify-between">
          <span className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface">
            Total Received (INR)
          </span>
          <span className="font-display text-headline-lg text-light-primary dark:text-dark-primary tabular-nums">
            {formatINR(invoice.amount)}.00
          </span>
        </div>

        {(invoice.verifiedBy || invoice.submittedBy || (Array.isArray(invoice.auditTrail) && invoice.auditTrail.length > 0)) && (
          <div className="rounded-lg border border-light-outline-variant dark:border-dark-outline-variant p-gutter-sm flex flex-col gap-1">
            <span className="font-mono text-[10px] uppercase tracking-wider text-light-on-surface-variant">
              Payment Audit Trail
            </span>
            {invoice.submittedBy && (
              <p className="font-body text-[12px] text-light-on-surface-variant">
                Submitted by <strong className="text-light-on-surface dark:text-dark-on-surface">{invoice.submittedBy}</strong>
              </p>
            )}
            {invoice.verifiedBy && (
              <p className="font-body text-[12px] text-light-on-surface-variant">
                Verified by <strong className="text-light-on-surface dark:text-dark-on-surface">{invoice.verifiedBy}</strong>
              </p>
            )}
            {Array.isArray(invoice.auditTrail) && invoice.auditTrail.length > 0 && (
              <div className="flex flex-col gap-0.5 pt-1 border-t border-light-outline-variant/60">
                {invoice.auditTrail.slice(-4).map((ev, idx) => (
                  <p key={idx} className="font-mono text-[10px] text-light-on-surface-variant tabular-nums">
                    {String(ev.action || '').replace(/_/g, ' ')} · {ev.actorName || ev.actorRole || 'System'}
                    {ev.paymentRef ? ` · ${ev.paymentRef}` : ''}
                  </p>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-gutter-sm pt-1">
          <span className="font-mono text-mono-sm text-success">Verified · Settled</span>
          <div className="no-print flex items-center gap-gutter-sm">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1 px-gutter-md py-gutter-xs rounded-full bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface font-body text-label-md cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                print
              </span>
              <span>Print</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-gutter-lg py-gutter-xs rounded-full bg-light-primary text-light-on-primary font-body text-label-md cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function AcknowledgmentModal({ invoice, school, onClose }) {
  if (!invoice) return null;
  const branding = school?.branding || {};
  const suffix = String(invoice.invoiceCode || invoice.id || '')
    .replace(/[^0-9]/g, '')
    .slice(-4) || '0000';
  const ackNo = `ACK-${(school?.code || 'SC').toUpperCase()}-${suffix}`;
  const submittedLabel = invoice.submittedAt
    ? new Date(invoice.submittedAt).toLocaleString('en-IN', {
        dateStyle: 'medium',
        timeStyle: 'short',
      })
    : 'Just submitted';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Provisional payment acknowledgment ${ackNo}`}
      className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-gutter-md"
      onClick={onClose}
    >
      <div
        className="print-surface w-full max-w-lg bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-gutter-xl flex flex-col gap-gutter-md shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-gutter-md border-b border-light-outline-variant dark:border-dark-outline-variant pb-gutter-md">
          <div className="flex items-center gap-gutter-sm min-w-0">
            <SchoolLogo
              logoUrl={branding.logoUrl}
              primaryColor={branding.primaryColor}
              logoShape={branding.logoShape}
              logoFit={branding.logoFit}
              schoolName={school?.name}
              size="md"
            />
            <div className="min-w-0">
              <p className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface truncate">
                {school?.name || invoice.campusName}
              </p>
              <p className="font-mono text-mono-sm text-light-on-surface-variant">
                {school?.district || 'Srinagar'} · {school?.board || 'CBSE'} · Provisional Acknowledgment
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close acknowledgment slip"
            className="no-print w-8 h-8 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high flex items-center justify-center cursor-pointer shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        <div className="rounded-lg bg-warning-container text-on-warning-container px-gutter-md py-gutter-sm font-body text-body-sm">
          <strong className="block font-label-md">NOT A FINAL OFFICIAL RECEIPT</strong>
          Payment reference received and queued for Accounts Desk bank verification. Once approved, your official <strong>RCP</strong> receipt will be issued and any fee holds cleared.
        </div>

        <div className="grid grid-cols-2 gap-gutter-sm font-body text-body-sm">
          <div>
            <span className="text-light-on-surface-variant block">Acknowledgment No.</span>
            <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">
              {ackNo}
            </span>
          </div>
          <div>
            <span className="text-light-on-surface-variant block">Challan Ref</span>
            <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">
              {invoice.invoiceCode}
            </span>
          </div>
          <div>
            <span className="text-light-on-surface-variant block">Student</span>
            <span className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface">
              {invoice.studentName}
              {invoice.studentId ? ` (${invoice.studentId})` : ''}
            </span>
          </div>
          <div>
            <span className="text-light-on-surface-variant block">Submitted At</span>
            <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">
              {submittedLabel}
            </span>
          </div>
          <div>
            <span className="text-light-on-surface-variant block">Fee Head</span>
            <span className="text-light-on-surface dark:text-dark-on-surface">
              {invoice.feeHead || 'Tuition Fee'}
            </span>
          </div>
          <div>
            <span className="text-light-on-surface-variant block">Payment Mode</span>
            <span className="text-light-on-surface dark:text-dark-on-surface">
              {invoice.paymentMode || 'UPI / Bank'}
            </span>
          </div>
          {invoice.paymentRef && (
            <div className="col-span-2">
              <span className="text-light-on-surface-variant block">Submitted UTR / Reference</span>
              <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">
                {invoice.paymentRef}
              </span>
            </div>
          )}
        </div>

        <div className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-high p-gutter-md flex items-center justify-between">
          <span className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface">
            Amount Submitted (INR)
          </span>
          <span className="font-display text-headline-lg text-light-on-surface dark:text-dark-on-surface tabular-nums">
            {formatINR(invoice.amount)}.00
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-gutter-sm pt-1">
          <span className="font-mono text-mono-sm text-light-secondary">Pending Accounts Verification</span>
          <div className="no-print flex items-center gap-gutter-sm">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1 px-gutter-md py-gutter-xs rounded-full bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface font-body text-label-md cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                print
              </span>
              <span>Print</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-gutter-lg py-gutter-xs rounded-full bg-light-primary text-light-on-primary font-body text-label-md cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

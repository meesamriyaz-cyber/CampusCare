import React, { useState } from 'react';
import { formatINR2 } from './accountingHelpers';

export function VouchersTab({ accounts, vouchers, period, onRefresh, apiRequest, showToast }) {
  const [open, setOpen] = useState(false);
  const [type, setType] = useState('Journal');
  const [date, setDate] = useState(`${period}-15`);
  const [narration, setNarration] = useState('');
  const [reference, setReference] = useState('');
  const [lines, setLines] = useState([
    { accountCode: '5110', debit: '5000', credit: '' },
    { accountCode: '1020', debit: '', credit: '5000' },
  ]);
  const [saving, setSaving] = useState(false);

  const debitTotal = lines.reduce((s, l) => s + (Number(l.debit) || 0), 0);
  const creditTotal = lines.reduce((s, l) => s + (Number(l.credit) || 0), 0);
  const balanced = debitTotal > 0 && Math.abs(debitTotal - creditTotal) < 0.01;

  const updateLine = (idx, key, val) => {
    setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, [key]: val } : l)));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!balanced) {
      showToast('Debits must equal Credits before posting a voucher.');
      return;
    }
    setSaving(true);
    try {
      const res = await apiRequest('/api/accounting/vouchers', {
        method: 'POST',
        body: JSON.stringify({
          type,
          date,
          narration,
          reference,
          lines: lines.map((l) => ({
            accountCode: l.accountCode,
            debit: Number(l.debit) || 0,
            credit: Number(l.credit) || 0,
          })),
        }),
      });
      setNarration('');
      setReference('');
      setOpen(false);
      if (!res?.__queuedOffline) {
        showToast('Balanced voucher posted to ledger.');
        await onRefresh();
      }
    } catch (err) {
      showToast(err?.message || 'Unable to post voucher.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="flex flex-col gap-gutter-md">
      <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
        <div>
          <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
            Journal, Receipt, Payment &amp; Contra Vouchers
          </h2>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            Every entry enforces double-entry balance (Debits = Credits) and respects period locks
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="px-gutter-lg py-gutter-xs rounded-full bg-light-primary text-light-on-primary font-body text-label-md cursor-pointer"
        >
          {open ? 'Close composer' : 'New voucher'}
        </button>
      </div>

      {open && (
        <form
          onSubmit={handleSubmit}
          className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md"
        >
          <div className="grid grid-cols-1 md:grid-cols-4 gap-gutter-md">
            <label className="flex flex-col gap-1">
              <span className="font-body text-label-md text-light-on-surface-variant">Voucher type</span>
              <select
                value={type}
                onChange={(e) => setType(e.target.value)}
                className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant px-gutter-md py-gutter-xs font-body text-body-md"
              >
                <option value="Journal">Journal</option>
                <option value="Receipt">Receipt</option>
                <option value="Payment">Payment</option>
                <option value="Contra">Contra</option>
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-body text-label-md text-light-on-surface-variant">Date</span>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant px-gutter-md py-gutter-xs font-body text-body-md"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-body text-label-md text-light-on-surface-variant">Ref / UTR</span>
              <input
                type="text"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="Optional ref #"
                className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant px-gutter-md py-gutter-xs font-mono text-mono-sm"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-body text-label-md text-light-on-surface-variant">Narration</span>
              <input
                type="text"
                required
                value={narration}
                onChange={(e) => setNarration(e.target.value)}
                placeholder="e.g. Diesel purchase for bus fleet"
                className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant px-gutter-md py-gutter-xs font-body text-body-md"
              />
            </label>
          </div>

          <div className="flex flex-col gap-gutter-xs">
            {lines.map((line, idx) => (
              <div key={idx} className="grid grid-cols-1 md:grid-cols-12 gap-gutter-sm items-center">
                <select
                  value={line.accountCode}
                  onChange={(e) => updateLine(idx, 'accountCode', e.target.value)}
                  className="md:col-span-6 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant px-gutter-md py-gutter-xs font-body text-body-sm"
                >
                  {accounts.map((a) => (
                    <option key={a.code} value={a.code}>
                      {a.code} · {a.name} ({a.type})
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={line.debit}
                  onChange={(e) => updateLine(idx, 'debit', e.target.value)}
                  placeholder="Debit ₹"
                  className="md:col-span-2 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant px-gutter-md py-gutter-xs font-mono text-mono-sm tabular-nums"
                />
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={line.credit}
                  onChange={(e) => updateLine(idx, 'credit', e.target.value)}
                  placeholder="Credit ₹"
                  className="md:col-span-2 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant px-gutter-md py-gutter-xs font-mono text-mono-sm tabular-nums"
                />
                <div className="md:col-span-2 flex justify-end">
                  {lines.length > 2 && (
                    <button
                      type="button"
                      onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-light-error font-body text-label-md cursor-pointer"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-gutter-sm pt-gutter-xs border-t border-light-outline-variant">
            <div className="flex items-center gap-gutter-md font-mono text-mono-sm tabular-nums">
              <button
                type="button"
                onClick={() =>
                  setLines((prev) => [...prev, { accountCode: '1020', debit: '', credit: '' }])
                }
                className="font-body text-label-md text-light-primary cursor-pointer"
              >
                + Add line
              </button>
              <span>Dr: {formatINR2(debitTotal)}</span>
              <span>Cr: {formatINR2(creditTotal)}</span>
              <span className={balanced ? 'text-success' : 'text-light-error'}>
                {balanced ? 'Balanced' : 'Unbalanced'}
              </span>
            </div>
            <button
              type="submit"
              disabled={saving || !balanced}
              className="px-gutter-lg py-gutter-xs rounded-full bg-light-primary text-light-on-primary font-body text-label-md cursor-pointer disabled:opacity-50"
            >
              {saving ? 'Posting…' : 'Post voucher'}
            </button>
          </div>
        </form>
      )}

      <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-light-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-high font-body text-label-md text-light-on-surface-variant">
                <th className="px-gutter-md py-gutter-sm">Voucher</th>
                <th className="px-gutter-md py-gutter-sm">Date</th>
                <th className="px-gutter-md py-gutter-sm">Narration &amp; Lines</th>
                <th className="px-gutter-md py-gutter-sm text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {vouchers.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-gutter-md py-gutter-lg text-center font-body text-body-sm text-light-on-surface-variant">
                    No vouchers recorded for {period}.
                  </td>
                </tr>
              ) : (
                vouchers.map((v) => {
                  const total = (v.lines || []).reduce((s, l) => s + Number(l.debit || 0), 0);
                  return (
                    <tr key={v.id}>
                      <td className="px-gutter-md py-gutter-sm whitespace-nowrap align-top">
                        <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface block">
                          {v.voucherNo}
                        </span>
                        <span className="font-body text-body-sm text-light-on-surface-variant">
                          {v.type}
                        </span>
                      </td>
                      <td className="px-gutter-md py-gutter-sm whitespace-nowrap align-top font-mono text-mono-sm text-light-on-surface-variant">
                        {v.date}
                      </td>
                      <td className="px-gutter-md py-gutter-sm">
                        <p className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface">
                          {v.narration}
                        </p>
                        <div className="mt-1 flex flex-col gap-0.5 font-mono text-[11px] text-light-on-surface-variant tabular-nums">
                          {(v.lines || []).map((l, i) => (
                            <span key={i}>
                              {l.debit > 0 ? 'Dr' : 'Cr'} {l.accountCode} {l.accountName}:{' '}
                              {formatINR2(l.debit > 0 ? l.debit : l.credit)}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="px-gutter-md py-gutter-sm text-right whitespace-nowrap align-top font-mono text-mono-sm tabular-nums text-light-on-surface dark:text-dark-on-surface">
                        {formatINR2(total)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

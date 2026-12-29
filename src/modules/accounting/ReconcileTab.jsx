import React from 'react';
import { formatINR2 } from './accountingHelpers';

export function ReconcileTab({ data, onRefresh, apiRequest, showToast }) {
  const statements = data?.bankStatements || [];
  const vouchers = data?.vouchers || [];
  const rzpTxs = data?.razorpayTransactions || [];

  const handleMatch = async (statementId, voucherId) => {
    try {
      const res = await apiRequest('/api/accounting/reconcile/match', {
        method: 'POST',
        body: JSON.stringify({ statementId, voucherId }),
      });
      if (!res?.__queuedOffline) {
        showToast(voucherId ? 'Bank statement matched to voucher.' : 'Match cleared.');
        await onRefresh();
      }
    } catch (err) {
      showToast(err?.message || 'Unable to update reconciliation match.');
    }
  };

  return (
    <section className="flex flex-col gap-gutter-lg">
      <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant rounded-lg overflow-hidden">
        <div className="px-gutter-md py-gutter-sm border-b border-light-outline-variant flex items-center justify-between">
          <div>
            <h2 className="font-headline text-title-md">Bank Statement Reconciliation</h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Match bank credits/debits directly to posted ledger vouchers
            </p>
          </div>
          <span className="font-mono text-mono-sm text-light-on-surface-variant">
            {statements.filter((s) => s.matchedVoucherId).length}/{statements.length} matched
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-light-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-high font-body text-label-md text-light-on-surface-variant">
                <th className="px-gutter-md py-gutter-sm">Date &amp; Ref</th>
                <th className="px-gutter-md py-gutter-sm">Description</th>
                <th className="px-gutter-md py-gutter-sm text-right">Amount</th>
                <th className="px-gutter-md py-gutter-sm">Matched Voucher</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {statements.map((stmt) => (
                <tr key={stmt.id}>
                  <td className="px-gutter-md py-gutter-sm font-mono text-mono-sm whitespace-nowrap">
                    {stmt.date}
                    <span className="block text-[11px] text-light-on-surface-variant">{stmt.reference}</span>
                  </td>
                  <td className="px-gutter-md py-gutter-sm font-body text-body-sm">{stmt.description}</td>
                  <td className="px-gutter-md py-gutter-sm text-right font-mono text-mono-sm tabular-nums whitespace-nowrap">
                    {stmt.type === 'debit' ? '−' : '+'}{formatINR2(stmt.amount)}
                  </td>
                  <td className="px-gutter-md py-gutter-sm">
                    <select
                      value={stmt.matchedVoucherId || ''}
                      onChange={(e) => handleMatch(stmt.id, e.target.value)}
                      className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low px-gutter-sm py-1 font-mono text-mono-sm max-w-[240px]"
                    >
                      <option value="">Unmatched</option>
                      {vouchers.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.voucherNo} · {v.reference || v.type}
                        </option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant rounded-lg overflow-hidden">
        <div className="px-gutter-md py-gutter-sm border-b border-light-outline-variant">
          <h3 className="font-headline text-title-md">Razorpay Gateway Transactions</h3>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            Verified web checkout &amp; Expo Android payment link logs auto-posted to clearing ledger 1030
          </p>
        </div>
        {rzpTxs.length === 0 ? (
          <p className="px-gutter-md py-gutter-lg text-center font-body text-body-sm text-light-on-surface-variant">
            No Razorpay transactions yet. Configure Test Mode keys in .env and pay any challan to populate this log.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse font-mono text-mono-sm tabular-nums">
              <thead>
                <tr className="border-b border-light-outline-variant bg-light-surface-container-low font-body text-label-md text-light-on-surface-variant">
                  <th className="px-gutter-md py-gutter-sm">Invoice</th>
                  <th className="px-gutter-md py-gutter-sm">Channel</th>
                  <th className="px-gutter-md py-gutter-sm">Razorpay Ref</th>
                  <th className="px-gutter-md py-gutter-sm text-right">Amount</th>
                  <th className="px-gutter-md py-gutter-sm text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {rzpTxs.map((tx) => (
                  <tr key={tx.id}>
                    <td className="px-gutter-md py-gutter-sm">{tx.invoiceCode} · {tx.studentName}</td>
                    <td className="px-gutter-md py-gutter-sm">{tx.channel}</td>
                    <td className="px-gutter-md py-gutter-sm">{tx.paymentId || tx.orderId || tx.paymentLinkId}</td>
                    <td className="px-gutter-md py-gutter-sm text-right">{formatINR2(tx.amountINR)}</td>
                    <td className="px-gutter-md py-gutter-sm text-right uppercase">{tx.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}

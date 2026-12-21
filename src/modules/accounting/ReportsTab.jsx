import React from 'react';
import { downloadSafeCsv } from '../../utils/csv';
import { formatINR2 } from './accountingHelpers';

export function ReportsTab({ trialBalance, pnl, balanceSheet, showToast }) {
  const exportTbCsv = () => {
    downloadSafeCsv(
      'trial-balance.csv',
      ['Code', 'Account', 'Type', 'Debit', 'Credit'],
      (trialBalance?.rows || []).map((r) => [r.code, r.name, r.type, r.debit, r.credit])
    );
    showToast('Exported Trial Balance CSV.');
  };

  return (
    <section className="flex flex-col gap-gutter-lg">
      {/* Profit & Loss */}
      <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-headline text-title-md">Income &amp; Expenditure (P&amp;L)</h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Exempt education tuition vs taxable ancillary revenue &amp; operating expenses
            </p>
          </div>
          <span className={`font-mono text-mono-sm tabular-nums ${pnl?.netSurplus >= 0 ? 'text-success' : 'text-light-error'}`}>
            Net Surplus: {formatINR2(pnl?.netSurplus)}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg">
          <div>
            <h3 className="font-body text-label-md text-light-on-surface-variant mb-2">Income ({formatINR2(pnl?.totalIncome)})</h3>
            <div className="divide-y divide-light-outline-variant font-mono text-mono-sm tabular-nums">
              {(pnl?.income || []).map((r) => (
                <div key={r.code} className="py-1.5 flex justify-between gap-2">
                  <span className="font-body text-body-sm">{r.code} {r.name}</span>
                  <span>{formatINR2(r.amount)}</span>
                </div>
              ))}
            </div>
          </div>
          <div>
            <h3 className="font-body text-label-md text-light-on-surface-variant mb-2">Expenses ({formatINR2(pnl?.totalExpenses)})</h3>
            <div className="divide-y divide-light-outline-variant font-mono text-mono-sm tabular-nums">
              {(pnl?.expenses || []).map((r) => (
                <div key={r.code} className="py-1.5 flex justify-between gap-2">
                  <span className="font-body text-body-sm">{r.code} {r.name}</span>
                  <span>{formatINR2(r.amount)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Balance Sheet */}
      <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-headline text-title-md">Balance Sheet</h2>
          <span className={`font-mono text-mono-sm ${balanceSheet?.balanced ? 'text-success' : 'text-light-error'}`}>
            {balanceSheet?.balanced ? 'Balanced' : 'Check entries'} · {formatINR2(balanceSheet?.totalAssets)}
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg">
          <div>
            <h3 className="font-body text-label-md text-light-on-surface-variant mb-2">Assets ({formatINR2(balanceSheet?.totalAssets)})</h3>
            <div className="divide-y divide-light-outline-variant font-mono text-mono-sm tabular-nums">
              {(balanceSheet?.assets || []).map((r) => (
                <div key={r.code} className="py-1.5 flex justify-between gap-2">
                  <span className="font-body text-body-sm">{r.code} {r.name}</span>
                  <span>{formatINR2(r.balance)}</span>
                </div>
              ))}
            </div>
          </div>
          <div>
            <h3 className="font-body text-label-md text-light-on-surface-variant mb-2">
              Liabilities &amp; Trust Fund ({formatINR2(balanceSheet?.totalLiabilitiesAndEquity)})
            </h3>
            <div className="divide-y divide-light-outline-variant font-mono text-mono-sm tabular-nums">
              {[...(balanceSheet?.liabilities || []), ...(balanceSheet?.equity || [])].map((r) => (
                <div key={r.code} className="py-1.5 flex justify-between gap-2">
                  <span className="font-body text-body-sm">{r.code} {r.name}</span>
                  <span>{formatINR2(r.balance)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Trial Balance */}
      <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant rounded-lg overflow-hidden">
        <div className="px-gutter-md py-gutter-sm border-b border-light-outline-variant flex items-center justify-between gap-2">
          <div>
            <h2 className="font-headline text-title-md">Trial Balance</h2>
            <p className="font-mono text-mono-sm text-light-on-surface-variant">
              Dr {formatINR2(trialBalance?.totalDebit)} = Cr {formatINR2(trialBalance?.totalCredit)} · {trialBalance?.balanced ? 'Matched' : 'Variance'}
            </p>
          </div>
          <button
            type="button"
            onClick={exportTbCsv}
            className="px-gutter-md py-gutter-xs rounded-full border border-light-outline-variant font-body text-label-md cursor-pointer"
          >
            Export CSV
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse font-mono text-mono-sm tabular-nums">
            <thead>
              <tr className="border-b border-light-outline-variant bg-light-surface-container-low font-body text-label-md text-light-on-surface-variant">
                <th className="px-gutter-md py-gutter-sm">Account</th>
                <th className="px-gutter-md py-gutter-sm">Type</th>
                <th className="px-gutter-md py-gutter-sm text-right">Debit</th>
                <th className="px-gutter-md py-gutter-sm text-right">Credit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {(trialBalance?.rows || []).map((r) => (
                <tr key={r.code}>
                  <td className="px-gutter-md py-gutter-sm font-body text-body-sm">{r.code} · {r.name}</td>
                  <td className="px-gutter-md py-gutter-sm">{r.type}</td>
                  <td className="px-gutter-md py-gutter-sm text-right">{r.debit ? formatINR2(r.debit) : '—'}</td>
                  <td className="px-gutter-md py-gutter-sm text-right">{r.credit ? formatINR2(r.credit) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

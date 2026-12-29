import React, { useState } from 'react';
import { formatINR2 } from './accountingHelpers';

export function PayrollTab({ payroll, period, onRefresh, apiRequest, showToast }) {
  const [preview, setPreview] = useState(null);
  const [running, setRunning] = useState(false);

  const alreadyPosted = (payroll.runs || []).some((r) => r.month === period);

  const handleRun = async (dryRun) => {
    setRunning(true);
    try {
      const res = await apiRequest('/api/accounting/payroll/run', {
        method: 'POST',
        body: JSON.stringify({ month: period, dryRun }),
      });
      if (dryRun) {
        setPreview(res);
        showToast(`Previewed payroll for ${period} (${res.employeeCount} staff).`);
      } else {
        setPreview(null);
        if (!res?.__queuedOffline) {
          showToast(`Payroll posted for ${period}. Salary journal voucher created.`);
          await onRefresh();
        }
      }
    } catch (err) {
      showToast(err?.message || 'Payroll run failed.');
    } finally {
      setRunning(false);
    }
  };

  return (
    <section className="flex flex-col gap-gutter-md">
      <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
        <div>
          <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
            Staff Payroll &amp; Statutory Deductions
          </h2>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            Computes PF (12% capped at ₹15,000 basic), ESI, PT, and TDS with one-click journal posting
          </p>
        </div>
        <div className="flex items-center gap-gutter-sm">
          <button
            type="button"
            disabled={running}
            onClick={() => handleRun(true)}
            className="px-gutter-md py-gutter-xs rounded-full border border-light-outline-variant font-body text-label-md cursor-pointer"
          >
            Preview {period}
          </button>
          <button
            type="button"
            disabled={running || alreadyPosted}
            onClick={() => handleRun(false)}
            className="px-gutter-lg py-gutter-xs rounded-full bg-light-primary text-light-on-primary font-body text-label-md cursor-pointer disabled:opacity-50"
          >
            {alreadyPosted ? `${period} Posted` : `Post ${period} Payroll`}
          </button>
        </div>
      </div>

      {preview && (
        <div className="bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant rounded-lg p-gutter-md flex flex-col gap-gutter-sm">
          <div className="flex flex-wrap items-center justify-between gap-gutter-sm font-mono text-mono-sm tabular-nums">
            <span>Dry-run preview · {preview.month}</span>
            <span>Gross: {formatINR2(preview.totalGross)}</span>
            <span>Statutory: {formatINR2(preview.totalStatutory)}</span>
            <span className="text-light-primary">Net Payable: {formatINR2(preview.totalNet)}</span>
          </div>
        </div>
      )}

      <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-light-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-high font-body text-label-md text-light-on-surface-variant">
                <th className="px-gutter-md py-gutter-sm">Employee</th>
                <th className="px-gutter-md py-gutter-sm text-right">Basic</th>
                <th className="px-gutter-md py-gutter-sm text-right">HRA + Allow.</th>
                <th className="px-gutter-md py-gutter-sm text-right">PF / ESI</th>
                <th className="px-gutter-md py-gutter-sm text-right">PT / TDS</th>
                <th className="px-gutter-md py-gutter-sm text-right">Gross</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant font-mono text-mono-sm tabular-nums">
              {(payroll.structures || []).map((emp) => (
                <tr key={emp.id}>
                  <td className="px-gutter-md py-gutter-sm font-body">
                    <span className="text-label-lg block">{emp.employeeName}</span>
                    <span className="text-body-sm text-light-on-surface-variant">{emp.designation}</span>
                  </td>
                  <td className="px-gutter-md py-gutter-sm text-right">{formatINR2(emp.basic)}</td>
                  <td className="px-gutter-md py-gutter-sm text-right">{formatINR2(emp.hra + emp.allowances)}</td>
                  <td className="px-gutter-md py-gutter-sm text-right">{emp.pfApplicable ? 'PF' : '—'}{emp.esiApplicable ? ' / ESI' : ''}</td>
                  <td className="px-gutter-md py-gutter-sm text-right">{formatINR2(emp.ptMonthly)} / {formatINR2(emp.tdsMonthly)}</td>
                  <td className="px-gutter-md py-gutter-sm text-right font-medium">{formatINR2(emp.basic + emp.hra + emp.allowances)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {(payroll.runs || []).length > 0 && (
        <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant rounded-lg p-gutter-md">
          <h3 className="font-headline text-title-sm mb-2">Posted payroll runs</h3>
          <div className="divide-y divide-light-outline-variant font-mono text-mono-sm tabular-nums">
            {payroll.runs.map((r) => (
              <div key={r.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                <span>{r.month} · {r.employeeCount} staff</span>
                <span>Gross {formatINR2(r.totalGross)} · Net {formatINR2(r.totalNet)}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

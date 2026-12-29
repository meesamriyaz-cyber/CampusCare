import React, { useState } from 'react';
import { formatINR2 } from './accountingHelpers';

export function AssetsTab({ assetsData, period, onRefresh, apiRequest, showToast }) {
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);

  const alreadyRun = (assetsData.runs || []).some((r) => r.period === period);

  const handleDepreciate = async (dryRun) => {
    setBusy(true);
    try {
      const res = await apiRequest('/api/accounting/assets/depreciate', {
        method: 'POST',
        body: JSON.stringify({ period, months: 1, dryRun }),
      });
      if (dryRun) {
        setPreview(res);
        showToast(`Depreciation preview for ${period}: ${formatINR2(res.totalDepreciation)}.`);
      } else {
        setPreview(null);
        if (!res?.__queuedOffline) {
          showToast(`Depreciation posted for ${period}.`);
          await onRefresh();
        }
      }
    } catch (err) {
      showToast(err?.message || 'Depreciation run failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="flex flex-col gap-gutter-md">
      <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
        <div>
          <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
            Fixed Assets &amp; SLM / WDV Depreciation
          </h2>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            Tracks school buses, computer labs, and smart boards with automated depreciation vouchers
          </p>
        </div>
        <div className="flex items-center gap-gutter-sm">
          <button
            type="button"
            disabled={busy}
            onClick={() => handleDepreciate(true)}
            className="px-gutter-md py-gutter-xs rounded-full border border-light-outline-variant font-body text-label-md cursor-pointer"
          >
            Preview {period}
          </button>
          <button
            type="button"
            disabled={busy || alreadyRun}
            onClick={() => handleDepreciate(false)}
            className="px-gutter-lg py-gutter-xs rounded-full bg-light-primary text-light-on-primary font-body text-label-md cursor-pointer disabled:opacity-50"
          >
            {alreadyRun ? `${period} Posted` : `Run ${period} Dep.`}
          </button>
        </div>
      </div>

      {preview && (
        <div className="bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant rounded-lg p-gutter-md font-mono text-mono-sm tabular-nums flex flex-wrap justify-between gap-2">
          <span>Dry-run depreciation · {preview.period}</span>
          <span className="text-light-primary">Total charge: {formatINR2(preview.totalDepreciation)}</span>
        </div>
      )}

      <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-light-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-high font-body text-label-md text-light-on-surface-variant">
                <th className="px-gutter-md py-gutter-sm">Asset</th>
                <th className="px-gutter-md py-gutter-sm">Method</th>
                <th className="px-gutter-md py-gutter-sm text-right">Cost</th>
                <th className="px-gutter-md py-gutter-sm text-right">Accum. Dep.</th>
                <th className="px-gutter-md py-gutter-sm text-right">Net Book Value</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant font-mono text-mono-sm tabular-nums">
              {(assetsData.assets || []).map((a) => (
                <tr key={a.id}>
                  <td className="px-gutter-md py-gutter-sm font-body">
                    <span className="text-label-lg block">{a.name}</span>
                    <span className="text-body-sm text-light-on-surface-variant">{a.category} · Acquired {a.purchaseDate}</span>
                  </td>
                  <td className="px-gutter-md py-gutter-sm">
                    {a.method === 'WDV' ? `WDV (${a.wdvRatePct}%)` : `SLM (${a.usefulLifeYears}y)`}
                  </td>
                  <td className="px-gutter-md py-gutter-sm text-right">{formatINR2(a.cost)}</td>
                  <td className="px-gutter-md py-gutter-sm text-right">{formatINR2(a.accumulatedDepreciation)}</td>
                  <td className="px-gutter-md py-gutter-sm text-right font-medium">
                    {formatINR2(Math.max(0, a.cost - a.accumulatedDepreciation))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

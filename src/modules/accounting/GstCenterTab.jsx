import React, { useState } from 'react';
import { downloadJsonFile, formatINR2 } from './accountingHelpers';

export function GstCenterTab({ gstr1, gstr3b, period, apiRequest, showToast }) {
  const [recon, setRecon] = useState(null);
  const [busy, setBusy] = useState(false);

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const result = await apiRequest('/api/accounting/gst/gstr2b/reconcile', {
        method: 'POST',
        body: JSON.stringify({ gstr2bJson: parsed }),
      });
      setRecon(result);
      showToast(`Reconciled ${result.summary.totalPortalEntries} portal entries against ${result.summary.totalBookBills} bills.`);
    } catch (err) {
      showToast(err?.message || 'Could not parse GSTR-2B JSON file.');
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  const runSample2bCheck = async () => {
    setBusy(true);
    try {
      const sample = {
        data: {
          b2b: [
            {
              ctin: '01AABCC1234D1Z5',
              inv: [
                {
                  inum: 'CVIT/26-27/041',
                  idt: `${period}-04`,
                  val: 59000,
                  itc_avl: 'Y',
                  items: [{ txval: 50000, camt: 4500, samt: 4500, iamt: 0 }],
                },
              ],
            },
            {
              ctin: '07AAECA9012F1Z9',
              inv: [
                {
                  inum: 'CAP-2627-118',
                  idt: `${period}-06`,
                  val: 28000,
                  itc_avl: 'Y',
                  items: [{ txval: 25000, camt: 0, samt: 0, iamt: 3000 }],
                },
              ],
            },
          ],
        },
      };
      const result = await apiRequest('/api/accounting/gst/gstr2b/reconcile', {
        method: 'POST',
        body: JSON.stringify({ gstr2bJson: sample }),
      });
      setRecon(result);
      showToast('Ran sample GSTR-2B reconciliation against current purchase register.');
    } catch (err) {
      showToast(err?.message || 'GSTR-2B reconciliation failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="flex flex-col gap-gutter-lg">
      {/* CA Review Disclaimer */}
      <div className="bg-warning-container text-on-warning-container rounded-lg px-gutter-md py-gutter-sm font-body text-body-sm">
        GSTR-1 and GSTR-3B exports are generated from school books for offline review. Verify all figures, HSN/SAC codes, and Rule 42/43 reversals with your Chartered Accountant before filing on gst.gov.in.
      </div>

      {/* GSTR-1 Summary */}
      <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
        <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
          <div>
            <h2 className="font-headline text-title-md">GSTR-1 Outward Supplies ({period})</h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Separates Exempt Tuition (Table 8 · SAC 9992), Taxable B2B/B2C, and HSN Summary (Table 12)
            </p>
          </div>
          <button
            type="button"
            onClick={() => downloadJsonFile(`gstr1-${period}.json`, gstr1)}
            className="px-gutter-md py-gutter-xs rounded-full bg-light-primary text-light-on-primary font-body text-label-md cursor-pointer"
          >
            Export GSTR-1 JSON
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md font-mono text-mono-sm tabular-nums">
          <div className="p-gutter-md rounded-md border border-light-outline-variant">
            <span className="font-body text-label-md text-light-on-surface-variant block">Table 8 · Exempt (SAC 9992)</span>
            <span className="font-display text-headline-md text-light-on-surface dark:text-dark-on-surface">
              {formatINR2(gstr1?.table8Exempt?.totalExempt)}
            </span>
          </div>
          <div className="p-gutter-md rounded-md border border-light-outline-variant">
            <span className="font-body text-label-md text-light-on-surface-variant block">Taxable Outward (B2B + B2C)</span>
            <span className="font-display text-headline-md text-light-on-surface dark:text-dark-on-surface">
              {formatINR2(gstr1?.totals?.taxableSupplies)}
            </span>
          </div>
          <div className="p-gutter-md rounded-md border border-light-outline-variant">
            <span className="font-body text-label-md text-light-on-surface-variant block">Output GST (C + S + I)</span>
            <span className="font-display text-headline-md text-light-secondary">
              {formatINR2((gstr1?.totals?.outputCgst || 0) + (gstr1?.totals?.outputSgst || 0) + (gstr1?.totals?.outputIgst || 0))}
            </span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse font-mono text-mono-sm tabular-nums">
            <thead>
              <tr className="border-b border-light-outline-variant bg-light-surface-container-low font-body text-label-md text-light-on-surface-variant">
                <th className="px-gutter-md py-gutter-xs">Table 12 · HSN / SAC</th>
                <th className="px-gutter-md py-gutter-xs text-right">Rate</th>
                <th className="px-gutter-md py-gutter-xs text-right">Taxable Value</th>
                <th className="px-gutter-md py-gutter-xs text-right">CGST</th>
                <th className="px-gutter-md py-gutter-xs text-right">SGST</th>
                <th className="px-gutter-md py-gutter-xs text-right">IGST</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {(gstr1?.table12HsnSummary || []).map((row, idx) => (
                <tr key={idx}>
                  <td className="px-gutter-md py-gutter-xs">{row.hsnSac} {row.exempt ? '(Exempt)' : ''}</td>
                  <td className="px-gutter-md py-gutter-xs text-right">{row.rate}%</td>
                  <td className="px-gutter-md py-gutter-xs text-right">{formatINR2(row.taxableValue)}</td>
                  <td className="px-gutter-md py-gutter-xs text-right">{formatINR2(row.cgst)}</td>
                  <td className="px-gutter-md py-gutter-xs text-right">{formatINR2(row.sgst)}</td>
                  <td className="px-gutter-md py-gutter-xs text-right">{formatINR2(row.igst)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* GSTR-3B & Rule 42/43 Reversal */}
      <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
        <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
          <div>
            <h2 className="font-headline text-title-md">GSTR-3B Summary &amp; Rule 42/43 ITC Reversal</h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Exempt turnover ratio: {gstr3b?.table4?.b_rule42Reversal?.exemptRatioPct || 0}% of total turnover reversed on common inputs
            </p>
          </div>
          <button
            type="button"
            onClick={() => downloadJsonFile(`gstr3b-${period}.json`, gstr3b)}
            className="px-gutter-md py-gutter-xs rounded-full border border-light-outline-variant font-body text-label-md cursor-pointer"
          >
            Export GSTR-3B JSON
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse font-mono text-mono-sm tabular-nums">
            <thead>
              <tr className="border-b border-light-outline-variant bg-light-surface-container-low font-body text-label-md text-light-on-surface-variant">
                <th className="px-gutter-md py-gutter-xs">GSTR-3B Table</th>
                <th className="px-gutter-md py-gutter-xs text-right">CGST</th>
                <th className="px-gutter-md py-gutter-xs text-right">SGST</th>
                <th className="px-gutter-md py-gutter-xs text-right">IGST</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              <tr>
                <td className="px-gutter-md py-gutter-xs font-body text-body-sm">Table 3.1(a) · Output tax on taxable supplies</td>
                <td className="px-gutter-md py-gutter-xs text-right">{formatINR2(gstr3b?.table3_1?.a_taxable?.cgst)}</td>
                <td className="px-gutter-md py-gutter-xs text-right">{formatINR2(gstr3b?.table3_1?.a_taxable?.sgst)}</td>
                <td className="px-gutter-md py-gutter-xs text-right">{formatINR2(gstr3b?.table3_1?.a_taxable?.igst)}</td>
              </tr>
              <tr>
                <td className="px-gutter-md py-gutter-xs font-body text-body-sm">Table 4(A) · Gross eligible ITC</td>
                <td className="px-gutter-md py-gutter-xs text-right">{formatINR2(gstr3b?.table4?.a_itcAvailable?.cgst)}</td>
                <td className="px-gutter-md py-gutter-xs text-right">{formatINR2(gstr3b?.table4?.a_itcAvailable?.sgst)}</td>
                <td className="px-gutter-md py-gutter-xs text-right">{formatINR2(gstr3b?.table4?.a_itcAvailable?.igst)}</td>
              </tr>
              <tr>
                <td className="px-gutter-md py-gutter-xs font-body text-body-sm text-light-error">
                  Table 4(B) · Rule 42/43 reversal ({gstr3b?.table4?.b_rule42Reversal?.exemptRatioPct || 0}%)
                </td>
                <td className="px-gutter-md py-gutter-xs text-right text-light-error">−{formatINR2(gstr3b?.table4?.b_rule42Reversal?.cgst)}</td>
                <td className="px-gutter-md py-gutter-xs text-right text-light-error">−{formatINR2(gstr3b?.table4?.b_rule42Reversal?.sgst)}</td>
                <td className="px-gutter-md py-gutter-xs text-right text-light-error">−{formatINR2(gstr3b?.table4?.b_rule42Reversal?.igst)}</td>
              </tr>
              <tr className="bg-light-surface-container-low font-medium">
                <td className="px-gutter-md py-gutter-xs font-body text-label-lg">Table 6 · Net Cash Tax Payable</td>
                <td className="px-gutter-md py-gutter-xs text-right">{formatINR2(gstr3b?.table6_netCashPayable?.cgst)}</td>
                <td className="px-gutter-md py-gutter-xs text-right">{formatINR2(gstr3b?.table6_netCashPayable?.sgst)}</td>
                <td className="px-gutter-md py-gutter-xs text-right">{formatINR2(gstr3b?.table6_netCashPayable?.igst)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* GSTR-2B Reconciliation */}
      <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
        <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
          <div>
            <h2 className="font-headline text-title-md">GSTR-2B Purchase Reconciliation</h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Upload your monthly GST portal GSTR-2B JSON to detect mismatches or missing supplier filings
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-gutter-sm">
            <button
              type="button"
              disabled={busy}
              onClick={runSample2bCheck}
              className="px-gutter-md py-gutter-xs rounded-full border border-light-outline-variant font-body text-label-md cursor-pointer"
            >
              Run sample 2B check
            </button>
            <label className="px-gutter-md py-gutter-xs rounded-full bg-light-primary text-light-on-primary font-body text-label-md cursor-pointer">
              Upload 2B JSON
              <input type="file" accept=".json,application/json" onChange={handleFileChange} className="sr-only" />
            </label>
          </div>
        </div>

        {recon && (
          <>
            <div className="flex flex-wrap gap-gutter-md font-mono text-mono-sm">
              <span className="text-success">Matched: {recon.summary.matched}</span>
              <span className="text-light-secondary">Mismatch: {recon.summary.mismatch}</span>
              <span className="text-light-error">Missing in 2B: {recon.summary.missingIn2B}</span>
              <span className="text-light-on-surface-variant">Missing in Books: {recon.summary.missingInBooks}</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse font-mono text-mono-sm tabular-nums">
                <thead>
                  <tr className="border-b border-light-outline-variant bg-light-surface-container-low font-body text-label-md text-light-on-surface-variant">
                    <th className="px-gutter-md py-gutter-xs">Invoice #</th>
                    <th className="px-gutter-md py-gutter-xs">Supplier GSTIN</th>
                    <th className="px-gutter-md py-gutter-xs text-right">Books ₹</th>
                    <th className="px-gutter-md py-gutter-xs text-right">2B Portal ₹</th>
                    <th className="px-gutter-md py-gutter-xs text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {recon.results.map((r, i) => (
                    <tr key={i}>
                      <td className="px-gutter-md py-gutter-xs">{r.invoiceNo}</td>
                      <td className="px-gutter-md py-gutter-xs">{r.gstin || '—'}</td>
                      <td className="px-gutter-md py-gutter-xs text-right">{formatINR2(r.bookTotal)}</td>
                      <td className="px-gutter-md py-gutter-xs text-right">{formatINR2(r.portalTotal)}</td>
                      <td className="px-gutter-md py-gutter-xs text-right font-body text-label-md">{r.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </section>
  );
}

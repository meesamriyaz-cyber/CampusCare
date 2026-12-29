import React, { useState } from 'react';
import { formatINR2 } from './accountingHelpers';

export function BillsVendorsTab({ vendors, bills, period, onRefresh, apiRequest, showToast }) {
  const [billOpen, setBillOpen] = useState(false);
  const [vendorOpen, setVendorOpen] = useState(false);
  const [vName, setVName] = useState('');
  const [vGstin, setVGstin] = useState('');
  const [vState, setVState] = useState('01');
  const [vCategory, setVCategory] = useState('Campus Supplies');

  const [vendorId, setVendorId] = useState(vendors[0]?.id || '');
  const [invoiceNo, setInvoiceNo] = useState('');
  const [invoiceDate, setInvoiceDate] = useState(`${period}-12`);
  const [description, setDescription] = useState('');
  const [hsnSac, setHsnSac] = useState('9987');
  const [taxableAmount, setTaxableAmount] = useState('10000');
  const [gstRate, setGstRate] = useState('18');
  const [itcEligible, setItcEligible] = useState(true);
  const [isCommonInput, setIsCommonInput] = useState(true);

  const handleAddVendor = async (e) => {
    e.preventDefault();
    try {
      const res = await apiRequest('/api/accounting/vendors', {
        method: 'POST',
        body: JSON.stringify({ name: vName, gstin: vGstin, stateCode: vState, category: vCategory }),
      });
      const addedName = vName;
      setVName('');
      setVGstin('');
      setVendorOpen(false);
      if (!res?.__queuedOffline) {
        showToast(`Added vendor ${addedName}.`);
        await onRefresh();
      }
    } catch (err) {
      showToast(err?.message || 'Unable to add vendor.');
    }
  };

  const handleAddBill = async (e) => {
    e.preventDefault();
    try {
      const res = await apiRequest('/api/accounting/bills', {
        method: 'POST',
        body: JSON.stringify({
          vendorId: vendorId || vendors[0]?.id,
          invoiceNo,
          invoiceDate,
          description,
          hsnSac,
          taxableAmount: Number(taxableAmount),
          gstRate: Number(gstRate),
          itcEligible,
          isCommonInput,
        }),
      });
      const addedNo = invoiceNo;
      setInvoiceNo('');
      setDescription('');
      setBillOpen(false);
      if (!res?.__queuedOffline) {
        showToast(`Purchase bill ${addedNo} posted with ITC split.`);
        await onRefresh();
      }
    } catch (err) {
      showToast(err?.message || 'Unable to post purchase bill.');
    }
  };

  const handlePayBill = async (billId) => {
    try {
      const res = await apiRequest(`/api/accounting/bills/${encodeURIComponent(billId)}/pay`, {
        method: 'POST',
        body: JSON.stringify({ bankAccountCode: '1020' }),
      });
      if (!res?.__queuedOffline) {
        showToast('Vendor bill marked Paid and Payment voucher posted.');
        await onRefresh();
      }
    } catch (err) {
      showToast(err?.message || 'Unable to pay bill.');
    }
  };

  return (
    <section className="flex flex-col gap-gutter-md">
      <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
        <div>
          <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
            Vendors &amp; Purchase Bills (Accounts Payable)
          </h2>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            Automatically splits intra-state CGST/SGST vs inter-state IGST and tracks common inputs for Rule 42 reversal
          </p>
        </div>
        <div className="flex items-center gap-gutter-sm">
          <button
            type="button"
            onClick={() => {
              setVendorOpen((v) => !v);
              setBillOpen(false);
            }}
            className="px-gutter-md py-gutter-xs rounded-full border border-light-outline-variant font-body text-label-md cursor-pointer"
          >
            Add vendor
          </button>
          <button
            type="button"
            onClick={() => {
              setBillOpen((b) => !b);
              setVendorOpen(false);
            }}
            className="px-gutter-lg py-gutter-xs rounded-full bg-light-primary text-light-on-primary font-body text-label-md cursor-pointer"
          >
            New bill
          </button>
        </div>
      </div>

      {vendorOpen && (
        <form
          onSubmit={handleAddVendor}
          className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant rounded-lg p-gutter-lg grid grid-cols-1 md:grid-cols-5 gap-gutter-md items-end"
        >
          <label className="flex flex-col gap-1 md:col-span-2">
            <span className="font-body text-label-md text-light-on-surface-variant">Vendor name</span>
            <input required value={vName} onChange={(e) => setVName(e.target.value)} className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-xs bg-transparent font-body text-body-md" />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-body text-label-md text-light-on-surface-variant">GSTIN</span>
            <input maxLength={15} value={vGstin} onChange={(e) => setVGstin(e.target.value.toUpperCase())} placeholder="01AABCC..." className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-xs bg-transparent font-mono text-mono-sm uppercase" />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-body text-label-md text-light-on-surface-variant">State Code</span>
            <input maxLength={2} value={vState} onChange={(e) => setVState(e.target.value)} className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-xs bg-transparent font-mono text-mono-sm" />
          </label>
          <button type="submit" className="px-gutter-md py-gutter-xs rounded-full bg-light-primary text-light-on-primary font-body text-label-md cursor-pointer">
            Save vendor
          </button>
        </form>
      )}

      {billOpen && (
        <form
          onSubmit={handleAddBill}
          className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md"
        >
          <div className="grid grid-cols-1 md:grid-cols-4 gap-gutter-md">
            <label className="flex flex-col gap-1">
              <span className="font-body text-label-md text-light-on-surface-variant">Vendor</span>
              <select value={vendorId || vendors[0]?.id || ''} onChange={(e) => setVendorId(e.target.value)} className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-xs bg-light-surface-container-lowest dark:bg-dark-surface-container-low font-body text-body-sm">
                {vendors.map((v) => (
                  <option key={v.id} value={v.id}>{v.name} ({v.stateCode})</option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-body text-label-md text-light-on-surface-variant">Bill / Inv #</span>
              <input required value={invoiceNo} onChange={(e) => setInvoiceNo(e.target.value)} placeholder="INV/26-27/099" className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-xs bg-transparent font-mono text-mono-sm" />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-body text-label-md text-light-on-surface-variant">Invoice Date</span>
              <input type="date" value={invoiceDate} onChange={(e) => setInvoiceDate(e.target.value)} className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-xs bg-transparent font-body text-body-sm" />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-body text-label-md text-light-on-surface-variant">HSN / SAC</span>
              <input value={hsnSac} onChange={(e) => setHsnSac(e.target.value)} className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-xs bg-transparent font-mono text-mono-sm" />
            </label>
            <label className="flex flex-col gap-1 md:col-span-2">
              <span className="font-body text-label-md text-light-on-surface-variant">Description</span>
              <input required value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Diesel / lab repairs / stationery" className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-xs bg-transparent font-body text-body-sm" />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-body text-label-md text-light-on-surface-variant">Taxable ₹</span>
              <input type="number" required min="1" value={taxableAmount} onChange={(e) => setTaxableAmount(e.target.value)} className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-xs bg-transparent font-mono text-mono-sm tabular-nums" />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-body text-label-md text-light-on-surface-variant">GST Rate</span>
              <select value={gstRate} onChange={(e) => setGstRate(e.target.value)} className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-xs bg-light-surface-container-lowest dark:bg-dark-surface-container-low font-body text-body-sm">
                <option value="0">0% Exempt</option>
                <option value="5">5%</option>
                <option value="12">12%</option>
                <option value="18">18%</option>
                <option value="28">28%</option>
              </select>
            </label>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
            <div className="flex flex-wrap items-center gap-gutter-md font-body text-body-sm">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" checked={itcEligible} onChange={(e) => setItcEligible(e.target.checked)} className="accent-light-primary" />
                <span>ITC eligible</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" checked={isCommonInput} onChange={(e) => setIsCommonInput(e.target.checked)} className="accent-light-primary" />
                <span>Common input (Rule 42/43 pool)</span>
              </label>
            </div>
            <button type="submit" className="px-gutter-lg py-gutter-xs rounded-full bg-light-primary text-light-on-primary font-body text-label-md cursor-pointer">
              Post bill
            </button>
          </div>
        </form>
      )}

      <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-light-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-high font-body text-label-md text-light-on-surface-variant">
                <th className="px-gutter-md py-gutter-sm">Bill &amp; Vendor</th>
                <th className="px-gutter-md py-gutter-sm">Taxable</th>
                <th className="px-gutter-md py-gutter-sm">GST Split</th>
                <th className="px-gutter-md py-gutter-sm">Total</th>
                <th className="px-gutter-md py-gutter-sm text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {bills.map((b) => (
                <tr key={b.id}>
                  <td className="px-gutter-md py-gutter-sm">
                    <span className="font-mono text-mono-sm block">{b.invoiceNo} · {b.invoiceDate}</span>
                    <span className="font-body text-body-sm text-light-on-surface-variant">
                      {b.vendorName} {b.vendorGstin ? `· ${b.vendorGstin}` : ''}
                    </span>
                  </td>
                  <td className="px-gutter-md py-gutter-sm font-mono text-mono-sm tabular-nums">{formatINR2(b.taxableAmount)}</td>
                  <td className="px-gutter-md py-gutter-sm font-mono text-mono-sm tabular-nums">
                    {b.igst > 0 ? `IGST ${formatINR2(b.igst)}` : `C ${formatINR2(b.cgst)} + S ${formatINR2(b.sgst)}`}
                    <span className="block text-[11px] text-light-on-surface-variant">
                      {b.isCommonInput ? 'Common (Rule 42)' : 'Direct'} · {b.gstRate}%
                    </span>
                  </td>
                  <td className="px-gutter-md py-gutter-sm font-mono text-mono-sm tabular-nums font-medium">{formatINR2(b.totalAmount)}</td>
                  <td className="px-gutter-md py-gutter-sm text-right whitespace-nowrap">
                    {b.status === 'Paid' ? (
                      <span className="px-gutter-sm py-0.5 rounded-full bg-success-container text-on-success-container font-body text-label-md">
                        Paid
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handlePayBill(b.id)}
                        className="px-gutter-md py-0.5 rounded-full border border-light-primary text-light-primary font-body text-label-md cursor-pointer"
                      >
                        Mark paid
                      </button>
                    )}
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

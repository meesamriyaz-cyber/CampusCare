import { getSchoolRecord } from '../../db.js';
import { isSchoolModuleActive } from '../moduleRegistry.js';
import { registerOnPaymentVerified } from '../payments/paymentBridge.js';
import { createAccountingRouter } from './accountingRouter.js';
import {
  getSchoolLedger,
  nextVoucherNo,
  saveSchoolLedger,
} from './accountingStore.js';
import { round2, splitGstTax } from './gstEngine.js';

export function isAccountingGloballyEnabled() {
  return String(process.env.ENABLE_ACCOUNTING ?? 'true').trim().toLowerCase() !== 'false';
}

let bridgeAttached = false;

function attachPaymentAutoPostingBridge() {
  if (bridgeAttached) return;
  bridgeAttached = true;

  registerOnPaymentVerified(async (event) => {
    try {
      const school = await getSchoolRecord(event.schoolId);
      if (!isSchoolModuleActive(school, 'accounting')) return;

      const ledger = await getSchoolLedger(event.schoolId);
      const ref = String(event.paymentId || event.orderId || event.invoiceCode || event.invoiceId || '');
      if (
        ref &&
        ledger.vouchers.some(
          (v) =>
            v.reference === ref &&
            (v.source === 'razorpay' || v.source === 'accounts_approval')
        )
      ) {
        return; // Idempotent guard
      }

      const today = new Date().toISOString().slice(0, 10);
      const period = today.slice(0, 7);
      const amountINR = round2(event.amountINR || 0);
      if (amountINR <= 0) return;

      const paymentMode = String(event.paymentMode || 'Razorpay');
      const isRazorpay = paymentMode === 'Razorpay';
      const isCash = paymentMode === 'Cash';
      const debitAccountCode = isRazorpay ? '1030' : isCash ? '1010' : '1020';
      const debitAccountName = isRazorpay
        ? 'Razorpay Clearing A/c'
        : isCash
          ? 'Cash in Hand'
          : 'J&K Bank Current A/c';
      const voucherSource = isRazorpay ? 'razorpay' : 'accounts_approval';
      const approvedLabel = event.approvedBy ? ` · Approved by ${event.approvedBy}` : '';

      const gstRate = event.taxExempt ? 0 : Math.max(0, Number(event.gstRate || 0));
      const schoolState = school?.gstProfile?.stateCode || '01';
      const split = splitGstTax({
        amount: amountINR,
        gstRate,
        schoolStateCode: schoolState,
        placeOfSupply: schoolState,
        inclusive: true,
      });

      const incomeCode = gstRate > 0 ? '4040' : '4010';
      const incomeName =
        gstRate > 0
          ? 'Uniforms & Stationery Sales (Taxable)'
          : 'Tuition Fees (Exempt SAC 9992)';

      const lines = [
        { accountCode: debitAccountCode, accountName: debitAccountName, debit: split.total, credit: 0 },
        { accountCode: incomeCode, accountName: incomeName, debit: 0, credit: split.taxable },
      ];
      if (split.cgst > 0) {
        lines.push({ accountCode: '2110', accountName: 'Output CGST Payable', debit: 0, credit: split.cgst });
      }
      if (split.sgst > 0) {
        lines.push({ accountCode: '2120', accountName: 'Output SGST Payable', debit: 0, credit: split.sgst });
      }
      if (split.igst > 0) {
        lines.push({ accountCode: '2130', accountName: 'Output IGST Payable', debit: 0, credit: split.igst });
      }

      ledger.vouchers.unshift({
        id: `vch-${isRazorpay ? 'rzp' : 'acc'}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        voucherNo: nextVoucherNo(ledger, 'RCPT'),
        type: 'Receipt',
        date: today,
        period,
        narration: isRazorpay
          ? `Auto-verified Razorpay receipt — ${event.feeHead || 'Fee'} (${event.invoiceCode || event.studentName}) · Posted to Clearing A/c pending bank settlement`
          : `Verified ${paymentMode} receipt — ${event.feeHead || 'Fee'} (${event.invoiceCode || event.studentName})${approvedLabel}`,
        reference: ref,
        partyName: event.studentName || 'Student / Parent',
        partyGstin: '',
        placeOfSupply: schoolState,
        hsnSac: event.hsnSac || '9992',
        taxableValue: split.taxable,
        gstRate,
        taxExempt: gstRate === 0,
        cgst: split.cgst,
        sgst: split.sgst,
        igst: split.igst,
        source: voucherSource,
        ...(isRazorpay ? { settlementStatus: 'pending_settlement' } : {}),
        lines,
        createdAtIso: new Date().toISOString(),
      });

      await saveSchoolLedger(event.schoolId, ledger);
    } catch (err) {
      console.error('[Accounting Auto-Post Error]', err?.message || err);
    }
  });
}

export function mountAccounting(app) {
  if (!isAccountingGloballyEnabled()) {
    app.get('/api/accounting/status', (_req, res) => {
      res.json({ enabled: false, schoolEnabled: false });
    });
    app.use('/api/accounting', (_req, res) => {
      res.status(404).json({ error: 'Accounting & GST module is disabled.' });
    });
    return false;
  }

  attachPaymentAutoPostingBridge();
  app.use('/api/accounting', createAccountingRouter());
  return true;
}

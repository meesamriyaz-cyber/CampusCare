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
      const ref = String(event.paymentId || event.orderId || event.invoiceCode || '');
      if (ref && ledger.vouchers.some((v) => v.reference === ref && v.source === 'razorpay')) {
        return; // Idempotent guard
      }

      const today = new Date().toISOString().slice(0, 10);
      const period = today.slice(0, 7);
      const amountINR = round2(event.amountINR || 0);
      if (amountINR <= 0) return;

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
        { accountCode: '1030', accountName: 'Razorpay Clearing A/c', debit: split.total, credit: 0 },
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
        id: `vch-rzp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        voucherNo: nextVoucherNo(ledger, 'RCPT'),
        type: 'Receipt',
        date: today,
        period,
        narration: `Online Razorpay receipt — ${event.feeHead || 'Fee'} (${event.invoiceCode || event.studentName})`,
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
        source: 'razorpay',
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
